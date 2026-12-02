"""Automated CI test suite for PAGER-KG Web Service.

Uses a lightweight temporary SQLite fixture built directly from db/schema_sqlite.sql
so tests run in <1s in CI without requiring local multi-GB data files.
"""
import json
import sqlite3
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_SQL = ROOT / "db" / "schema_sqlite.sql"


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_file = tmp_path / "test_pager_kg.db"
    conn = sqlite3.connect(str(db_file))
    conn.executescript(SCHEMA_SQL.read_text(encoding="utf-8"))

    # Seed Public Reference (ref_*)
    conn.execute(
        "INSERT INTO ref_go_term VALUES (?,?,?,?,?)",
        ("GO:0030198", "Extracellular Matrix Organization (GO:0030198)", "Extracellular Matrix Organization", 3, json.dumps(["CDK9", "JUN", "COL1A1"])),
    )
    conn.execute(
        "INSERT INTO ref_pag VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
        ("GEX040637", "rummageo", "GSE131375-3-vs-4-human dn", "GSE131375", "Homo sapiens", "dn", "higher_in_A", 3, "123456", "TNBC CDK9 study", "TNBC study", "", json.dumps(["CDK9", "JUN", "FOS"])),
    )
    conn.execute(
        "INSERT INTO ref_pag VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
        ("GEX047028", "rummageo", "GSE121179-1-vs-3-human up", "GSE121179", "Homo sapiens", "up", "lower_in_A", 3, "654321", "IKVAV hydrogel", "Hydrogel study", "", json.dumps(["CDK9", "COL1A1", "TP53"])),
    )
    for g, pid in [("CDK9", "GEX040637"), ("JUN", "GEX040637"), ("FOS", "GEX040637"), ("CDK9", "GEX047028"), ("COL1A1", "GEX047028"), ("TP53", "GEX047028")]:
        conn.execute("INSERT INTO ref_pag_gene VALUES (?,?)", (g, pid))

    conn.execute(
        "INSERT INTO ref_superpag VALUES (?,?,?,?,?,?,?,?,?)",
        ("085_GNN_L1_BETA_L4", "pair", "085", "A1 · Breast Cancer", 2, 2, 1, 186.3, json.dumps({"pair_rank": 1})),
    )
    conn.execute("INSERT INTO ref_superpag_member VALUES (?,?,?)", ("085_GNN_L1_BETA_L4", "GEX040637", "overlap"))
    conn.execute("INSERT INTO ref_superpag_member VALUES (?,?,?)", ("085_GNN_L1_BETA_L4", "GEX047028", "gnn_only"))
    conn.execute(
        """INSERT INTO ref_kg_edge (
            graph_id, source_pag, target_pag, edge_type, overlap_count, similarity,
            go_count, min_pval_conj, weight, best_go_term, go_terms_pipe, go_pvals_pipe
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
        ("085_GNN_L1_BETA_L4", "GEX040637", "GEX047028", "shared_go_bp", None, None, 1, 1e-6, 6.0,
         "Extracellular Matrix Organization (GO:0030198)",
         "Extracellular Matrix Organization (GO:0030198)", "1e-6"),
    )

    # Seed Two Strictly Isolated Private Workspaces (amin_brain & inkt)
    ws_cfg = json.dumps({"units": ["Micro", "Astro"], "groupings": {"main_k5": {"label": "Main", "names": {"S01": "Inflammation"}, "col": {}}}, "net_layers": ["full"], "default_grouping": "main_k5"})
    conn.execute(
        "INSERT INTO ws_project VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        ("amin_brain", "AMIN Brain", "AD Mouse", "Mus musculus", "Armin + Yue", json.dumps(["yue_admin", "armin_brain"]), 1, 0, 0, 2, 10.0, ws_cfg),
    )
    conn.execute(
        "INSERT INTO ws_project VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        ("inkt", "iNKT v7", "CML Mouse", "Mus musculus", "Rob + Yue", json.dumps(["yue_admin", "rob_inkt"]), 1, 0, 0, 2, 2.5, ws_cfg),
    )
    conn.execute(
        "INSERT INTO ws_term VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        ("amin_brain", 0, "GO:0006954", "inflammatory response", "GO BP", "Micro", 1e-5, 5.0, "S01", "up", 2, json.dumps({"cls": ["Micro"], "groupings": {"main_k5": "S01"}, "genes": ["Apoe", "Jun"]})),
    )
    conn.execute("INSERT INTO ws_gene_term VALUES (?,?,?,?,?)", ("amin_brain", "APOE", "Apoe", 0, 1))
    conn.execute("INSERT INTO ws_gene_term VALUES (?,?,?,?,?)", ("amin_brain", "JUN", "Jun", 0, 1))

    conn.execute(
        "INSERT INTO ws_term VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        ("inkt", 0, "GO:0035976", "transcription factor AP-1 complex", "GO CC", "T2_up", 1e-4, 4.0, "G01", "T2_up", 2, json.dumps({"cls": ["T2_up"], "groupings": {"main_k5": "G01"}, "genes": ["Fos", "Jun"]})),
    )
    conn.execute("INSERT INTO ws_gene_term VALUES (?,?,?,?,?)", ("inkt", "FOS", "Fos", 0, 1))
    conn.execute("INSERT INTO ws_gene_term VALUES (?,?,?,?,?)", ("inkt", "JUN", "Jun", 0, 1))
    conn.commit()
    conn.close()

    monkeypatch.setenv("PAGER_DB_PATH", str(db_file))
    from backend.db import reset_db_connection
    from backend.main import app

    reset_db_connection()
    with TestClient(app) as tc:
        yield tc
    reset_db_connection()


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["db_ready"] is True


def test_reference_subgraph_and_leading_genes_heatmap(client):
    sub = client.get("/api/ref/graphs/085_GNN_L1_BETA_L4/subgraph?mode=top_k&topk=100")
    assert sub.status_code == 200
    data = sub.json()
    assert len(data["nodes"]) == 2
    assert len(data["edges"]) == 1

    edge_id = data["edges"][0]["edge_id"]
    ev = client.get(f"/api/ref/edges/{edge_id}/genes")
    assert ev.status_code == 200
    ev_data = ev.json()
    assert ev_data["n_shared_ab"] == 1
    assert ev_data["shared_genes_ab"] == ["CDK9"]
    assert ev_data["go_breakdown"][0]["leading_both"] == ["CDK9"]
    assert ev_data["heatmap"]["terms"] == ["Extracellular Matrix Organization (GO:0030198)"]

    gml = client.get("/api/ref/graphs/085_GNN_L1_BETA_L4/export.graphml")
    assert gml.status_code == 200
    assert "<graphml" in gml.text


def test_strict_multi_tenant_workspace_isolation(client):
    # Admin sees both private workspaces
    assert client.get("/api/workspaces/amin_brain/graph", headers={"X-Role": "yue_admin"}).status_code == 200
    assert client.get("/api/workspaces/inkt/graph", headers={"X-Role": "yue_admin"}).status_code == 200

    # Rob sees iNKT ONLY — 403 on Armin's brain
    assert client.get("/api/workspaces/inkt/graph", headers={"X-Role": "rob_inkt"}).status_code == 200
    assert client.get("/api/workspaces/amin_brain/graph", headers={"X-Role": "rob_inkt"}).status_code == 403

    # Armin sees Brain ONLY — 403 on Rob's iNKT
    assert client.get("/api/workspaces/amin_brain/graph", headers={"X-Role": "armin_brain"}).status_code == 200
    assert client.get("/api/workspaces/inkt/graph", headers={"X-Role": "armin_brain"}).status_code == 403

    # Public guest gets 403 on ALL private workspaces
    assert client.get("/api/workspaces/amin_brain/graph", headers={"X-Role": "public_guest"}).status_code == 403
    assert client.get("/api/workspaces/inkt/graph", headers={"X-Role": "public_guest"}).status_code == 403


def test_role_scoped_search_and_one_way_reference_lookup(client):
    # Rob searching JUN must NOT see amin_brain hits
    r_rob = client.get("/api/cross/search?q=JUN", headers={"X-Role": "rob_inkt"}).json()
    assert "inkt" in r_rob["workspace_hits"]
    assert "amin_brain" not in r_rob["workspace_hits"]

    # Armin searching JUN must NOT see inkt hits
    r_armin = client.get("/api/cross/search?q=JUN", headers={"X-Role": "armin_brain"}).json()
    assert "amin_brain" in r_armin["workspace_hits"]
    assert "inkt" not in r_armin["workspace_hits"]

    # One-way lookup into public reference returns matching RummaGEO PAGs
    enr = client.post("/api/cross/to-reference", json={"genes": ["CDK9", "JUN"], "source_label": "test"})
    assert enr.status_code == 200
    pags = enr.json()["pags"]
    assert pags[0]["pag_id"] == "GEX040637"
    assert pags[0]["overlap"] == 2


def test_layout_persistence(client):
    put = client.put("/api/layouts/ref:085_GNN_L1_BETA_L4", json={"positions": {"GEX040637": {"x": 10.5, "y": -22.0}}})
    assert put.status_code == 200
    assert put.json()["saved"] is True

    get = client.get("/api/layouts/ref:085_GNN_L1_BETA_L4")
    assert get.status_code == 200
    assert get.json()["found"] is True
    assert get.json()["positions"]["GEX040637"]["x"] == 10.5


def test_list_pags_catalog(client):
    res = client.get("/api/ref/pags?limit=10&offset=0")
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 2
    assert len(body["items"]) == 2
    assert "pager_url" in body["items"][0]

    # Filter by gene symbol
    by_gene = client.get("/api/ref/pags?q=TP53").json()
    assert by_gene["total"] == 1
    assert by_gene["items"][0]["pag_id"] == "GEX047028"

    # Filter by direction
    by_dir = client.get("/api/ref/pags?direction=higher_in_A").json()
    assert by_dir["total"] == 1
    assert by_dir["items"][0]["pag_id"] == "GEX040637"

