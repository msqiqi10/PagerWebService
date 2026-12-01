-- PAGER-KG Unified Platform — SQLite (WAL) Schema
-- 1:1 portable to PostgreSQL 16 (see db/schema_postgres.sql for JSONB + RLS policies).

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- ============================================================================
-- 1. PUBLIC REFERENCE LAYER (ref_*) — PAGER3 + GOLDEN-GNN + GO-BP + Orthologs
-- ============================================================================
CREATE TABLE IF NOT EXISTS ref_pag (
    pag_id TEXT PRIMARY KEY,
    source TEXT NOT NULL DEFAULT 'rummageo',
    name TEXT,
    gse_ids TEXT,
    species TEXT DEFAULT 'Homo sapiens',
    pager_direction TEXT,
    corrected_direction TEXT,
    gs_size INTEGER,
    pubmed_id TEXT,
    description TEXT,
    geo_title TEXT,
    mesh_descriptors TEXT,
    genes_json TEXT
);

CREATE TABLE IF NOT EXISTS ref_pag_gene (
    gene_upper TEXT NOT NULL,
    pag_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ref_go_term (
    go_id TEXT PRIMARY KEY,
    full_label TEXT NOT NULL,
    term_name TEXT NOT NULL,
    gene_count INTEGER,
    genes_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ref_superpag (
    graph_id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,           -- 'pair' | 'updown'
    subset TEXT,                  -- '085' | '090'
    title TEXT NOT NULL,
    n_nodes INTEGER,
    n_edges_total INTEGER,
    n_edges_go INTEGER,
    orig_html_mb REAL,
    summary_json TEXT             -- flexible metadata (pair_rank, jaccard, overlap, etc.)
);

CREATE TABLE IF NOT EXISTS ref_superpag_member (
    graph_id TEXT NOT NULL,
    pag_id TEXT NOT NULL,
    region TEXT NOT NULL,         -- 'gnn_only' | 'overlap' | 'structure_only' | 'higher_in_A' | 'lower_in_A'
    PRIMARY KEY (graph_id, pag_id)
);

CREATE TABLE IF NOT EXISTS ref_kg_edge (
    edge_id INTEGER PRIMARY KEY AUTOINCREMENT,
    graph_id TEXT NOT NULL,
    source_pag TEXT NOT NULL,
    target_pag TEXT NOT NULL,
    edge_type TEXT NOT NULL,      -- 'gene_overlap' | 'pubmed_costudy' | 'shared_go_bp'
    overlap_count INTEGER,
    similarity REAL,
    shared_pmid_count INTEGER,
    shared_pmids TEXT,
    go_count INTEGER,
    min_pval_conj REAL,
    weight REAL,                  -- unified sort score (conj -log10 adj-p for GO, similarity for gene_overlap)
    best_go_term TEXT,
    go_terms_pipe TEXT,
    go_pvals_pipe TEXT,
    overlap_genes TEXT
);

-- ============================================================================
-- 2. PRIVATE WORKSPACES (ws_*) — Strictly isolated by workspace_id
-- ============================================================================
CREATE TABLE IF NOT EXISTS ws_project (
    workspace_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    subtitle TEXT,
    species TEXT NOT NULL DEFAULT 'Mus musculus',
    owner_label TEXT NOT NULL,
    allowed_roles_json TEXT NOT NULL,  -- e.g. ["yue_admin","rob_inkt"]
    n_terms INTEGER,
    n_m_edges INTEGER,
    n_r_edges INTEGER,
    n_genes INTEGER,
    orig_html_mb REAL,
    config_json TEXT NOT NULL          -- cell_classes/units, groupings, anchors, drug info
);

CREATE TABLE IF NOT EXISTS ws_term (
    workspace_id TEXT NOT NULL,
    term_idx INTEGER NOT NULL,
    term_id TEXT NOT NULL,
    term_name TEXT NOT NULL,
    src TEXT,                          -- 'GO BP' | 'KEGG' | ...
    best_unit TEXT,                    -- best cell class or condition
    q_val REAL,
    nlq REAL,
    grp_default TEXT,
    direction TEXT,
    n_genes INTEGER,
    stats_json TEXT,                   -- per-grouping membership, rescue metrics, hit genes
    PRIMARY KEY (workspace_id, term_idx)
);

CREATE TABLE IF NOT EXISTS ws_edge (
    edge_id INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id TEXT NOT NULL,
    edge_kind TEXT NOT NULL,           -- 'm_type' | 'r_type'
    net_layer TEXT NOT NULL DEFAULT 'full',  -- 'full' | 'abc' | 'ab' | 'cur'
    src_idx INTEGER NOT NULL,
    tgt_idx INTEGER NOT NULL,
    jaccard REAL,
    shared_n INTEGER,
    q_val REAL,
    n_links INTEGER,
    mu REAL,
    robust INTEGER DEFAULT 0,
    cross_grp INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ws_gene_term (
    workspace_id TEXT NOT NULL,
    gene_upper TEXT NOT NULL,
    gene_symbol TEXT NOT NULL,
    term_idx INTEGER NOT NULL,
    is_deg_hit INTEGER NOT NULL DEFAULT 1
);

-- ============================================================================
-- 3. APP STATE & ACCESS CONTROL (app_*)
-- ============================================================================
CREATE TABLE IF NOT EXISTS app_saved_layout (
    layout_key TEXT PRIMARY KEY,       -- e.g. 'ref:085_GNN_L1_BETA_L4' or 'ws:amin_brain'
    owner_role TEXT NOT NULL DEFAULT 'yue_admin',
    positions_json TEXT NOT NULL,
    filter_json TEXT,
    updated_at TEXT NOT NULL
);

-- ============================================================================
-- INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_ref_pag_gene_gene ON ref_pag_gene(gene_upper);
CREATE INDEX IF NOT EXISTS idx_ref_pag_gene_pag ON ref_pag_gene(pag_id);
CREATE INDEX IF NOT EXISTS idx_ref_pag_gse ON ref_pag(gse_ids);
CREATE INDEX IF NOT EXISTS idx_ref_kg_edge_filter ON ref_kg_edge(graph_id, edge_type, weight DESC);
CREATE INDEX IF NOT EXISTS idx_ref_kg_edge_src ON ref_kg_edge(graph_id, source_pag);
CREATE INDEX IF NOT EXISTS idx_ref_kg_edge_tgt ON ref_kg_edge(graph_id, target_pag);
CREATE INDEX IF NOT EXISTS idx_ws_edge_query ON ws_edge(workspace_id, edge_kind, net_layer, q_val ASC, jaccard DESC);
CREATE INDEX IF NOT EXISTS idx_ws_gene_term_gene ON ws_gene_term(workspace_id, gene_upper);
CREATE INDEX IF NOT EXISTS idx_ws_gene_term_idx ON ws_gene_term(workspace_id, term_idx);
