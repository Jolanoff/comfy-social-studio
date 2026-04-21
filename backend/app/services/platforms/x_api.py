from __future__ import annotations

import base64
import hashlib
import secrets
from urllib.parse import urlencode

import httpx

from app.core.config import settings


class XOAuthError(RuntimeError):
    pass


class XApiClient:
    auth_base = "https://twitter.com/i/oauth2/authorize"
    token_url = "https://api.twitter.com/2/oauth2/token"
    me_url = "https://api.twitter.com/2/users/me"
    post_tweet_url = "https://api.twitter.com/2/tweets"
    media_upload_url = "https://upload.twitter.com/1.1/media/upload.json"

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

    async def upload_media(self, access_token: str, media_bytes: bytes, media_type: str) -> dict:
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(
                self.media_upload_url,
                headers={"Authorization": f"Bearer {access_token}"},
                files={"media": ("upload", media_bytes, media_type)},
            )
            return self._parse_response(response)

    async def create_tweet(self, access_token: str, text: str, media_ids: list[str] | None = None) -> dict:
        payload: dict = {"text": text}
        if media_ids:
            payload["media"] = {"media_ids": media_ids}
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                self.post_tweet_url,
                headers={"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"},
                json=payload,
            )
            return self._parse_response(response)

    def _parse_response(self, response: httpx.Response) -> dict:
        try:
            payload = response.json()
        except ValueError:
            payload = {"raw": response.text}

        if response.is_error:
            if isinstance(payload, dict):
                detail = payload.get("error_description") or payload.get("detail") or payload.get("title") or payload.get("error")
                if detail:
                    raise XOAuthError(str(detail))
            response.raise_for_status()
        return payload


x_api_client = XApiClient()
