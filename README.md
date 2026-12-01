# PAGER-KG Platform (Clean Standalone v2)

Clean, modular multi-tenant platform combining:
- **Public Reference Layer (`ref_*`)**: PAGER3 + GOLDEN-GNN (Pair & Up/Down KGs + on-demand Leading Genes & Gene × GO-BP Heatmap)
- **Strictly Isolated Private Workspaces (`ws_*`)**: `amin_brain` (Armin + Yue) & `inkt` (Rob Welner + Yue), enforced by role-based access control (`403` across private workspaces) + PostgreSQL RLS-ready schema
- **One-Way Reference Lookup**: Any private single-cell workspace can query the Public Reference Layer (GOLDEN-GNN + PAGER3) without exposing private data

## Architecture
- `db/schema_sqlite.sql` — SQLite WAL schema (local POC)
- `db/schema_postgres.sql` — 1:1 PostgreSQL 16 schema with `JSONB`, `pg_trgm`, and Row-Level Security (RLS)
- `etl/ingest_all.py` — Clean read-only ETL ingesting GOLDEN-GNN, GO-BP GMT, AMIN Brain v7, and iNKT v7
- `backend/` — Modular FastAPI (`routers/reference.py`, `routers/workspaces.py`, `routers/cross.py`, `routers/layouts.py`, `auth.py`)
- `frontend/` — React + TypeScript + Vite (`src/App.tsx`, `GraphCanvas.tsx`, `HeatmapSvg.tsx`, `VisualKeyBar.tsx`)

## Quick Start
```bash
# 1. Build DB (~22s)
.venv/bin/python etl/ingest_all.py

# 2. Start FastAPI backend (Swagger UI: http://127.0.0.1:8000/docs)
.venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000

# 3. Start Vite React frontend (http://127.0.0.1:5173/)
cd frontend && npm run dev
```
