# Comfy Social Studio

Draft-first social content automation system for ComfyUI-generated images.

## What it does
- generates image prompts from a theme
- injects prompts into ComfyUI workflow JSON
- queues prompts to ComfyUI
- polls ComfyUI history for completion
- downloads generated output when available
- falls back to a local mock artifact when ComfyUI is unavailable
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
         -> workflow load
         -> prompt inject
         -> queue prompt
         -> poll history
         -> download image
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

## Publishing mode
This build now supports a real Instagram publishing path when OAuth is configured.
This build now also supports real X posting with text-only posts and optional single-image uploads when a user access token is configured.

### X setup
Add these backend environment variables:

```env
X_ACCESS_TOKEN=...
X_ACCOUNT_HANDLE=@yourhandle
X_ACCOUNT_LABEL=Your X account
```

Optional OAuth connection settings:

```env
X_CLIENT_ID=...
X_CLIENT_SECRET=...
X_REDIRECT_URI=http://127.0.0.1:8000/api/platforms/x/callback
X_SCOPES_RAW=tweet.read tweet.write users.read offline.access
```

Notes:
- The easiest working route is a user access token generated for your own account in the X developer portal.
- X posting currently supports text-only posts and single-image posts.
- Multi-image X posts are not implemented yet.

### Instagram setup
Add these backend environment variables:

```env
PUBLIC_APP_URL=https://your-public-backend-url
INSTAGRAM_CLIENT_ID=...
INSTAGRAM_CLIENT_SECRET=...
INSTAGRAM_REDIRECT_URI=https://your-public-backend-url/api/platforms/instagram/callback
INSTAGRAM_SCOPES_RAW=instagram_business_basic,instagram_business_content_publish
```

Notes:
- The backend must be publicly reachable so Instagram can hit the OAuth callback.
- Published images must also be reachable by Instagram, so `PUBLIC_APP_URL` must serve `/assets/...` externally.
- Use an Instagram Business or Creator account linked to a Facebook Page.

### Manual access token setup
If you already have a working Meta access token and do not want to finish OAuth app setup yet, the scheduling dashboard now supports a manual Instagram token path.

Use the dashboard's platform connector panel to paste:
- access token
- optional account label
- optional account handle
- Instagram business account ID, recommended
- optional Facebook page name

This stores the token in the existing platform connection model and lets scheduled publishing use it directly.

### Cloudinary public image upload
For local-only setups where generated images are not publicly reachable, you can upload generated images to Cloudinary and use the returned public URL for Instagram publishing.

Add this backend environment variable:

```env
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
```

When set, newly generated images are uploaded to Cloudinary automatically and the returned public URL is used for Instagram publishing.

Notes:
- Existing drafts created before adding the Cloudinary credentials will not automatically get public URLs unless regenerated.

## Run locally

### One click

#### macOS / Linux
```bash
./start.sh
```

#### Windows
```bat
start.bat
```

This starts both the backend and frontend together.

### Secure tailnet setup
1. Copy `backend/.env.example` to `backend/.env`
2. Set a long random `COMFY_SOCIAL_API_KEY`
3. Set `COMFY_SOCIAL_ALLOWED_ORIGINS_RAW` to the exact frontend origins you use, for example:
```env
COMFY_SOCIAL_ALLOWED_ORIGINS_RAW=http://100.116.24.72:4173,http://127.0.0.1:4173,http://localhost:4173
```
4. `start.bat` now reads `backend/.env` and automatically passes `COMFY_SOCIAL_API_KEY` into the frontend as `VITE_API_KEY`
5. If needed, you can still override the frontend backend URL manually before launch:
```bat
set VITE_API_BASE_URL=http://100.116.24.72:8000
```

Shell launcher modes:
```bash
./start.sh local   # local Python + npm
./start.sh docker  # Docker Compose
./start.sh auto    # local first, then Docker fallback
```

Default URLs:
- Backend: `http://127.0.0.1:8000`
- Frontend: `http://127.0.0.1:4173`

You can override them if needed:
```bash
API_PORT=8001 WEB_PORT=4174 ./start.sh
```

### Manual backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Manual frontend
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

## ComfyUI notes
- Default ComfyUI endpoint: `http://127.0.0.1:8188`
- The backend now performs real queue, poll, and download operations against ComfyUI when available.
- If ComfyUI is offline or a workflow does not return downloadable images yet, the system falls back to a local mock artifact so draft creation still works.
- You can point to another ComfyUI base URL with environment config later.

## Example API call
```bash
curl -X POST http://127.0.0.1:8000/api/drafts \
  -H 'Content-Type: application/json' \
  -d '{
    "theme": "cinematic cyberpunk portrait",
    "tone": "aesthetic",
    "workflow_name": "basic_jolan_workflow.json",
    "target_platforms": ["x", "instagram", "civitai", "pinterest"],
    "auto_enhance_prompt": true
  }'
```
