"""One-Way Reference Lookup Router:
Private Workspace -> Public Reference (GOLDEN-GNN + PAGER3).
STRICT ISOLATION: Never leaks data between private workspaces (e.g. Rob never sees Armin).
"""
import json
import time
import urllib.parse
from pydantic import BaseModel
from fastapi import APIRouter, Depends, Query
from ..auth import get_current_role
from ..db import get_db

router = APIRouter(prefix="/api/cross", tags=["One-Way Reference Lookup & Scoped Search"])


class EnrichRequest(BaseModel):
    genes: list[str]
    source_label: str = ""


@router.post("/to-reference")
def lookup_public_reference(req: EnrichRequest):
    """Map ANY gene list (e.g. from a private scRNA-seq workspace) to Public Reference (GOLDEN-GNN + PAGER3)."""
    t0 = time.perf_counter()
    genes = sorted({g.strip().upper() for g in req.genes if g and g.strip()})[:400]
    if not genes:
        return {"source_label": req.source_label, "n_input": 0, "pags": [], "query_ms": 0}

    conn = get_db()
    ph = ",".join("?" * len(genes))
    rows = conn.execute(
        f"""SELECT pg.pag_id, p.name, p.gse_ids, p.corrected_direction, p.gs_size,
                   COUNT(DISTINCT pg.gene_upper) AS overlap,
                   GROUP_CONCAT(DISTINCT pg.gene_upper) AS hit_genes,
                   GROUP_CONCAT(DISTINCT m.graph_id) AS graphs
            FROM ref_pag_gene pg
            JOIN ref_pag p ON p.pag_id = pg.pag_id
            LEFT JOIN ref_superpag_member m ON m.pag_id = pg.pag_id
            WHERE pg.gene_upper IN ({ph})
            GROUP BY pg.pag_id
            ORDER BY overlap DESC, (m.graph_id IS NOT NULL) DESC, p.gs_size ASC
            LIMIT 15""",
        genes,
    ).fetchall()

    pags = []
    for r in rows:
        d = dict(r)
        union = len(genes) + (d["gs_size"] or 0) - d["overlap"]
        d["jaccard"] = round(d["overlap"] / union, 4) if union > 0 else 0.0
        d["hit_genes_list"] = (d.pop("hit_genes") or "").split(",")[:18]
        d["graphs_list"] = [g for g in (d.pop("graphs") or "").split(",") if g]
        d["pager_url"] = f"https://discovery.informatics.uab.edu/PAGER/index.php/geneset/view/{urllib.parse.quote(d['pag_id'])}"
        pags.append(d)

    return {
        "source_label": req.source_label,
        "n_input": len(genes),
        "pags": pags,
        "pager_analyze_url": "https://discovery.informatics.uab.edu/PAGER/index.php/search/advanced",
        "query_ms": round((time.perf_counter() - t0) * 1000, 1),
    }


@router.get("/search")
def role_scoped_search(
    q: str = Query(default=""),
    role: str = Depends(get_current_role),
):
    """Search Public Reference + ONLY the Private Workspaces accessible to the current role."""
    t0 = time.perf_counter()
    query = q.strip()
    if not query:
        return {"query": "", "role": role, "ref_pags": [], "workspace_hits": {}, "pager": {}}

    conn = get_db()
    q_like = f"%{query}%"
    q_up = query.upper()

    # 1. Public Reference (always visible)
    pags_meta = [
        dict(r)
        for r in conn.execute(
            """SELECT p.pag_id, p.name, p.gse_ids, p.corrected_direction, p.gs_size,
                      GROUP_CONCAT(DISTINCT m.graph_id) AS graphs, 'metadata' AS match_via
               FROM ref_pag p
               LEFT JOIN ref_superpag_member m ON m.pag_id = p.pag_id
               WHERE p.pag_id LIKE ? OR p.gse_ids LIKE ? OR p.name LIKE ? OR p.geo_title LIKE ?
               GROUP BY p.pag_id LIMIT 10""",
            (q_like, q_like, q_like, q_like),
        ).fetchall()
    ]
    seen = {r["pag_id"] for r in pags_meta}
    pags_gene = [
        dict(r)
        for r in conn.execute(
            """SELECT p.pag_id, p.name, p.gse_ids, p.corrected_direction, p.gs_size,
                      GROUP_CONCAT(DISTINCT m.graph_id) AS graphs, 'gene' AS match_via
               FROM ref_pag_gene pg
               JOIN ref_pag p ON p.pag_id = pg.pag_id
               LEFT JOIN ref_superpag_member m ON m.pag_id = pg.pag_id
               WHERE pg.gene_upper = ?
               GROUP BY p.pag_id
               ORDER BY (m.graph_id IS NOT NULL) DESC, p.gs_size ASC LIMIT 10""",
            (q_up,),
        ).fetchall()
        if r["pag_id"] not in seen
    ]

    # 2. Strictly role-filtered Private Workspaces
    ws_hits = {}
    for ws in conn.execute("SELECT workspace_id, name, allowed_roles_json FROM ws_project").fetchall():
        if role not in json.loads(ws["allowed_roles_json"] or "[]"):
            continue
        ws_id = ws["workspace_id"]
        by_term = [
            dict(r)
            for r in conn.execute(
                """SELECT term_idx, term_id, term_name, best_unit, 'term' AS match_via
                   FROM ws_term WHERE workspace_id = ? AND (term_id LIKE ? OR term_name LIKE ?) LIMIT 8""",
                (ws_id, q_like, q_like),
            ).fetchall()
        ]
        seen_t = {r["term_idx"] for r in by_term}
        by_gene = [
            dict(r)
            for r in conn.execute(
                """SELECT t.term_idx, t.term_id, t.term_name, t.best_unit, 'gene' AS match_via
                   FROM ws_gene_term g
                   JOIN ws_term t ON t.workspace_id = g.workspace_id AND t.term_idx = g.term_idx
                   WHERE g.workspace_id = ? AND g.gene_upper = ? LIMIT 8""",
                (ws_id, q_up),
            ).fetchall()
            if r["term_idx"] not in seen_t
        ]
        combined = (by_term + by_gene)[:10]
        if combined:
            ws_hits[ws_id] = {"workspace_name": ws["name"], "hits": combined}

    return {
        "query": query,
        "role": role,
        "ref_pags": (pags_meta + pags_gene)[:14],
        "workspace_hits": ws_hits,
        "pager": {
            "search_url": f"https://discovery.informatics.uab.edu/PAGER/index.php/search/basic/{urllib.parse.quote(query)}",
            "pag_url": f"https://discovery.informatics.uab.edu/PAGER/index.php/geneset/view/{urllib.parse.quote(query)}"
            if q_up.startswith(("GEX", "WAG", "PAG", "FAG"))
            else None,
        },
        "query_ms": round((time.perf_counter() - t0) * 1000, 1),
    }
