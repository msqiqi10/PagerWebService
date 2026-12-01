"""PAGER-KG Platform — Clean FastAPI Backend Entrypoint."""
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from .auth import ROLES, get_current_role
from .db import DB_PATH, get_db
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


@app.get("/api/overview")
def overview(role: str = Depends(get_current_role)):
    conn = get_db()
    ref_graphs = reference.list_reference_graphs()["graphs"]
    ws_list = workspaces.list_accessible_workspaces(role)["workspaces"]
    pag_count = conn.execute("SELECT COUNT(*) FROM ref_pag").fetchone()[0]
    edge_count = conn.execute("SELECT COUNT(*) FROM ref_kg_edge").fetchone()[0]
    db_mb = round(DB_PATH.stat().st_size / (1024 * 1024), 1) if DB_PATH.exists() else 0.0
    return {
        "role": ROLES[role],
        "available_roles": list(ROLES.values()),
        "ref_graphs": ref_graphs,
        "workspaces": ws_list,
        "stats": {"db_size_mb": db_mb, "pag_count": pag_count, "ref_edge_count": edge_count},
    }
