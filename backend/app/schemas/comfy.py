from pydantic import BaseModel


class ComfyGenerationResult(BaseModel):
    prompt_id: str
    client_id: str
    status: str
    output_files: list[dict]
    raw_history: dict
