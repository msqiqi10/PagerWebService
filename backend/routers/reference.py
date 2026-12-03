"""Public Reference Layer Router (PAGER3 + GOLDEN-GNN + GO-BP)."""
import json
import re
import time
import urllib.parse
from xml.sax.saxutils import escape as xml_escape
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response
from ..db import get_db

router = APIRouter(prefix="/api/ref", tags=["Public Reference (PAGER3 + GOLDEN-GNN)"])
GO_ID_RE = re.compile(r"\((GO:\d+)\)\s*$")


@router.get("/graphs")
def list_reference_graphs():
    conn = get_db()
    rows = conn.execute("SELECT * FROM ref_superpag ORDER BY kind ASC, graph_id ASC").fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["summary"] = json.loads(d.pop("summary_json") or "{}")
        out.append(d)
    return {"graphs": out}


@router.get("/graphs/{graph_id}/subgraph")
def get_reference_subgraph(
    graph_id: str,
    mode: str = Query(default="top_k", pattern="^(top_k|threshold)$"),
    topk: int = Query(default=100, ge=0, le=1000),
    threshold: float = Query(default=2.0, ge=0.0, le=50.0),
    k_node: int = Query(default=5, ge=1, le=50),
    k_term: int = Query(default=10, ge=1, le=100),
    channels: str = Query(default="gene_overlap,pubmed_costudy,shared_go_bp"),
    region: str = Query(default="all"),
):
    t0 = time.perf_counter()
    conn = get_db()
    meta = conn.execute("SELECT * FROM ref_superpag WHERE graph_id = ?", (graph_id,)).fetchone()
    if not meta:
        raise HTTPException(status_code=404, detail="Reference graph not found")

    ch_set = {c.strip() for c in channels.split(",") if c.strip()}
    node_rows = conn.execute(
        """SELECT m.pag_id, m.region, p.name, p.gse_ids, p.pager_direction,
                  p.corrected_direction, p.gs_size, p.pubmed_id, p.geo_title
           FROM ref_superpag_member m
           LEFT JOIN ref_pag p ON p.pag_id = m.pag_id
           WHERE m.graph_id = ?""",
        (graph_id,),
    ).fetchall()

    allowed = set()
    nodes = []
    for r in node_rows:
        if region != "all" and r["region"] != region:
            continue
        allowed.add(r["pag_id"])
        nodes.append(dict(r))

    edges = []
    non_go = [c for c in ("gene_overlap", "pubmed_costudy") if c in ch_set]
    if non_go:
        ph = ",".join("?" * len(non_go))
        for r in conn.execute(
            f"""SELECT edge_id, source_pag, target_pag, edge_type, overlap_count, similarity,
                       shared_pmid_count, shared_pmids, weight
                FROM ref_kg_edge
                WHERE graph_id = ? AND edge_type IN ({ph})
                ORDER BY weight DESC LIMIT 1200""",
            (graph_id, *non_go),
        ).fetchall():
            if r["source_pag"] in allowed and r["target_pag"] in allowed:
                edges.append(dict(r))

    if "shared_go_bp" in ch_set:
        if mode == "threshold":
            for r in conn.execute(
                """SELECT edge_id, source_pag, target_pag, edge_type, go_count,
                          min_pval_conj, weight, best_go_term
                   FROM ref_kg_edge
                   WHERE graph_id = ? AND edge_type = 'shared_go_bp' AND weight >= ?
                   ORDER BY weight DESC LIMIT 800""",
                (graph_id, threshold),
            ).fetchall():
                if r["source_pag"] in allowed and r["target_pag"] in allowed:
                    edges.append(dict(r))
        elif topk > 0:
            node_cnt, term_cnt, kept = {}, {}, 0
            for r in conn.execute(
                """SELECT edge_id, source_pag, target_pag, edge_type, go_count,
                          min_pval_conj, weight, best_go_term
                   FROM ref_kg_edge
                   WHERE graph_id = ? AND edge_type = 'shared_go_bp' AND weight > 1.301
                   ORDER BY weight DESC LIMIT ?""",
                (graph_id, max(topk * 25, 2500)),
            ).fetchall():
                u, v, t = r["source_pag"], r["target_pag"], r["best_go_term"] or ""
                if u not in allowed or v not in allowed:
                    continue
                if node_cnt.get(u, 0) < k_node and node_cnt.get(v, 0) < k_node and term_cnt.get(t, 0) < k_term:
                    edges.append(dict(r))
                    node_cnt[u] = node_cnt.get(u, 0) + 1
                    node_cnt[v] = node_cnt.get(v, 0) + 1
                    term_cnt[t] = term_cnt.get(t, 0) + 1
                    kept += 1
                    if kept >= topk:
                        break

    meta_d = dict(meta)
    meta_d["summary"] = json.loads(meta_d.pop("summary_json") or "{}")
    return {
        "graph": meta_d,
        "nodes": nodes,
        "edges": edges,
        "query_ms": round((time.perf_counter() - t0) * 1000, 1),
    }


@router.get("/graphs/{graph_id}/expand/{pag_id}")
def expand_reference_node(graph_id: str, pag_id: str, cap: int = Query(default=30, ge=1, le=150)):
    t0 = time.perf_counter()
    conn = get_db()
    rows = conn.execute(
        """SELECT edge_id, source_pag, target_pag, edge_type, overlap_count, similarity,
                  shared_pmid_count, shared_pmids, go_count, min_pval_conj, weight, best_go_term
           FROM ref_kg_edge
           WHERE graph_id = ? AND (source_pag = ? OR target_pag = ?)
           ORDER BY weight DESC LIMIT ?""",
        (graph_id, pag_id, pag_id, cap),
    ).fetchall()
    return {"edges": [dict(r) for r in rows], "query_ms": round((time.perf_counter() - t0) * 1000, 1)}


@router.get("/pags")
def list_pags(
    q: str = Query(default=""),
    direction: str = Query(default="all"),
    graph_id: str = Query(default=""),
    min_size: int = Query(default=0, ge=0),
    max_size: int = Query(default=0, ge=0),
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    """Paginated & filterable catalog of Public Reference PAGs for Browse & Advanced Search."""
    t0 = time.perf_counter()
    conn = get_db()
    where = ["1=1"]
    params: list = []

    q_clean = q.strip()
    if q_clean:
        q_like = f"%{q_clean}%"
        q_up = q_clean.upper()
        where.append(
            "(p.pag_id LIKE ? OR p.name LIKE ? OR p.gse_ids LIKE ? OR p.geo_title LIKE ? "
            "OR EXISTS (SELECT 1 FROM ref_pag_gene pg WHERE pg.pag_id = p.pag_id AND pg.gene_upper = ?))"
        )
        params.extend([q_like, q_like, q_like, q_like, q_up])

    if direction and direction != "all":
        where.append("p.corrected_direction = ?")
        params.append(direction)

    if graph_id:
        where.append(
            "EXISTS (SELECT 1 FROM ref_superpag_member gm WHERE gm.pag_id = p.pag_id AND gm.graph_id = ?)"
        )
        params.append(graph_id)

    if min_size > 0:
        where.append("p.gs_size >= ?")
        params.append(min_size)

    if max_size > 0:
        where.append("p.gs_size <= ?")
        params.append(max_size)

    where_sql = " AND ".join(where)
    total = conn.execute(f"SELECT COUNT(*) FROM ref_pag p WHERE {where_sql}", params).fetchone()[0]
    rows = conn.execute(
        f"""SELECT p.pag_id, p.source, p.name, p.gse_ids, p.species, p.pager_direction,
                   p.corrected_direction, p.gs_size, p.pubmed_id, p.geo_title,
                   GROUP_CONCAT(DISTINCT m.graph_id) AS graphs
            FROM ref_pag p
            LEFT JOIN ref_superpag_member m ON m.pag_id = p.pag_id
            WHERE {where_sql}
            GROUP BY p.pag_id
            ORDER BY (COUNT(m.graph_id) > 0) DESC, p.gs_size DESC, p.pag_id ASC
            LIMIT ? OFFSET ?""",
        (*params, limit, offset),
    ).fetchall()

    items = []
    for r in rows:
        d = dict(r)
        d["graphs_list"] = [g for g in (d.pop("graphs") or "").split(",") if g]
        d["pager_url"] = f"https://discovery.informatics.uab.edu/PAGER/index.php/geneset/view/{urllib.parse.quote(d['pag_id'])}"
        items.append(d)

    return {
        "total": total,
        "items": items,
        "limit": limit,
        "offset": offset,
        "query_ms": round((time.perf_counter() - t0) * 1000, 1),
    }


@router.get("/pags/{pag_id}")
def get_pag_detail(pag_id: str):
    t0 = time.perf_counter()
    conn = get_db()
    row = conn.execute("SELECT * FROM ref_pag WHERE pag_id = ?", (pag_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="PAG not found")
    d = dict(row)
    genes = json.loads(d.pop("genes_json") or "[]")
    d["genes_preview"] = genes[:80]
    d["gene_count"] = len(genes)
    d["pager_url"] = f"https://discovery.informatics.uab.edu/PAGER/index.php/geneset/view/{urllib.parse.quote(pag_id)}"
    d["pager_search_url"] = f"https://discovery.informatics.uab.edu/PAGER/index.php/search/basic/{urllib.parse.quote(d['gse_ids'] or pag_id)}"
    d["query_ms"] = round((time.perf_counter() - t0) * 1000, 1)
    return d


@router.get("/edges/{edge_id}/genes")
def get_edge_gene_evidence(
    edge_id: int,
    max_terms: int = Query(default=20, ge=1, le=50),
    max_genes: int = Query(default=35, ge=5, le=80),
):
    t0 = time.perf_counter()
    conn = get_db()
    edge = conn.execute("SELECT * FROM ref_kg_edge WHERE edge_id = ?", (edge_id,)).fetchone()
    if not edge:
        raise HTTPException(status_code=404, detail="Edge not found")
    e = dict(edge)
    pag_a = conn.execute("SELECT pag_id, name, gse_ids, corrected_direction, genes_json FROM ref_pag WHERE pag_id = ?", (e["source_pag"],)).fetchone()
    pag_b = conn.execute("SELECT pag_id, name, gse_ids, corrected_direction, genes_json FROM ref_pag WHERE pag_id = ?", (e["target_pag"],)).fetchone()
    ga = set(json.loads(pag_a["genes_json"] or "[]")) if pag_a else set()
    gb = set(json.loads(pag_b["genes_json"] or "[]")) if pag_b else set()
    shared_ab = sorted(ga & gb)

    breakdown, heatmap = [], None
    if e["edge_type"] == "shared_go_bp" and e.get("go_terms_pipe"):
        raw_t = [x.strip() for x in e["go_terms_pipe"].split("|") if x.strip()]
        raw_p = [x.strip() for x in (e.get("go_pvals_pipe") or "").split("|")]
        pairs = []
        for idx, lbl in enumerate(raw_t):
            pv = 1.0
            if idx < len(raw_p):
                try:
                    pv = float(raw_p[idx])
                except ValueError:
                    pass
            m = GO_ID_RE.search(lbl)
            pairs.append((pv, m.group(1) if m else lbl, lbl))
        pairs.sort(key=lambda x: x[0])
        sel = pairs[:max_terms]

        go_ids = [x[1] for x in sel]
        go_map = {}
        if go_ids:
            ph = ",".join("?" * len(go_ids))
            for r in conn.execute(f"SELECT go_id, genes_json FROM ref_go_term WHERE go_id IN ({ph})", go_ids).fetchall():
                go_map[r["go_id"]] = set(json.loads(r["genes_json"]))

        def _norm_dir(pag_row) -> str:
            if not pag_row:
                return "unknown"
            d = (pag_row["corrected_direction"] or "").strip().lower()
            if d in ("up", "up-regulated", "upregulated"):
                return "up"
            if d in ("dn", "down", "down-regulated", "downregulated"):
                return "down"
            nm = (pag_row["name"] or "").strip().lower()
            if nm.endswith(" up") or nm.endswith("-up") or " up " in nm or "-up-" in nm:
                return "up"
            if nm.endswith(" dn") or nm.endswith("-dn") or nm.endswith(" down") or nm.endswith("-down") or " dn " in nm or " down " in nm:
                return "down"
            return "unknown"

        dir_a = _norm_dir(pag_a)
        dir_b = _norm_dir(pag_b)

        gterm_cnt: dict[str, int] = {}
        for pv, gid, lbl in sel:
            gset = go_map.get(gid, set())
            in_a, in_b, both = sorted(ga & gset), sorted(gb & gset), sorted(ga & gb & gset)
            for g in set(in_a) | set(in_b):
                gterm_cnt[g] = gterm_cnt.get(g, 0) + 1
            amigo_url = f"https://amigo.geneontology.org/amigo/term/{urllib.parse.quote(gid)}" if gid.startswith("GO:") else ""
            breakdown.append({
                "go_id": gid, "label": lbl, "conj_adjp": pv,
                "amigo_url": amigo_url,
                "leading_both": both,
                "in_a_only": [g for g in in_a if g not in gb],
                "in_b_only": [g for g in in_b if g not in ga],
            })
        # Sort genes by how many GO terms share them (descending), then in-both-studies, then name
        ranked = sorted(
            gterm_cnt.keys(),
            key=lambda g: (-gterm_cnt[g], -(1 if (g in ga and g in gb) else 0), g),
        )[:max_genes]

        # Matrix encoding:
        #  -1 = gene NOT annotated in this GO term (render blank / NA)
        #   0 = gene annotated in this GO term, not DE in Study A or Study B
        #   1 = annotated & in Study A only
        #   2 = annotated & in Study B only
        #   3 = annotated & in BOTH Study A and Study B
        matrix = []
        for b in breakdown:
            gset = go_map.get(b["go_id"], set())
            both_s = set(b["leading_both"])
            a_only_s = set(b["in_a_only"])
            b_only_s = set(b["in_b_only"])
            row_vals = []
            for g in ranked:
                if g in both_s:
                    row_vals.append(3)
                elif g in a_only_s:
                    row_vals.append(1)
                elif g in b_only_s:
                    row_vals.append(2)
                elif gset and g not in gset:
                    row_vals.append(-1)
                else:
                    row_vals.append(0)
            matrix.append(row_vals)

        heatmap = {
            "terms": [b["label"] for b in breakdown],
            "go_ids": [b["go_id"] for b in breakdown],
            "pvals": [b["conj_adjp"] for b in breakdown],
            "genes": ranked,
            "gene_term_counts": [gterm_cnt[g] for g in ranked],
            "dir_a": dir_a,
            "dir_b": dir_b,
            "matrix": matrix,
        }

    return {
        "edge": {k: e[k] for k in ("edge_id", "graph_id", "source_pag", "target_pag", "edge_type", "go_count", "best_go_term", "weight", "overlap_count", "similarity", "shared_pmids")},
        "pag_a": {k: pag_a[k] for k in ("pag_id", "name", "gse_ids", "corrected_direction")} if pag_a else {},
        "pag_b": {k: pag_b[k] for k in ("pag_id", "name", "gse_ids", "corrected_direction")} if pag_b else {},
        "n_genes_a": len(ga),
        "n_genes_b": len(gb),
        "n_shared_ab": len(shared_ab),
        "shared_genes_ab": shared_ab[:100],
        "go_breakdown": breakdown,
        "heatmap": heatmap,
        "query_ms": round((time.perf_counter() - t0) * 1000, 1),
    }


@router.get("/graphs/{graph_id}/export.graphml")
def export_reference_graphml(graph_id: str, topk: int = Query(default=100, ge=0, le=1000)):
    sub = get_reference_subgraph(
        graph_id,
        mode="top_k",
        topk=topk,
        threshold=2.0,
        k_node=5,
        k_term=10,
        channels="gene_overlap,pubmed_costudy,shared_go_bp",
        region="all",
    )
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<graphml xmlns="http://graphml.graphdrawing.org/xmlns">',
        '  <key id="d_name" for="node" attr.name="name" attr.type="string"/>',
        '  <key id="d_reg" for="node" attr.name="region" attr.type="string"/>',
        '  <key id="e_type" for="edge" attr.name="edge_type" attr.type="string"/>',
        f'  <graph id="{xml_escape(graph_id)}" edgedefault="undirected">',
    ]
    for n in sub["nodes"]:
        lines.append(f'    <node id="{xml_escape(n["pag_id"])}"><data key="d_name">{xml_escape(str(n.get("name","")))}</data><data key="d_reg">{xml_escape(str(n.get("region","")))}</data></node>')
    for e in sub["edges"]:
        lines.append(f'    <edge id="e{e["edge_id"]}" source="{xml_escape(e["source_pag"])}" target="{xml_escape(e["target_pag"])}"><data key="e_type">{xml_escape(e["edge_type"])}</data></edge>')
    lines.append("  </graph>\n</graphml>")
    return Response(content="\n".join(lines), media_type="application/xml", headers={"Content-Disposition": f'attachment; filename="{graph_id}.graphml"'})
