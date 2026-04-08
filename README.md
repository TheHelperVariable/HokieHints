# HokieHints

HokieHints is a Chrome (MV3) side-panel extension plus a FastAPI backend that provides tiered, Socratic coding hints. It can scan a problem page, extract multiple programming questions, pre-generate hints for each tier, and only reveal them when the student is ready.

## Repository layout

- `backend/`: FastAPI API, SQLAlchemy models, SQLite persistence, ARC LLM client, page-scan pipeline.
- `frontend/`: React + Vite UI that builds directly into `extension/`.
- `extension/`: Chrome extension (manifest, service worker, icons) + built UI assets.

## Key features

- Tiered hints (1 to 3) with per-assignment enablement, cooldowns, and max-hint limits.
- "Scholar's Gate" metacognitive check: requests require a written hypothesis.
- Page scan endpoint for the extension: extract questions from raw page text and pre-generate tier hints.
- Basic instructor endpoints: create/list assignments and view lightweight analytics.
- Debug relay for the last page-scan run (useful during development).

## Quickstart (local)

### 1) Backend (FastAPI)

From the repo root:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Create a root `.env` (the backend loads `../.env`):

```bash
cp ../.env.example ../.env
```

Then set at least:

- `ARC_API_KEY` (required)
- `ARC_API_BASE` (optional; defaults to `https://llm-api.arc.vt.edu/v1` in `backend/config.py`)
- `ARC_MODEL` (optional)
- `DATABASE_URL` (optional; defaults to SQLite)

Optional: seed a sample assignment:

```bash
python seed.py
```

Run the API:

```bash
uvicorn main:app --reload --port 8000
```

Verify:

- `http://localhost:8000/api/health`
- `http://localhost:8000/docs`

### 2) Build and load the Chrome extension

Build the UI into `extension/`:

```bash
cd frontend
npm install
npm run build
```

Load it in Chrome:

1. Open `chrome://extensions`
2. Enable Developer mode
3. Click "Load unpacked" and select `extension/`
4. Keep the backend running on `http://localhost:8000`

Usage:

- Navigate to a problem page.
- Click the HokieHints toolbar icon to open the side panel.
- Click "Scan for Questions" and allow the one-time page access permission when prompted.

## Development workflow

- Backend hot reload: `uvicorn main:app --reload --port 8000` (from `backend/`).
- UI dev server: `npm run dev` (from `frontend/`). When not running as an extension, the UI uses sample page text instead of reading the active tab.
- Extension rebuild after UI changes: `npm run build` (from `frontend/`).

## API overview

Backend routes (see `backend/main.py`):

- `POST /api/hint`: request the next hint tier for a student + assignment.
- `GET /api/session/{student_id}/{assignment_id}`: session status + interactions.
- `POST /api/assignments`: create an assignment.
- `GET /api/assignments`: list assignments.
- `GET /api/assignments/{assignment_id}`: fetch an assignment.
- `GET /api/analytics/{assignment_id}`: basic per-student / per-tier counts.
- `POST /api/page-scan`: extract questions from page text and pre-generate tier hints.
- `GET /api/debug/last-scan`: last page-scan prompt/response snapshot (dev only).

## Notes

- The backend currently allows all CORS origins (local MVP convenience).
- The debug endpoint can expose raw prompt/response content; do not enable it in a production deployment as-is.
- No license file is included in this repository.
