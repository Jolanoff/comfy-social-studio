from __future__ import annotations

import base64
import hashlib
import secrets
import asyncio
import time
from io import BytesIO
from urllib.parse import urlencode

import httpx
import requests
from PIL import Image
from requests_oauthlib import OAuth1

from app.core.config import settings


class XOAuthError(RuntimeError):
    pass


class XApiStepError(XOAuthError):
    def __init__(self, step: str, status_code: int | None = None, payload: object | None = None, context: dict | None = None):
        self.step = step
        self.status_code = status_code
        self.payload = payload
        self.context = context or {}
        parts = [f"X API step failed: {step}"]
        if status_code is not None:
            parts.append(f"status={status_code}")
        if self.context:
            parts.append(f"context={self.context}")
        if payload is not None:
            parts.append(f"payload={payload}")
        super().__init__(" | ".join(parts))


class XApiClient:
    auth_base = "https://twitter.com/i/oauth2/authorize"
    token_url = "https://api.twitter.com/2/oauth2/token"
    me_url = "https://api.twitter.com/2/users/me"
    post_tweet_url = "https://api.twitter.com/2/tweets"
    media_upload_url = "https://api.x.com/2/media/upload"
    media_initialize_url = "https://api.x.com/2/media/upload/initialize"
    max_image_upload_bytes = 5 * 1024 * 1024

    def _oauth1_auth(self) -> OAuth1 | None:
        if not (settings.x_consumer_key and settings.x_consumer_secret and settings.x_access_token and settings.x_access_token_secret):
            return None
        return OAuth1(
            settings.x_consumer_key,
            settings.x_consumer_secret,
            settings.x_access_token,
            settings.x_access_token_secret,
        )

    def build_authorize_url(self, state: str, code_challenge: str) -> str:
        if not settings.x_client_id:
            raise XOAuthError("X OAuth is not configured")
        query = urlencode(
            {
                "response_type": "code",
                "client_id": settings.x_client_id,
                "redirect_uri": settings.resolved_x_redirect_uri,
                "scope": " ".join(settings.x_scopes),
                "state": state,
                "code_challenge": code_challenge,
                "code_challenge_method": "S256",
            }
        )
        return f"{self.auth_base}?{query}"

    def generate_pkce_pair(self) -> tuple[str, str]:
        verifier = secrets.token_urlsafe(48)
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
        return verifier, challenge

    async def exchange_code(self, code: str, code_verifier: str) -> dict:
        if not settings.x_client_id:
            raise XOAuthError("X OAuth is not configured")
        auth = None
        if settings.x_client_secret:
            auth = (settings.x_client_id, settings.x_client_secret)
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                self.token_url,
                data={
                    "code": code,
                    "grant_type": "authorization_code",
                    "client_id": settings.x_client_id,
                    "redirect_uri": settings.resolved_x_redirect_uri,
                    "code_verifier": code_verifier,
                },
                auth=auth,
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )
            return self._parse_response(response)

    async def get_me(self, access_token: str) -> dict:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(
                self.me_url,
                params={"user.fields": "username,name"},
                headers={"Authorization": f"Bearer {access_token}"},
            )
            return self._parse_response(response)

    def _raise_step_error(self, step: str, response, payload: object, context: dict | None = None):
        status_code = getattr(response, "status_code", None)
        raise XApiStepError(step=step, status_code=status_code, payload=payload, context=context)

    async def upload_media(self, access_token: str, media_bytes: bytes, media_type: str) -> dict:
        media_bytes, media_type = self._prepare_media_for_upload(media_bytes, media_type)
        oauth1 = self._oauth1_auth()
        if oauth1 is not None:
            return await asyncio.to_thread(self._upload_media_oauth1, oauth1, media_bytes, media_type)

        if media_type.startswith("image/") and media_type != "image/gif":
            return await self._upload_media_oneshot_httpx(oauth1, media_bytes, media_type)

        total_bytes = len(media_bytes)
        init_payload = {
            "media_type": media_type,
            "total_bytes": total_bytes,
            "media_category": self._media_category(media_type),
        }

        async with httpx.AsyncClient(timeout=60) as client:
            init_response = await client.post(
                self.media_initialize_url,
                headers={"Content-Type": "application/json"},
                auth=oauth1,
                json=init_payload,
            )
            init_data = self._parse_response(init_response, step="media_init", context={"media_type": media_type, "total_bytes": total_bytes})

            media_id = (
                init_data.get("data", {}).get("id")
                or init_data.get("id")
                or init_data.get("media_id_string")
                or init_data.get("media_id")
            )
            if not media_id:
                raise XOAuthError("X media upload INIT did not return a media id")

            append_response = await client.post(
                f"{self.media_upload_url}/{media_id}/append",
                auth=oauth1,
                data={"segment_index": "0"},
                files={"media": ("upload", media_bytes, media_type)},
            )
            if append_response.is_error:
                self._parse_response(append_response, step="media_append", context={"media_id": str(media_id), "segment_index": 0, "media_type": media_type, "total_bytes": total_bytes})

            finalize_response = await client.post(
                f"{self.media_upload_url}/{media_id}/finalize",
                headers={},
                auth=oauth1,
                json={},
            )
            finalize_data = self._parse_response(finalize_response, step="media_finalize", context={"media_id": str(media_id)})

            return await self._wait_for_media_ready(client, access_token, media_id, finalize_data, oauth1)

    def _upload_media_oauth1(self, oauth1: OAuth1, media_bytes: bytes, media_type: str) -> dict:
        if media_type.startswith("image/") and media_type != "image/gif":
            return self._upload_media_oneshot_requests(oauth1, media_bytes, media_type)

        total_bytes = len(media_bytes)
        init_payload = {
            "media_type": media_type,
            "total_bytes": total_bytes,
            "media_category": self._media_category(media_type),
        }

        init_response = requests.post(
            self.media_initialize_url,
            auth=oauth1,
            json=init_payload,
            headers={"Content-Type": "application/json"},
            timeout=60,
        )
        init_data = self._parse_requests_response(init_response, step="media_init", context={"media_type": media_type, "total_bytes": total_bytes})

        media_id = (
            init_data.get("data", {}).get("id")
            or init_data.get("id")
            or init_data.get("media_id_string")
            or init_data.get("media_id")
        )
        if not media_id:
            raise XOAuthError("X media upload INIT did not return a media id")

        append_response = requests.post(
            f"{self.media_upload_url}/{media_id}/append",
            auth=oauth1,
            data={"segment_index": "0"},
            files={"media": ("upload", media_bytes, media_type)},
            timeout=60,
        )
        self._parse_requests_response(append_response, step="media_append", context={"media_id": str(media_id), "segment_index": 0, "media_type": media_type, "total_bytes": total_bytes})

        finalize_response = requests.post(
            f"{self.media_upload_url}/{media_id}/finalize",
            auth=oauth1,
            json={},
            headers={},
            timeout=60,
        )
        current = self._parse_requests_response(finalize_response, step="media_finalize", context={"media_id": str(media_id)})
        info = current.get("processing_info") or current.get("data", {}).get("processing_info")

        while info and info.get("state") in {"pending", "in_progress"}:
            wait_seconds = int(info.get("check_after_secs") or 1)
            import time
            time.sleep(max(wait_seconds, 1))
            status_response = requests.get(
                self.media_upload_url,
                auth=oauth1,
                params={"media_id": str(media_id)},
                timeout=60,
            )
            current = self._parse_requests_response(status_response, step="media_status", context={"media_id": str(media_id)})
            info = current.get("processing_info") or current.get("data", {}).get("processing_info")

        if info and info.get("state") == "failed":
            error = info.get("error") or {}
            message = error.get("message") or "X media processing failed"
            code = error.get("code")
            details = message if code is None else f"{message} (code={code})"
            raise XOAuthError(details)

        normalized = dict(current)
        normalized["media_id_string"] = str(media_id)
        normalized["media_id"] = media_id
        return normalized

    async def _upload_media_oneshot_httpx(self, oauth1: OAuth1 | None, media_bytes: bytes, media_type: str) -> dict:
        context = {"media_type": media_type, "total_bytes": len(media_bytes), "mode": "oneshot"}
        async with httpx.AsyncClient(timeout=60) as client:
            last_payload = None
            last_response = None
            for attempt in range(3):
                response = await client.post(
                    self.media_upload_url,
                    auth=oauth1,
                    data={"media_category": self._media_category(media_type), "media_type": media_type},
                    files={"media": ("upload", media_bytes, media_type)},
                )
                try:
                    payload = response.json()
                except ValueError:
                    payload = {"raw": response.text}
                if response.status_code != 503:
                    payload = self._parse_response(response, step="media_upload_oneshot", context=context)
                    return self._normalize_media_upload_payload(payload)
                last_payload = payload
                last_response = response
                if attempt < 2:
                    await asyncio.sleep(1.5 * (attempt + 1))
            self._raise_step_error("media_upload_oneshot", last_response, last_payload, context)

    def _upload_media_oneshot_requests(self, oauth1: OAuth1, media_bytes: bytes, media_type: str) -> dict:
        context = {"media_type": media_type, "total_bytes": len(media_bytes), "mode": "oneshot"}
        last_payload = None
        last_response = None
        for attempt in range(3):
            response = requests.post(
                self.media_upload_url,
                auth=oauth1,
                data={"media_category": self._media_category(media_type), "media_type": media_type},
                files={"media": ("upload", media_bytes, media_type)},
                timeout=60,
            )
            try:
                payload = response.json()
            except ValueError:
                payload = {"raw": response.text}
            if response.status_code != 503:
                payload = self._parse_requests_response(response, step="media_upload_oneshot", context=context)
                return self._normalize_media_upload_payload(payload)
            last_payload = payload
            last_response = response
            if attempt < 2:
                time.sleep(1.5 * (attempt + 1))
        self._raise_step_error("media_upload_oneshot", last_response, last_payload, context)

    async def _wait_for_media_ready(
        self,
        client: httpx.AsyncClient,
        access_token: str,
        media_id: str,
        payload: dict,
        oauth1: OAuth1 | None = None,
    ) -> dict:
        info = payload.get("processing_info") or payload.get("data", {}).get("processing_info")
        current = payload

        while info and info.get("state") in {"pending", "in_progress"}:
            wait_seconds = int(info.get("check_after_secs") or 1)
            await asyncio.sleep(max(wait_seconds, 1))
            status_response = await client.get(
                self.media_upload_url,
                auth=oauth1,
                params={"media_id": str(media_id)},
            )
            current = self._parse_response(status_response, step="media_status", context={"media_id": str(media_id)})
            info = current.get("processing_info") or current.get("data", {}).get("processing_info")

        if info and info.get("state") == "failed":
            error = info.get("error") or {}
            message = error.get("message") or "X media processing failed"
            code = error.get("code")
            name = error.get("name")
            details = f"{message}"
            if code is not None:
                details += f" (code={code}"
                if name:
                    details += f", name={name}"
                details += ")"
            raise XOAuthError(details)

        normalized = dict(current)
        normalized["media_id_string"] = str(media_id)
        normalized["media_id"] = media_id
        return normalized

    def _media_category(self, media_type: str) -> str:
        if media_type.startswith("video/"):
            return "tweet_video"
        if media_type == "image/gif":
            return "tweet_gif"
        return "tweet_image"

    def _prepare_media_for_upload(self, media_bytes: bytes, media_type: str) -> tuple[bytes, str]:
        if not media_type.startswith("image/") or media_type == "image/gif":
            return media_bytes, media_type
        if len(media_bytes) <= self.max_image_upload_bytes:
            return media_bytes, media_type
        return self._compress_image_for_x(media_bytes, media_type)

    def _compress_image_for_x(self, media_bytes: bytes, media_type: str) -> tuple[bytes, str]:
        image = Image.open(BytesIO(media_bytes))
        if image.mode not in ("RGB", "L"):
            image = image.convert("RGB")
        elif image.mode == "L":
            image = image.convert("RGB")

        max_width = 2200
        max_height = 2200
        image.thumbnail((max_width, max_height), Image.Resampling.LANCZOS)

        for quality in (88, 82, 76, 70, 64, 58, 52, 46):
            out = BytesIO()
            image.save(out, format="JPEG", quality=quality, optimize=True)
            payload = out.getvalue()
            if len(payload) <= self.max_image_upload_bytes:
                return payload, "image/jpeg"

        for scale in (0.85, 0.7, 0.55):
            resized = image.copy()
            resized.thumbnail((max(400, int(image.width * scale)), max(400, int(image.height * scale))), Image.Resampling.LANCZOS)
            for quality in (60, 52, 46, 40):
                out = BytesIO()
                resized.save(out, format="JPEG", quality=quality, optimize=True)
                payload = out.getvalue()
                if len(payload) <= self.max_image_upload_bytes:
                    return payload, "image/jpeg"

        raise XOAuthError(f"Image could not be compressed below {self.max_image_upload_bytes} bytes for X upload")

    def _normalize_media_upload_payload(self, payload: dict) -> dict:
        media_id = (
            payload.get("media_id_string")
            or payload.get("media_id")
            or (payload.get("data") or {}).get("id")
        )
        if media_id is None:
            return payload
        normalized = dict(payload)
        normalized["media_id_string"] = str(media_id)
        normalized["media_id"] = media_id
        return normalized

    async def create_tweet(self, access_token: str, text: str, media_ids: list[str] | None = None, quote_tweet_id: str | None = None) -> dict:
        payload: dict = {"text": text}
        if media_ids:
            payload["media"] = {"media_ids": media_ids}
        if quote_tweet_id:
            payload["quote_tweet_id"] = quote_tweet_id
        oauth1 = self._oauth1_auth()
        if oauth1 is not None:
            return await asyncio.to_thread(self._create_tweet_oauth1, oauth1, payload, media_ids)
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                self.post_tweet_url,
                headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"},
                json=payload,
            )
            return self._parse_response(response, step="create_tweet", context={"has_media": bool(media_ids), "media_count": len(media_ids or [])})

    def _create_tweet_oauth1(self, oauth1: OAuth1, payload: dict, media_ids: list[str] | None = None) -> dict:
        response = requests.post(
            self.post_tweet_url,
            auth=oauth1,
            json=payload,
            headers={"Content-Type": "application/json"},
            timeout=30,
        )
        return self._parse_requests_response(response, step="create_tweet", context={"has_media": bool(media_ids), "media_count": len(media_ids or [])})

    def _parse_response(self, response: httpx.Response, step: str | None = None, context: dict | None = None) -> dict:
        try:
            payload = response.json()
        except ValueError:
            payload = {"raw": response.text}

        if response.is_error:
            if step:
                self._raise_step_error(step, response, payload, context)
            response.raise_for_status()
        return payload

    def _parse_requests_response(self, response: requests.Response, step: str | None = None, context: dict | None = None) -> dict:
        try:
            payload = response.json()
        except ValueError:
            payload = {"raw": response.text}

        if response.ok:
            return payload

        if step:
            self._raise_step_error(step, response, payload, context)
        response.raise_for_status()
        return payload


x_api_client = XApiClient()
