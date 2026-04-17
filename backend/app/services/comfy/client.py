import json
import uuid
from pathlib import Path

import httpx

from app.core.config import settings


class ComfyClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.comfyui_base_url).rstrip("/")

    def load_workflow(self, workflow_name: str) -> dict:
        path = settings.workflow_dir / workflow_name
        return json.loads(path.read_text(encoding="utf-8"))

    def inject_prompt(self, workflow: dict, prompt: str) -> dict:
        workflow = json.loads(json.dumps(workflow))
        for node in workflow.values():
            inputs = node.get("inputs", {})
            if "text" in inputs:
                inputs["text"] = prompt
        return workflow

    async def queue_prompt(self, workflow: dict) -> dict:
        client_id = str(uuid.uuid4())
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(f"{self.base_url}/prompt", json={"prompt": workflow, "client_id": client_id})
            response.raise_for_status()
            payload = response.json()
            payload["client_id"] = client_id
            return payload

    async def get_history(self, prompt_id: str) -> dict:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(f"{self.base_url}/history/{prompt_id}")
            response.raise_for_status()
            return response.json()

    def mock_output_path(self) -> Path:
        sample = settings.base_dir / "examples" / "prompts" / "mock-image.txt"
        if not sample.exists():
            sample.write_text("placeholder image artifact", encoding="utf-8")
        return sample
