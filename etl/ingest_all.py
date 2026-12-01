#!/usr/bin/env python3
"""Clean ETL for PAGER-KG Platform:
Ingests Public Reference (GOLDEN-GNN + GO-BP GMT) into ref_*
and Private Workspaces (AMIN Brain v7, iNKT v7) into ws_* (strictly isolated by workspace_id).
"""
import csv
import json
import re
import sqlite3
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "data" / "pager_kg.db"
SCHEMA_SQL = ROOT / "db" / "schema_sqlite.sql"

Z_ROOT = Path("/Users/zeruzhang/Documents/zhou2_latest_20260929")
DL_ROOT = Z_ROOT / "deliverables_clean_latest"
BIO3_ROOT = Z_ROOT / "bio3"

PAG_META_CSV = DL_ROOT / "project/data/human_only_085_090/subset085/enriched_gs_metadata_subset085_human.csv"
NODES_DIR_CSV = DL_ROOT / "project/outputs/2026-11-21/kg_pagid_layer/updown_kg/nodes_direction_all.csv"
GENE_MEMBERS_JSON = DL_ROOT / "project/KnowledgeGraph/gene_members_cache.json"
GO_GMT_PATH = DL_ROOT / "archive/2026-09-10/manuscript/current_manuscript_materials_20260910/support/table_completion/annotation_libraries/GO_Biological_Process_2023.gmt"
PAIR_DIR_085 = DL_ROOT / "project/outputs/2026-11-21/kg_pagid_layer/pair_kg/TOP5_GNN_STRUCTLITE_OVERLAP_085"
UPDOWN_DIR = DL_ROOT / "project/outputs/2026-11-21/kg_pagid_layer/updown_kg"
GNN_ASSIGN_085 = DL_ROOT / "project/goal_20260723_leiden_clustering/paper_artifacts_pubmedbert_gnn_structlite_vs_goldenfusion/04_comparison/uniform_resolution/assignments/pubmedbert_gnn_085_leiden_assignments.csv"
BETA_ASSIGN_085 = DL_ROOT / "project/goal_20260723_leiden_clustering/paper_artifacts_pubmedbert_gnn_structlite_vs_goldenfusion/04_comparison/uniform_resolution/assignments/pubmedbert_structlite_085_leiden_assignments.csv"
TABLE_S3_V3 = DL_ROOT / "archive/2026-10-16_yue_figure_tables/table_cluster_summary/deepseek_name_summary/Supplemental_Table_S3_cluster_function_summary_v3_deepseek.csv"

BRAIN_JSON = BIO3_ROOT / "armin_brain/2026-11-27_explorer_v7/cache/data_v3.json"
INKT_JSON = BIO3_ROOT / "iNKT_by_date/2026-11-30/explorer_v7/cache/data_v6.json"

csv.field_size_limit(sys.maxsize)
GO_RE = re.compile(r"\((GO:\d+)\)\s*$")


def pf(v):
    if v is None or v == "":
        return None
    try:
        return float(v)
    except ValueError:
        return None


def pi(v):
    if v is None or v == "":
        return None
    try:
        return int(float(v))
    except ValueError:
        return None


def ingest_reference(conn: sqlite3.Connection) -> None:
    t0 = time.time()
    # 1. GO-BP GMT
    go_rows = []
    with open(GO_GMT_PATH, "r", encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 3:
                continue
            label = parts[0].strip()
            genes = [g.strip() for g in parts[2:] if g.strip()]
            m = GO_RE.search(label)
            go_id = m.group(1) if m else label
            term_name = GO_RE.sub("", label).strip() if m else label
            go_rows.append((go_id, label, term_name, len(genes), json.dumps(genes)))
    conn.executemany("INSERT OR REPLACE INTO ref_go_term VALUES (?,?,?,?,?)", go_rows)
    print(f"[REF] GO-BP GMT: {len(go_rows)} terms")

    # 2. PAG metadata + 4.84M pag_gene
    with open(GENE_MEMBERS_JSON, "r", encoding="utf-8") as f:
        gene_members = json.load(f)
    dir_map = {}
    with open(NODES_DIR_CSV, "r", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            dir_map[r["GS_ID"]] = (r.get("pager_label", ""), r.get("corrected_direction", ""))

    pag_rows, pg_rows = [], []
    with open(PAG_META_CSV, "r", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            gs_id = r["GS_ID"]
            genes = gene_members.get(gs_id, [])
            p_dir, c_dir = dir_map.get(gs_id, (r.get("direction", ""), ""))
            if not c_dir:
                c_dir = "higher_in_A" if p_dir == "dn" else ("lower_in_A" if p_dir == "up" else "")
            pag_rows.append((
                gs_id, "rummageo", r.get("NAME", ""), r.get("gse_ids", ""), "Homo sapiens",
                p_dir or r.get("direction", ""), c_dir, pi(r.get("GS_SIZE")) or len(genes),
                r.get("PUBMED_ID", ""), r.get("DESCRIPTION", ""), r.get("geo_series_title", ""),
                r.get("mesh_descriptors", ""), json.dumps(genes),
            ))
            for g in genes:
                pg_rows.append((g.upper(), gs_id))
    conn.executemany("INSERT OR REPLACE INTO ref_pag VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", pag_rows)
    conn.executemany("INSERT INTO ref_pag_gene VALUES (?,?)", pg_rows)
    print(f"[REF] PAGs: {len(pag_rows)} PAGs, {len(pg_rows):,} pag_gene rows ({time.time() - t0:.2f}s)")

    # 3. GOLDEN-GNN Pair KGs (0.85)
    gnn_c, beta_c = {}, {}
    with open(GNN_ASSIGN_085, "r", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            gnn_c.setdefault(int(r["cluster"]), set()).add(r["GS_ID"])
    with open(BETA_ASSIGN_085, "r", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            beta_c.setdefault(int(r["cluster"]), set()).add(r["GS_ID"])

    def load_edges_csv(graph_id: str, edge_csv: Path) -> tuple[int, int]:
        batch, n_tot, n_go = [], 0, 0
        with open(edge_csv, "r", encoding="utf-8") as ef:
            for er in csv.DictReader(ef):
                et = er["edge_type"]
                if et == "shared_go_bp":
                    n_go += 1
                    wt = pf(er.get("goNegLogAdjP_conj")) or 0.0
                elif et == "gene_overlap":
                    wt = pf(er.get("similarity")) or 0.0
                else:
                    wt = pf(er.get("shared_pmid_count")) or 1.0
                batch.append((
                    graph_id, er["source"], er["target"], et,
                    pi(er.get("overlap_count")), pf(er.get("similarity")),
                    pi(er.get("shared_pmid_count")), er.get("shared_pmids") or None,
                    pi(er.get("go_count")), pf(er.get("min_pval_conj")), wt,
                    er.get("best_go_term") or None, er.get("go_terms") or None,
                    er.get("go_term_pvals_conj") or None, er.get("overlap_genes") or None,
                ))
                n_tot += 1
                if len(batch) >= 10000:
                    conn.executemany(
                        """INSERT INTO ref_kg_edge (
                            graph_id, source_pag, target_pag, edge_type, overlap_count, similarity,
                            shared_pmid_count, shared_pmids, go_count, min_pval_conj, weight,
                            best_go_term, go_terms_pipe, go_pvals_pipe, overlap_genes
                        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                        batch,
                    )
                    batch.clear()
        if batch:
            conn.executemany(
                """INSERT INTO ref_kg_edge (
                    graph_id, source_pag, target_pag, edge_type, overlap_count, similarity,
                    shared_pmid_count, shared_pmids, go_count, min_pval_conj, weight,
                    best_go_term, go_terms_pipe, go_pvals_pipe, overlap_genes
                ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                batch,
            )
        return n_tot, n_go

    # Load real biological cluster names & summaries from Supplemental Table S3 v3
    s3_meta = {}
    if TABLE_S3_V3.exists():
        with open(TABLE_S3_V3, "r", encoding="utf-8-sig") as sf:
            for sr in csv.DictReader(sf):
                if sr.get("Similarity threshold") == "0.85":
                    key = (sr.get("Method", ""), str(sr.get("Original cluster id", "")))
                    s3_meta[key] = {
                        "code": sr.get("Cluster", ""),
                        "name": sr.get("Cluster name", ""),
                        "summary": sr.get("Summary", ""),
                        "top_go": sr.get("Top enriched GO BP terms", ""),
                    }

    with open(PAIR_DIR_085 / "top5_overlap_kg_summary.csv", "r", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            gid = r["html_file"].replace(".html", "")
            lc, rc = int(r["left_cluster"]), int(r["right_cluster"])
            hp = PAIR_DIR_085 / r["html_file"]
            orig_mb = round(hp.stat().st_size / (1024 * 1024), 1) if hp.exists() else 0.0
            gset, bset = gnn_c.get(lc, set()), beta_c.get(rc, set())
            union = gset | bset
            members = [
                (gid, p, "overlap" if (p in gset and p in bset) else ("gnn_only" if p in gset else "structure_only"))
                for p in union
            ]
            conn.executemany("INSERT OR REPLACE INTO ref_superpag_member VALUES (?,?,?)", members)
            n_tot, n_go = load_edges_csv(gid, PAIR_DIR_085 / r["edge_csv"])
            cinfo = s3_meta.get(("GOLDEN-GNN", str(lc)), {})
            theme = cinfo.get("name") or f"GNN L{lc} vs GNN-β L{rc}"
            code = cinfo.get("code") or f"A{lc}"
            summary = {
                "pair_rank": int(r["pair_rank"]),
                "left_cluster": lc, "right_cluster": rc,
                "cluster_code": code,
                "theme_name": theme,
                "bio_summary": cinfo.get("summary", ""),
                "shared_pags": int(r["shared_genesets"]),
                "jaccard": round(float(r["jaccard"]), 4),
                "overlap_over_smaller": round(float(r["overlap_over_smaller"]), 4),
            }
            conn.execute(
                "INSERT OR REPLACE INTO ref_superpag VALUES (?,?,?,?,?,?,?,?,?)",
                (gid, "pair", "085", f"{code} · {theme} (Pair vs β-L{rc})", len(members), n_tot, n_go, orig_mb, json.dumps(summary)),
            )
            print(f"  [Pair] {gid} ({code}: {theme}): {len(members)} nodes, {n_tot:,} edges")

    # 4. Domain-representative Up/Down KGs: A1 (Breast Cancer), A3 (Neural/Glial -> Brain), A4 (Leukemia -> iNKT), A9 (T/NK Immune -> iNKT)
    for cl in (1, 3, 4, 9):
        gid = f"pubmedbert_gnn_085_L{cl}"
        ep = UPDOWN_DIR / f"{gid}_edges.csv"
        hp = UPDOWN_DIR / f"{gid}.html"
        if not ep.exists():
            continue
        orig_mb = round(hp.stat().st_size / (1024 * 1024), 1) if hp.exists() else 0.0
        gset = gnn_c.get(cl, set())
        members = [(gid, p, dir_map.get(p, ("", "higher_in_A"))[1] or "higher_in_A") for p in gset]
        conn.executemany("INSERT OR REPLACE INTO ref_superpag_member VALUES (?,?,?)", members)
        n_tot, n_go = load_edges_csv(gid, ep)
        cinfo = s3_meta.get(("GOLDEN-GNN", str(cl)), {})
        theme = cinfo.get("name") or f"GOLDEN-GNN Cluster L{cl}"
        code = cinfo.get("code") or f"A{cl}"
        conn.execute(
            "INSERT OR REPLACE INTO ref_superpag VALUES (?,?,?,?,?,?,?,?,?)",
            (gid, "updown", "085", f"{code} · {theme}", len(members), n_tot, n_go, orig_mb, json.dumps({"cluster": cl, "cluster_code": code, "theme_name": theme, "bio_summary": cinfo.get("summary", "")})),
        )
        print(f"  [UpDown] {gid} ({code}: {theme}): {len(members)} nodes, {n_tot:,} edges")


def ingest_brain_workspace(conn: sqlite3.Connection) -> None:
    ws_id = "amin_brain"
    with open(BRAIN_JSON, "r", encoding="utf-8") as f:
        b = json.load(f)
    gn, nd, me = b["GN"], b["ND"], b["ME"]
    groupings_cfg = {}
    for gkey, gval in b["GROUPINGS"].items():
        groupings_cfg[gkey] = {"label": gval.get("label", gkey), "names": gval.get("names", {}), "col": gval.get("col", {})}

    term_rows, gt_rows = [], []
    for idx, t in enumerate(nd):
        grp_by_mode = {}
        for gkey, gval in b["GROUPINGS"].items():
            of = gval["of"]
            grp_by_mode[gkey] = of[idx] if isinstance(of, list) else of.get(str(idx), "")
        gene_names = [gn[gi] for gi in t.get("genes", []) if isinstance(gi, int) and gi < len(gn)]
        deg_raw = t.get("deg")
        deg_set = set(gn[gi] for gi in deg_raw if isinstance(gi, int) and gi < len(gn)) if isinstance(deg_raw, list) else set()
        for gname in gene_names:
            gt_rows.append((ws_id, gname.upper(), gname, idx, 1 if (not deg_set or gname in deg_set) else 0))
        stats = {
            "cls": t.get("cls", []), "rf": t.get("rf"), "rfs": t.get("rfs"),
            "lt": t.get("lt"), "ld": t.get("ld"), "wq": t.get("wq"),
            "anchor": bool(t.get("anchor")), "sig": bool(t.get("sig", True)),
            "groupings": grp_by_mode, "genes": gene_names[:100], "deg_genes": sorted(deg_set)[:60],
        }
        term_rows.append((
            ws_id, idx, t["id"], t["term"], t.get("src", ""), t.get("bc", ""),
            t.get("q"), t.get("nlq"), grp_by_mode.get("main_k5", ""),
            "up" if (t.get("ld") or 0) >= 0 else "dn", len(gene_names), json.dumps(stats),
        ))
    conn.executemany("INSERT OR REPLACE INTO ws_term VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", term_rows)
    conn.executemany("INSERT INTO ws_gene_term VALUES (?,?,?,?,?)", gt_rows)

    m_rows = [(ws_id, "m_type", "full", e["a"], e["b"], e.get("j"), e.get("sh"), None, None, None, 1, 0) for e in me]
    conn.executemany(
        "INSERT INTO ws_edge (workspace_id, edge_kind, net_layer, src_idx, tgt_idx, jaccard, shared_n, q_val, n_links, mu, robust, cross_grp) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        m_rows,
    )
    total_r = 0
    for layer_key, layer_obj in b["NETS"].items():
        cols = layer_obj["cols"]
        n_r = len(cols["a"])
        r_rows = [
            (ws_id, "r_type", layer_key, cols["a"][i], cols["b"][i], None, None, cols["q"][i], cols["n"][i], cols["mu"][i], cols["rob"][i], 0)
            for i in range(n_r)
        ]
        conn.executemany(
            "INSERT INTO ws_edge (workspace_id, edge_kind, net_layer, src_idx, tgt_idx, jaccard, shared_n, q_val, n_links, mu, robust, cross_grp) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            r_rows,
        )
        if layer_key == "full":
            total_r = n_r

    cfg = {
        "units": b["CLS"],
        "groupings": groupings_cfg,
        "net_layers": list(b["NETS"].keys()),
        "drug_info": b.get("DRUG", []),
        "default_grouping": "main_k5",
    }
    conn.execute(
        "INSERT OR REPLACE INTO ws_project VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        (
            ws_id, "AMIN Mouse Brain (10x Flex)", "WT/Hemi × AU403 · 556k cells · 9 cell classes · 330 ORA terms",
            "Mus musculus", "Armin + Yue", json.dumps(["yue_admin", "armin_brain"]),
            len(nd), len(me), total_r, len(gn), 10.0, json.dumps(cfg),
        ),
    )
    print(f"[WS] amin_brain: {len(nd)} terms, {len(me)} m-edges, {total_r:,} r-edges (4 layers)")


def ingest_inkt_workspace(conn: sqlite3.Connection) -> None:
    ws_id = "inkt"
    with open(INKT_JSON, "r", encoding="utf-8") as f:
        k = json.load(f)
    gn, nodes, medges = k["GN"], k["nodes"], k["medges"]
    groupings_cfg = {}
    for gkey, gval in k.get("GROUPINGS", {}).items():
        groupings_cfg[gkey] = {"label": gval.get("label", gkey), "names": gval.get("names", k.get("groups", {})), "col": gval.get("col", k.get("gcol", {}))}

    term_rows, gt_rows = [], []
    for idx, t in enumerate(nodes):
        gene_names = [gn[gi] if isinstance(gi, int) and gi < len(gn) else str(gi) for gi in t.get("genes", [])]
        for gname in gene_names:
            gt_rows.append((ws_id, gname.upper(), gname, idx, 1))
        q_cands = [x for x in (t.get("qT"), t.get("qC")) if x is not None]
        q_val = min(q_cands) if q_cands else 1.0
        grp_by_mode = {"qc": t.get("grp", ""), "hyb": t.get("grp0", t.get("grp", ""))}
        stats = {
            "cls": [t.get("cls", "")], "qT": t.get("qT"), "qC": t.get("qC"),
            "anchor": bool(t.get("anchor")), "tgt": bool(t.get("tgt")),
            "comps": t.get("comps", []), "groupings": grp_by_mode, "genes": gene_names[:100],
        }
        term_rows.append((
            ws_id, idx, t["id"], t["term"], t.get("src", ""), t.get("cls", ""),
            q_val, None, t.get("grp", ""), t.get("cls", ""), len(gene_names), json.dumps(stats),
        ))
    conn.executemany("INSERT OR REPLACE INTO ws_term VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", term_rows)
    conn.executemany("INSERT INTO ws_gene_term VALUES (?,?,?,?,?)", gt_rows)

    m_rows = [(ws_id, "m_type", "full", e["a"], e["b"], e.get("j"), e.get("sh"), None, None, None, 1, 0) for e in medges]
    conn.executemany(
        "INSERT INTO ws_edge (workspace_id, edge_kind, net_layer, src_idx, tgt_idx, jaccard, shared_n, q_val, n_links, mu, robust, cross_grp) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        m_rows,
    )
    total_r = 0
    for layer_key, layer_obj in k["nets"].items():
        edges = layer_obj["edges"]
        r_rows = [
            (ws_id, "r_type", layer_key, e["a"], e["b"], None, None, e.get("q"), e.get("n"), e.get("mu"), 1 if e.get("rob") == "survives" else 0, 1 if e.get("cross") else 0)
            for e in edges
        ]
        conn.executemany(
            "INSERT INTO ws_edge (workspace_id, edge_kind, net_layer, src_idx, tgt_idx, jaccard, shared_n, q_val, n_links, mu, robust, cross_grp) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            r_rows,
        )
        if layer_key == "full":
            total_r = len(edges)

    cfg = {
        "units": ["T2_up", "Ctrl_up", "Both"],
        "groupings": groupings_cfg or {"qc": {"label": "QC Super-PAGs", "names": k.get("groups", {}), "col": k.get("gcol", {})}},
        "net_layers": list(k["nets"].keys()),
        "tissue_units": k.get("UNITS", []),
        "default_grouping": "qc",
    }
    conn.execute(
        "INSERT OR REPLACE INTO ws_project VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        (
            ws_id, "iNKT Single-Cell (v7)", "BM / Spleen / Thymus · T2 Tumor vs Ctrl · MAPK / AP-1 / iNKT17",
            "Mus musculus", "Rob Welner + Yue", json.dumps(["yue_admin", "rob_inkt"]),
            len(nodes), len(medges), total_r, len(gn), 2.5, json.dumps(cfg),
        ),
    )
    print(f"[WS] inkt (v7): {len(nodes)} terms, {len(medges)} m-edges, {total_r:,} r-edges (4 layers)")


def main():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    if DB_PATH.exists():
        DB_PATH.unlink()
    t0 = time.time()
    conn = sqlite3.connect(str(DB_PATH))
    conn.execute("PRAGMA synchronous = OFF;")
    conn.executescript(SCHEMA_SQL.read_text(encoding="utf-8"))
    ingest_reference(conn)
    ingest_brain_workspace(conn)
    ingest_inkt_workspace(conn)
    # 4th Peer Domain: Rat / Drug-Tox (Yue's domain, ready for ingest)
    conn.execute(
        "INSERT OR REPLACE INTO ws_project VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        (
            "rat_drugtox", "Rat / Drug-Tox (Yue)", "Liver & Kidney Drug Toxicity Domain · Ready for scRNA-seq / GNN ingest",
            "Rattus norvegicus", "Yue Lab", json.dumps(["yue_admin"]),
            0, 0, 0, 0, 0.0,
            json.dumps({"status": "ready_for_ingest", "units": [], "groupings": {}, "net_layers": ["full"], "default_grouping": ""}),
        ),
    )
    print("[WS] rat_drugtox: registered as peer Domain (Yue)")
    conn.commit()
    conn.close()
    mb = DB_PATH.stat().st_size / (1024 * 1024)
    print(f"\n[DONE] Built clean {DB_PATH} ({mb:.1f} MB) in {time.time() - t0:.2f}s")


if __name__ == "__main__":
    main()
