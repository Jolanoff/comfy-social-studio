import json
import uuid
from pathlib import Path

import httpx

from app.core.config import settings
from app.schemas.comfy import ComfyGenerationResult
from app.services.comfy.workflow_adapter import WorkflowAdapter


class ComfyClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.comfyui_base_url).rstrip("/")
        self.adapter = WorkflowAdapter()

    def load_workflow(self, workflow_name: str) -> dict:
        path = settings.workflow_dir / workflow_name
        return json.loads(path.read_text(encoding="utf-8"))

    def inject_prompt(
        self,
        workflow: dict,
        prompt: str,
        negative_prompt: str | None = None,
        *,
        width: int | None = None,
        height: int | None = None,
        cfg: float | None = None,
        seed: int | None = None,
    ) -> dict:
        return self.adapter.inject_prompt(
            workflow,
            prompt,
            negative_prompt,
            width=width,
            height=height,
            cfg=cfg,
            seed=seed,
        )

    async def queue_prompt(self, workflow: dict) -> dict:
        client_id = str(uuid.uuid4())
        async with httpx.AsyncClient(timeout=30) as client:
            api_workflow = self.adapter.normalize_for_api(workflow)
            debug_dir = settings.data_dir / "debug"
            debug_dir.mkdir(parents=True, exist_ok=True)
            (debug_dir / "last_comfy_request.json").write_text(json.dumps({"prompt": api_workflow, "client_id": client_id}, indent=2), encoding="utf-8")
            response = await client.post(f"{self.base_url}/prompt", json={"prompt": api_workflow, "client_id": client_id})
            (debug_dir / "last_comfy_response.txt").write_text(response.text, encoding="utf-8")
            response.raise_for_status()
            payload = response.json()
            payload["client_id"] = client_id
            return payload

    async def get_history(self, prompt_id: str) -> dict:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(f"{self.base_url}/history/{prompt_id}")
            response.raise_for_status()
            return response.json()

    async def poll_until_complete(self, prompt_id: str, client_id: str, *, max_attempts: int = 30, interval_seconds: float = 1.5) -> ComfyGenerationResult:
        import asyncio

        last_history = {}
        for _ in range(max_attempts):
            history = await self.get_history(prompt_id)
            last_history = history
            prompt_history = history.get(prompt_id) or history.get(str(prompt_id)) or {}
            outputs = prompt_history.get("outputs", {})
            output_files = self._extract_output_images(outputs)
            if output_files:
                return ComfyGenerationResult(
                    prompt_id=str(prompt_id),
                    client_id=client_id,
                    status="completed",
                    output_files=output_files,
                    raw_history=history,
                )
            await asyncio.sleep(interval_seconds)

        return ComfyGenerationResult(
            prompt_id=str(prompt_id),
            client_id=client_id,
            status="timeout",
            output_files=[],
            raw_history=last_history,
        )

    def _extract_output_images(self, outputs: dict) -> list[dict]:
        preferred_titles = {"save image", "save image w/metadata"}
        preferred_images: list[dict] = []
        fallback_images: list[dict] = []

        for node_id, node_output in outputs.items():
            images = node_output.get("images", [])
            if not images:
                continue
            meta = node_output.get("_meta", {}) or {}
            title = str(meta.get("title", "")).strip().lower()
            target = preferred_images if title in preferred_titles else fallback_images
            for image in images:
                filename = image.get("filename")
                if not filename:
                    continue
                target.append({
                    "node_id": str(node_id),
                    "title": title,
                    "filename": filename,
                    "subfolder": image.get("subfolder", ""),
                    "type": image.get("type", "output"),
                    "raw": image,
                })

        return preferred_images or fallback_images

    async def download_image(self, filename: str, subfolder: str = "", folder_type: str = "output") -> Path:
        params = {"filename": filename, "subfolder": subfolder, "type": folder_type}
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.get(f"{self.base_url}/view", params=params)
            response.raise_for_status()
            target = settings.data_dir / "downloads" / filename
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(response.content)
            return target

    async def generate_and_download(self, workflow: dict) -> tuple[Path, dict]:
        try:
            queued = await self.queue_prompt(workflow)
            prompt_id = queued.get("prompt_id")
            result = await self.poll_until_complete(str(prompt_id), queued["client_id"])
            if result.status != "completed" or not result.output_files:
                return self.mock_output_path(), {
                    "queued": queued,
                    "history": result.raw_history,
                    "mode": "mock-fallback",
                    "reason": "No downloadable ComfyUI output was produced",
                }
            selected = result.output_files[0]
            downloaded = await self.download_image(
                selected["filename"],
                subfolder=selected.get("subfolder", ""),
                folder_type=selected.get("type", "output"),
            )
            return downloaded, {
                "queued": queued,
                "history": result.raw_history,
                "mode": "comfyui-live",
                "selected_output": selected,
                "downloaded_to": str(downloaded),
            }
        except Exception as exc:
            debug_dir = settings.data_dir / "debug"
            debug_dir.mkdir(parents=True, exist_ok=True)
            (debug_dir / "last_comfy_error.txt").write_text(f"{type(exc).__name__}: {exc}", encoding="utf-8")
            return self.mock_output_path(), {
                "mode": "mock-fallback",
                "reason": f"ComfyUI request failed: {type(exc).__name__}: {exc}",
            }

    async def generate_and_download_with_debug(self, workflow: dict) -> tuple[Path, dict]:
        return await self.generate_and_download(workflow)
-
-        except Exception as exc:
-            debug_dir = settings.data_dir / "debug"
-            debug_dir.mkdir(parents=True, exist_ok=True)
-            (debug_dir / "last_comfy_error.txt").write_text(f"{type(exc).__name__}: {exc}", encoding="utf-8")
-            return self.mock_output_path(), {
-                "mode": "mock-fallback",
-                "reason": f"ComfyUI request failed: {type(exc).__name__}: {exc}",
-            }
        except Exception as exc:
            debug_dir = settings.data_dir / "debug"
            debug_dir.mkdir(parents=True, exist_ok=True)
            (debug_dir / "last_comfy_error.txt").write_text(f"{type(exc).__name__}: {exc}", encoding="utf-8")
            return self.mock_output_path(), {
                "mode": "mock-fallback",
                "reason": f"ComfyUI request failed: {type(exc).__name__}: {exc}",
            }

    def mock_output_path(self) -> Path:
        sample = settings.base_dir / "examples" / "prompts" / "mock-image.txt"
        if not sample.exists():
            sample.write_text("placeholder image artifact", encoding="utf-8")
        return sample
