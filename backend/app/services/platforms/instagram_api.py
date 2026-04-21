from __future__ import annotations

from datetime import datetime, timedelta
from urllib.parse import urlencode

import httpx

from app.core.config import settings


class InstagramOAuthError(RuntimeError):
    pass


class InstagramApiClient:
    auth_base = "https://www.facebook.com/v19.0/dialog/oauth"
    graph_base = "https://graph.facebook.com/v19.0"

    def build_authorize_url(self, state: str) -> str:
        if not settings.instagram_client_id:
            raise InstagramOAuthError("Instagram OAuth is not configured")
        query = urlencode(
            {
                "client_id": settings.instagram_client_id,
                "redirect_uri": settings.resolved_instagram_redirect_uri,
                "scope": ",".join(settings.instagram_scopes),
                "response_type": "code",
                "state": state,
            }
        )
        return f"{self.auth_base}?{query}"

    async def exchange_code(self, code: str) -> dict:
        if not settings.instagram_client_id or not settings.instagram_client_secret:
            raise InstagramOAuthError("Instagram OAuth is not configured")
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                f"{self.graph_base}/oauth/access_token",
                data={
                    "client_id": settings.instagram_client_id,
                    "client_secret": settings.instagram_client_secret,
                    "redirect_uri": settings.resolved_instagram_redirect_uri,
                    "code": code,
                },
            )
            response.raise_for_status()
            return response.json()

    async def exchange_long_lived_token(self, access_token: str) -> dict:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(
                f"{self.graph_base}/access_token",
                params={
                    "grant_type": "fb_exchange_token",
                    "client_id": settings.instagram_client_id,
                    "client_secret": settings.instagram_client_secret,
                    "fb_exchange_token": access_token,
                },
            )
            response.raise_for_status()
            data = response.json()
            data["expires_at"] = (datetime.utcnow() + timedelta(seconds=data.get("expires_in", 0))).isoformat()
            return data

    async def get_accounts(self, access_token: str) -> dict:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(
                f"{self.graph_base}/me/accounts",
                params={"access_token": access_token},
            )
            response.raise_for_status()
            return response.json()

    async def get_instagram_business_account(self, page_id: str, access_token: str) -> dict | None:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(
                f"{self.graph_base}/{page_id}",
                params={"fields": "instagram_business_account{name,username,id}", "access_token": access_token},
            )
            response.raise_for_status()
            data = response.json()
            return data.get("instagram_business_account")

    async def create_media_container(self, instagram_account_id: str, image_url: str, caption_text: str, access_token: str) -> dict:
        payload = {
            "image_url": image_url,
            "access_token": access_token,
        }
        if caption_text:
            payload["caption"] = caption_text
        if not caption_text:
            payload["is_carousel_item"] = "true"
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                f"{self.graph_base}/{instagram_account_id}/media",
                data=payload,
            )
            return self._parse_response(response)

    async def publish_media_container(self, instagram_account_id: str, creation_id: str, access_token: str) -> dict:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                f"{self.graph_base}/{instagram_account_id}/media_publish",
                data={
                    "creation_id": creation_id,
                    "access_token": access_token,
                },
            )
            return self._parse_response(response)

    def _parse_response(self, response: httpx.Response) -> dict:
        try:
            payload = response.json()
        except ValueError:
            payload = {"raw": response.text}

        if response.is_error:
            error = payload.get("error") if isinstance(payload, dict) else None
            if error:
                message = error.get("message") or "Instagram API request failed"
                code = error.get("code")
                subcode = error.get("error_subcode")
                trace = error.get("fbtrace_id")
                details = ", ".join(str(part) for part in [f"code={code}" if code else None, f"subcode={subcode}" if subcode else None, f"trace={trace}" if trace else None] if part)
                raise InstagramOAuthError(f"{message}{f' ({details})' if details else ''}")
            response.raise_for_status()
        return payload

    async def create_carousel_container(self, instagram_account_id: str, children: list[str], caption_text: str, access_token: str) -> dict:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                f"{self.graph_base}/{instagram_account_id}/media",
                data={
                    "media_type": "CAROUSEL",
                    "children": ",".join(children),
                    "caption": caption_text,
                    "access_token": access_token,
                },
            )
            return self._parse_response(response)


instagram_api_client = InstagramApiClient()
