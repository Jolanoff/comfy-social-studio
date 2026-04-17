# Comfy Social Studio

Draft-first social content automation system for ComfyUI-generated images.

## What it does
- generates image prompts from a theme
- injects prompts into ComfyUI workflow JSON
- stores generated asset metadata locally
- creates draft captions and hashtags
- prepares draft payloads for X, Instagram, Civitai, and Pinterest
- schedules draft reminders for later review
- exposes a FastAPI backend and a small React review UI

## Architecture

```text
User / UI
   -> FastAPI backend
      -> Prompt engine
      -> ComfyUI integration layer
      -> Local asset storage + SQLite metadata
      -> Caption generator
      -> Draft platform payload builders
      -> Draft scheduler
   -> React frontend for review and editing
```

## Project structure

- `backend/` FastAPI app
- `frontend/` React UI
- `examples/workflows/` sample ComfyUI workflows
- `examples/prompts/` sample themes
- `tests/` unit tests
- `docker/` compose setup

## Current mode
This build is **draft only**.
It prepares platform-ready draft payloads and scheduling metadata, but does not publish externally yet.

## Run locally

### Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Docker compose
```bash
cd docker
docker compose up
```

## Example API call
```bash
curl -X POST http://127.0.0.1:8000/api/drafts \
  -H 'Content-Type: application/json' \
  -d '{
    "theme": "cinematic cyberpunk portrait",
    "tone": "aesthetic",
    "workflow_name": "example_workflow.json",
    "target_platforms": ["x", "instagram", "civitai", "pinterest"],
    "auto_enhance_prompt": true
  }'
```

## Notes
- The ComfyUI client is wired for real API requests, but the draft flow currently uses a local mock artifact for generated asset storage so the project is runnable without a live ComfyUI instance.
- Next step would be swapping the mock artifact with true prompt queueing + history polling + image download.
