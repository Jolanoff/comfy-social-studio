import json
import uuid
from pathlib import Path

import httpx
from fastapi import HTTPException

from app.core.config import settings
from app.schemas.comfy import ComfyGenerationResult
from app.services.comfy.workflow_adapter import WorkflowAdapter


class ComfyClient:
    """Thin ComfyUI API client with extra debugging for slow or flaky history responses."""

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
            history = response.json()
            debug_dir = settings.data_dir / "debug"
            debug_dir.mkdir(parents=True, exist_ok=True)
            (debug_dir / "last_comfy_history.json").write_text(json.dumps(history, indent=2), encoding="utf-8")
            return history

    async def poll_until_complete(self, prompt_id: str, client_id: str, workflow: dict | None = None, *, max_attempts: int = 120, interval_seconds: float = 2.0) -> ComfyGenerationResult:
        """Wait for Comfy history to expose downloadable outputs for the queued prompt."""
        import asyncio

        last_history = {}
        debug_dir = settings.data_dir / "debug"
        debug_dir.mkdir(parents=True, exist_ok=True)

        for attempt in range(max_attempts):
            history = await self.get_history(prompt_id)
            last_history = history
            prompt_history = history.get(prompt_id) or history.get(str(prompt_id)) or {}
            outputs = prompt_history.get("outputs", {})
            output_files = self._extract_output_images(outputs, workflow)
            status_info = prompt_history.get("status") or {}
            status_str = status_info.get("status_str")

            (debug_dir / "last_comfy_poll_status.txt").write_text(
                f"attempt={attempt + 1}\nstatus={status_str}\noutputs={list(outputs.keys())}\n",
                encoding="utf-8",
            )

            if output_files:
                return ComfyGenerationResult(
                    prompt_id=str(prompt_id),
                    client_id=client_id,
                    status="completed",
                    output_files=output_files,
                    raw_history=history,
                )

            if status_str in {"error", "failed"}:
                return ComfyGenerationResult(
                    prompt_id=str(prompt_id),
                    client_id=client_id,
                    status=status_str,
                    output_files=[],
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

    def _extract_output_images(self, outputs: dict, workflow: dict | None = None) -> list[dict]:
        preferred_titles = {"save image", "save image w/metadata"}
        preferred_node_ids = self._preferred_output_node_ids(workflow)
        preferred_images: list[dict] = []
        fallback_images: list[dict] = []

        for node_id, node_output in outputs.items():
            images = node_output.get("images", [])
            if not images:
                continue
            meta = node_output.get("_meta", {}) or {}
            title = str(meta.get("title", "")).strip().lower()
            target = preferred_images if (title in preferred_titles or str(node_id) in preferred_node_ids) else fallback_images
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

    def _preferred_output_node_ids(self, workflow: dict | None) -> set[str]:
        if not isinstance(workflow, dict):
            return set()
        preferred = set()
        for node_id, node in workflow.items():
            class_type = node.get("class_type")
            title = str((node.get("_meta") or {}).get("title", "")).strip().lower()
            if class_type in {"SaveImage", "Save Image w/Metadata"} or title in {"save image", "save image w/metadata"}:
                preferred.add(str(node_id))
        return preferred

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
            result = await self.poll_until_complete(str(prompt_id), queued["client_id"], workflow)
            if result.status != "completed" or not result.output_files:
                raise RuntimeError("No downloadable ComfyUI output was produced")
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
            raise HTTPException(status_code=502, detail=f"ComfyUI request failed: {type(exc).__name__}: {exc}")

    async def generate_and_download_with_debug(self, workflow: dict) -> tuple[Path, dict]:
        return await self.generate_and_download(workflow)

    def mock_output_path(self) -> Path:
        sample = settings.base_dir / "examples" / "prompts" / "mock-image.txt"
        if not sample.exists():
            sample.write_text("placeholder image artifact", encoding="utf-8")
        return sample
