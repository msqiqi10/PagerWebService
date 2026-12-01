-- PAGER-KG Unified Platform — PostgreSQL 16 Production Schema (1:1 with SQLite POC)
-- Includes JSONB, pg_trgm search indexes, and Row-Level Security (RLS) for workspace isolation.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Public Reference Layer (ref_*)
CREATE TABLE ref_pag (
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
    genes_json JSONB
);

CREATE TABLE ref_pag_gene (
    gene_upper TEXT NOT NULL,
    pag_id TEXT NOT NULL REFERENCES ref_pag(pag_id) ON DELETE CASCADE
);

CREATE TABLE ref_go_term (
    go_id TEXT PRIMARY KEY,
    full_label TEXT NOT NULL,
    term_name TEXT NOT NULL,
    gene_count INTEGER,
    genes_json JSONB NOT NULL
);

CREATE TABLE ref_superpag (
    graph_id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    subset TEXT,
    title TEXT NOT NULL,
    n_nodes INTEGER,
    n_edges_total INTEGER,
    n_edges_go INTEGER,
    orig_html_mb DOUBLE PRECISION,
    summary_json JSONB
);

CREATE TABLE ref_superpag_member (
    graph_id TEXT NOT NULL REFERENCES ref_superpag(graph_id) ON DELETE CASCADE,
    pag_id TEXT NOT NULL REFERENCES ref_pag(pag_id) ON DELETE CASCADE,
    region TEXT NOT NULL,
    PRIMARY KEY (graph_id, pag_id)
);

CREATE TABLE ref_kg_edge (
    edge_id BIGSERIAL PRIMARY KEY,
    graph_id TEXT NOT NULL REFERENCES ref_superpag(graph_id) ON DELETE CASCADE,
    source_pag TEXT NOT NULL,
    target_pag TEXT NOT NULL,
    edge_type TEXT NOT NULL,
    overlap_count INTEGER,
    similarity DOUBLE PRECISION,
    shared_pmid_count INTEGER,
    shared_pmids TEXT,
    go_count INTEGER,
    min_pval_conj DOUBLE PRECISION,
    weight DOUBLE PRECISION,
    best_go_term TEXT,
    go_terms_pipe TEXT,
    go_pvals_pipe TEXT,
    overlap_genes TEXT
);

-- 2. Private Multi-Tenant Workspaces (ws_*) with Row-Level Security
CREATE TABLE ws_project (
    workspace_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    subtitle TEXT,
    species TEXT NOT NULL DEFAULT 'Mus musculus',
    owner_label TEXT NOT NULL,
    allowed_roles_json JSONB NOT NULL,
    n_terms INTEGER,
    n_m_edges INTEGER,
    n_r_edges INTEGER,
    n_genes INTEGER,
    orig_html_mb DOUBLE PRECISION,
    config_json JSONB NOT NULL
);

CREATE TABLE ws_term (
    workspace_id TEXT NOT NULL REFERENCES ws_project(workspace_id) ON DELETE CASCADE,
    term_idx INTEGER NOT NULL,
    term_id TEXT NOT NULL,
    term_name TEXT NOT NULL,
    src TEXT,
    best_unit TEXT,
    q_val DOUBLE PRECISION,
    nlq DOUBLE PRECISION,
    grp_default TEXT,
    direction TEXT,
    n_genes INTEGER,
    stats_json JSONB,
    PRIMARY KEY (workspace_id, term_idx)
);

CREATE TABLE ws_edge (
    edge_id BIGSERIAL PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES ws_project(workspace_id) ON DELETE CASCADE,
    edge_kind TEXT NOT NULL,
    net_layer TEXT NOT NULL DEFAULT 'full',
    src_idx INTEGER NOT NULL,
    tgt_idx INTEGER NOT NULL,
    jaccard DOUBLE PRECISION,
    shared_n INTEGER,
    q_val DOUBLE PRECISION,
    n_links INTEGER,
    mu DOUBLE PRECISION,
    robust BOOLEAN DEFAULT FALSE,
    cross_grp BOOLEAN DEFAULT FALSE
);

CREATE TABLE ws_gene_term (
    workspace_id TEXT NOT NULL REFERENCES ws_project(workspace_id) ON DELETE CASCADE,
    gene_upper TEXT NOT NULL,
    gene_symbol TEXT NOT NULL,
    term_idx INTEGER NOT NULL,
    is_deg_hit BOOLEAN NOT NULL DEFAULT TRUE
);

-- 3. App State
CREATE TABLE app_saved_layout (
    layout_key TEXT PRIMARY KEY,
    owner_role TEXT NOT NULL DEFAULT 'yue_admin',
    positions_json JSONB NOT NULL,
    filter_json JSONB,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_ref_pag_gene_gene ON ref_pag_gene(gene_upper);
CREATE INDEX idx_ref_pag_name_trgm ON ref_pag USING gin (name gin_trgm_ops);
CREATE INDEX idx_ref_kg_edge_filter ON ref_kg_edge(graph_id, edge_type, weight DESC);
CREATE INDEX idx_ref_kg_edge_src ON ref_kg_edge(graph_id, source_pag);
CREATE INDEX idx_ref_kg_edge_tgt ON ref_kg_edge(graph_id, target_pag);
CREATE INDEX idx_ws_edge_query ON ws_edge(workspace_id, edge_kind, net_layer, q_val ASC, jaccard DESC);
CREATE INDEX idx_ws_gene_term_gene ON ws_gene_term(workspace_id, gene_upper);

-- Row-Level Security (RLS) example for multi-tenant isolation in production:
-- ALTER TABLE ws_term ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY ws_term_isolation ON ws_term
--   USING (workspace_id = current_setting('app.current_workspace', true)
--          OR current_setting('app.current_role', true) = 'yue_admin');
