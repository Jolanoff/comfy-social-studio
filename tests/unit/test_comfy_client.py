import json
from pathlib import Path

from app.services.comfy.client import ComfyClient


def test_inject_prompt_replaces_text():
    workflow = {"1": {"inputs": {"text": "old"}}}
    updated = ComfyClient().inject_prompt(workflow, "new prompt")
    assert updated["1"]["inputs"]["text"] == "new prompt"


def test_mock_output_path_exists():
    path = ComfyClient().mock_output_path()
    assert Path(path).exists()
