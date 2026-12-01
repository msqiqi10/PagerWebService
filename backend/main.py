"""PAGER-KG Platform — Clean FastAPI Backend Entrypoint."""
from pathlib import Path
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from .auth import ROLES, get_current_role
from .db import get_db, get_db_path
from .routers import cross, layouts, reference, workspaces

app = FastAPI(
    title="PAGER-KG Unified Platform API",
    version="1.0.0",
    description="Public Reference (PAGER3 + GOLDEN-GNN) + Strictly Isolated Private Single-Cell Workspaces",
)

app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(reference.router)
app.include_router(workspaces.router)
app.include_router(cross.router)
app.include_router(layouts.router)


@app.get("/api/health", tags=["Health"])
def health():
    db_path = get_db_path()
    db_ok = False
    if db_path.exists():
        try:
            get_db().execute("SELECT 1").fetchone()
            db_ok = True
        except Exception:
            db_ok = False
    return {"status": "ok" if db_ok else "degraded", "db_ready": db_ok, "version": app.version}


@app.get("/api/overview")
def overview(role: str = Depends(get_current_role)):
    conn = get_db()
    ref_graphs = reference.list_reference_graphs()["graphs"]
    ws_list = workspaces.list_accessible_workspaces(role)["workspaces"]
    pag_count = conn.execute("SELECT COUNT(*) FROM ref_pag").fetchone()[0]
    edge_count = conn.execute("SELECT COUNT(*) FROM ref_kg_edge").fetchone()[0]
    db_path = get_db_path()
    db_mb = round(db_path.stat().st_size / (1024 * 1024), 1) if db_path.exists() else 0.0
    return {
        "role": ROLES[role],
        "available_roles": list(ROLES.values()),
        "ref_graphs": ref_graphs,
        "workspaces": ws_list,
        "stats": {"db_size_mb": db_mb, "pag_count": pag_count, "ref_edge_count": edge_count},
    }


# Production SPA serving: if frontend/dist exists (e.g., inside Docker), serve compiled React assets
_DIST_DIR = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if _DIST_DIR.exists():
    _assets = _DIST_DIR / "assets"
    if _assets.exists():
        app.mount("/assets", StaticFiles(directory=str(_assets)), name="assets")

    @app.get("/", include_in_schema=False)
    def serve_spa_root():
        return FileResponse(str(_DIST_DIR / "index.html"))
