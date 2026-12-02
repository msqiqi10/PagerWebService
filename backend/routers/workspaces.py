"""Private Multi-Tenant Single-Cell Workspaces Router (strictly isolated by workspace_id + role)."""
import json
import time
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import HTMLResponse, Response
from ..auth import assert_workspace_access, get_current_role
from ..db import get_db
from ..v7_bridge import get_data_path, get_v7_app_html

router = APIRouter(prefix="/api/workspaces", tags=["Private Single-Cell Workspaces"])


@router.get("")
def list_accessible_workspaces(role: str = Depends(get_current_role)):
    conn = get_db()
    rows = conn.execute("SELECT * FROM ws_project ORDER BY workspace_id").fetchall()
    visible = []
    for r in rows:
        allowed = json.loads(r["allowed_roles_json"] or "[]")
        if role in allowed:
            d = dict(r)
            d["allowed_roles"] = allowed
            d["config"] = json.loads(d.pop("config_json") or "{}")
            visible.append(d)
    return {"role": role, "workspaces": visible}


@router.get("/{workspace_id}/graph")
def get_workspace_graph(
    workspace_id: str,
    role: str = Depends(get_current_role),
    grouping: str = Query(default=""),
    net_layer: str = Query(default="full", pattern="^(full|abc|ab|cur)$"),
    unit: str = Query(default="all"),
    show_m: bool = Query(default=True),
    min_jaccard: float = Query(default=0.25, ge=0.0, le=1.0),
    min_shared: int = Query(default=3, ge=1, le=100),
    show_r: bool = Query(default=True),
    max_rq: float = Query(default=1e-4, gt=0.0, le=1.0),
    top_r: int = Query(default=140, ge=0, le=1000),
    robust_only: bool = Query(default=False),
    gene_q: str = Query(default=""),
    deg_only: bool = Query(default=False),
):
    t0 = time.perf_counter()
    ws = assert_workspace_access(workspace_id, role)
    conn = get_db()

    active_grp = grouping or ws["config"].get("default_grouping", "")
    grp_meta = ws["config"].get("groupings", {}).get(active_grp, {})
    grp_names = grp_meta.get("names", {})

    # Optional gene highlight lookup (A3: distinguishes DEG hit vs all annotated)
    highlighted_terms = set()
    if gene_q.strip():
        gq = gene_q.strip().upper()
        deg_sql = "AND is_deg_hit = 1" if deg_only else ""
        for r in conn.execute(
            f"SELECT DISTINCT term_idx FROM ws_gene_term WHERE workspace_id = ? AND gene_upper = ? {deg_sql}",
            (workspace_id, gq),
        ).fetchall():
            highlighted_terms.add(r["term_idx"])

    nodes = []
    for r in conn.execute("SELECT * FROM ws_term WHERE workspace_id = ? ORDER BY term_idx", (workspace_id,)).fetchall():
        d = dict(r)
        st = json.loads(d.pop("stats_json") or "{}")
        g_id = st.get("groupings", {}).get(active_grp, d["grp_default"])
        cls_list = st.get("cls", [])
        in_unit = True if unit == "all" else ((unit in cls_list) or (d["best_unit"] == unit))
        nodes.append({
            "term_idx": d["term_idx"],
            "term_id": d["term_id"],
            "term_name": d["term_name"],
            "src": d["src"],
            "best_unit": d["best_unit"],
            "q_val": d["q_val"],
            "direction": d["direction"],
            "n_genes": d["n_genes"],
            "grp_id": g_id,
            "grp_label": grp_names.get(g_id, g_id) if isinstance(grp_names, dict) else g_id,
            "in_unit": in_unit,
            "anchor": st.get("anchor", False),
            "rf": st.get("rf"),
            "ld": st.get("ld"),
            "lt": st.get("lt"),
            "highlighted": d["term_idx"] in highlighted_terms,
        })

    m_edges = []
    if show_m:
        for r in conn.execute(
            """SELECT edge_id, src_idx, tgt_idx, jaccard, shared_n
               FROM ws_edge
               WHERE workspace_id = ? AND edge_kind = 'm_type'
                 AND jaccard >= ? AND shared_n >= ?
               ORDER BY jaccard DESC LIMIT 600""",
            (workspace_id, min_jaccard, min_shared),
        ).fetchall():
            m_edges.append(dict(r))

    r_edges = []
    if show_r and top_r > 0:
        rob_sql = "AND robust = 1" if robust_only else ""
        for r in conn.execute(
            f"""SELECT edge_id, src_idx, tgt_idx, q_val, n_links, mu, robust, cross_grp
                FROM ws_edge
                WHERE workspace_id = ? AND edge_kind = 'r_type' AND net_layer = ?
                  AND q_val <= ? {rob_sql}
                ORDER BY q_val ASC LIMIT ?""",
            (workspace_id, net_layer, max_rq, top_r),
        ).fetchall():
            r_edges.append(dict(r))

    return {
        "workspace": ws,
        "active_grouping": active_grp,
        "nodes": nodes,
        "m_edges": m_edges,
        "r_edges": r_edges,
        "highlighted_count": len(highlighted_terms),
        "query_ms": round((time.perf_counter() - t0) * 1000, 1),
    }


@router.get("/{workspace_id}/terms/{term_idx}")
def get_workspace_term_detail(
    workspace_id: str,
    term_idx: int,
    role: str = Depends(get_current_role),
):
    t0 = time.perf_counter()
    assert_workspace_access(workspace_id, role)
    conn = get_db()
    row = conn.execute(
        "SELECT * FROM ws_term WHERE workspace_id = ? AND term_idx = ?", (workspace_id, term_idx)
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Term not found")
    d = dict(row)
    d["stats"] = json.loads(d.pop("stats_json") or "{}")
    d["query_ms"] = round((time.perf_counter() - t0) * 1000, 1)
    return d


@router.get("/{workspace_id}/v7-app", response_class=HTMLResponse)
def get_workspace_v7_app(workspace_id: str, role: str = Query(default="yue_admin")):
    """Serve the 100%-parity v7 Explorer UI, strictly role-checked."""
    assert_workspace_access(workspace_id, role)
    html_out = get_v7_app_html(workspace_id)
    if html_out is None:
        raise HTTPException(status_code=404, detail="v7 template not available for workspace")
    return HTMLResponse(content=html_out)


@router.get("/{workspace_id}/v7-data")
def get_workspace_v7_data(workspace_id: str, role: str = Depends(get_current_role)):
    """Serve the full v7 JSON data payload (gzipped by FastAPI GZipMiddleware), strictly role-checked."""
    assert_workspace_access(workspace_id, role)
    p = get_data_path(workspace_id)
    if not p or not p.exists():
        raise HTTPException(status_code=404, detail="v7 data file not found")
    return Response(content=p.read_bytes(), media_type="application/json")
