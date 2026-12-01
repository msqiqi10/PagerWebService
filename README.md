# PAGER-KG Web Service (`PagerWebService`)

[![CI](https://github.com/msqiqi10/PagerWebService/actions/workflows/ci.yml/badge.svg)](https://github.com/msqiqi10/PagerWebService/actions/workflows/ci.yml)
[![CD](https://github.com/msqiqi10/PagerWebService/actions/workflows/cd.yml/badge.svg)](https://github.com/msqiqi10/PagerWebService/actions/workflows/cd.yml)

A modular, multi-tenant **Dynamic Knowledge Graph (KG) & Super-PAG Web Platform** built for the **AI.pharm Lab (Auburn University)** to unify:
- **PAGER3** (`https://discovery.informatics.uab.edu/PAGER/`) — shared pathway/annotated-list/gene-signature (PAG) knowledge backbone
- **GOLDEN-GNN (RummaGEO Domain)** — human RummaGEO PAGs (4,298 PAGs, 4.84M PAG–gene links, Leiden super-PAGs & GNN vs GNN-β overlap KGs)
- **Single-Cell Super-PAG Domains** — isolated collaborator workspaces (**AMIN Mouse Brain 10x Flex v7**, **iNKT Single-Cell v7**, and **Rat / Drug-Tox**)

> **Why this service exists:** Embedding full biological KGs into standalone static HTML files produced **8.5 GB** of pages (up to **486 MB** for a single cluster-pair HTML) and made gene-level evidence (`PAG_A ∩ PAG_B ∩ GO_BP`) impossible to include. `PagerWebService` replaces static dumps with **on-demand SQLite/PostgreSQL subgraph queries**, **live Leading-Gene & Gene × GO-BP Heatmap rendering**, and **role-isolated multi-tenant workspaces**.

---

## Screenshots & Walkthrough

### 1. Admin View — RummaGEO Domain (`GOLDEN-GNN`) & Unified Visual Key
Under the **`Yue / Admin`** role, all four parallel lab domains (`RummaGEO (GOLDEN-GNN)`, `AMIN Mouse Brain`, `iNKT Single-Cell (v7)`, and `Rat / Drug-Tox`) appear side-by-side above a unified **`Visual Key`** bar (`m-type`, `Shared GO-BP`, directed `r-type`, and `PubMed Co-Study` edge grammar). The left sidebar lets users switch biological super-PAG themes (`A3 · Neural/Glial`, `A9 · T/NK Immune`, `A4 · Leukemia`, `A1 · Breast Cancer`) and adjust `top_k` / `k_node` / `k_term` filters dynamically against SQLite/PostgreSQL instead of loading 486 MB static HTMLs.

![RummaGEO GOLDEN-GNN Dynamic KG Overview](docs/screenshots/01_rummageo_kg_overview.png)

### 2. Multi-Tenant Isolation — Armin (`AMIN Mouse Brain 10x Flex v7`)
Switching the role selector to **`Armin (AMIN Brain only)`** automatically isolates the navigation bar to **`AMIN Mouse Brain (10x Flex)`** (hiding `RummaGEO`, `iNKT`, and `Rat / Drug-Tox`, with `403 Forbidden` enforced at the FastAPI API level). The canvas preserves **100% AMIN Brain v7 Explorer presentation parity**—collapsible super-PAG boxes (`S01`–`S05`), deterministic coordinates, `17 AD anchors`, 4 OmniPath `r-type` layers, cell-class filters, drug rescue metrics, and one-way reference lookup into PAGER3 / RummaGEO.

![AMIN Mouse Brain v7 Role-Isolated Workspace](docs/screenshots/02_amin_brain_v7_isolated.png)

### 3. Multi-Tenant Isolation — Rob Welner (`iNKT Single-Cell v7`)
Switching the role selector to **`Rob Welner (iNKT only)`** isolates the workspace strictly to **`iNKT Single-Cell (v7)`** (`403 Forbidden` on `amin_brain`). Preserves **100% iNKT v7 Explorer parity**—`G01`–`G03` super-PAG groups, MAPK / AP-1 / iNKT17 functional network, `Key genes` & `Target terms` quick highlights, 20 tissue×cluster units, and Pair status controls.

![iNKT Single-Cell v7 Role-Isolated Workspace](docs/screenshots/03_inkt_v7_isolated.png)

---

## Measured Performance (Dynamic API vs. Static HTML)

| View / Operation | Legacy Static HTML | Dynamic API Payload | DB Latency | Reduction |
|---|---:|---:|---:|---:|
| `085_GNN_L3_BETA_L2` (A3 Neural/Glial, 78k edges) | 486.2 MB | **~312 KB** (~126 KB gzip) | **~38 ms** | **1,500×–3,900×** |
| `085_GNN_L1_BETA_L4` (A1 Breast Cancer, 45k edges) | 186.3 MB | **~397 KB** (~116 KB gzip) | **5.8 ms** | **480×–1,600×** |
| Edge Leading Genes (`PAG_A ∩ PAG_B ∩ GO_BP`) + 25×40 Heatmap | *Too large to embed* | **15.4 KB** | **2.4 ms** | On-demand |
| `Expand Neighbours` (lazy 1-hop expansion) | Full graph in RAM | **8.0 KB** | **~15 ms** | On-demand |
| Single-Cell Workspaces (AMIN Brain v7 / iNKT v7) | 10.0 MB / 2.5 MB | Gzipped + Role-Gated API | **< 50 ms** | Full v7 parity |

---

## System Architecture

All biological domains sit as **parallel peer domains** on top of the shared **PAGER3** knowledge backbone, with **strict isolation between private collaborator workspaces** and **one-way lookup** into public human reference domains:

```mermaid
flowchart TB
    UI["Unified React + TypeScript + Vite Frontend<br/>Scientific Light Theme · Unified Visual Key · Role Switcher"]
    API["Modular FastAPI Backend (REST + GZip + OpenAPI /docs)<br/>Role-Based Access Control (X-Role / Cognito / SSO Ready)"]

    subgraph REF["Schema 1: ref_* — Public Reference Domain (RummaGEO + PAGER3 + GO-BP)"]
        PAG["ref_pag (4,298 PAGs) & ref_pag_gene (4.84M rows)"]
        KG["ref_superpag & ref_kg_edge (Pair & Up/Down KGs)"]
        GO["ref_go_term (5,407 GO-BP GMT sets)"]
    end

    subgraph WS["Schema 2: ws_* — Strictly Isolated Private Workspaces (403 across tenants)"]
        BRAIN["AMIN Mouse Brain (10x Flex · v7)<br/>Role: Armin + Yue"]
        INKT["iNKT Single-Cell (CML · v7)<br/>Role: Rob + Yue"]
        RAT["Rat / Drug-Tox<br/>Role: Yue (Ready for Ingest)"]
    end

    subgraph APP["Schema 3: app_* — Interactive State"]
        LAY["app_saved_layout (Server-Side Layout Persistence)"]
    end

    UI --> API
    API --> REF
    API --> WS
    API --> APP
    WS -. "One-Way Reference Lookup<br/>(Private Workspace → RummaGEO + PAGER3)" .-> REF
```

### Multi-Tenant Isolation Model
| Role (`X-Role` header) | Visible Domains | Cross-Workspace Enforcement |
|---|---|---|
| `yue_admin` | RummaGEO, AMIN Brain, iNKT, Rat / Drug-Tox | Full lab access |
| `armin_brain` | **AMIN Mouse Brain only** | `403 Forbidden` on `inkt` & `rat_drugtox` |
| `rob_inkt` | **iNKT only** | `403 Forbidden` on `amin_brain` & `rat_drugtox` |
| `public_guest` | **RummaGEO (GOLDEN-GNN) only** | `403 Forbidden` on all private workspaces |

---

## Database Design (SQLite POC → PostgreSQL 16 Production)

We provide **1:1 compatible SQL schemas** for both local POC (**SQLite WAL**, `db/schema_sqlite.sql`) and production (**PostgreSQL 16** with `JSONB`, `pg_trgm`, and **Row-Level Security**, `db/schema_postgres.sql`).

- **Why relational SQL (+ JSONB) over MongoDB / Neo4j?**
  - Core workloads are multi-way set intersections (`PAG_A ∩ PAG_B ∩ GO_BP` across 4.84M rows) and indexed Top-K edge queries (`WHERE graph_id = ? AND edge_type = ? ORDER BY weight DESC LIMIT 100`).
  - Single KG edge tables exceed 300 MB (breaking MongoDB's 16 MB BSON document limit), while PostgreSQL `JSONB` natively handles flexible project-specific metadata and saved layouts without sacrificing relational joins or RLS.
- **Core Tables**:
  - **Public Reference (`ref_*`)**: `ref_pag`, `ref_pag_gene`, `ref_go_term`, `ref_superpag`, `ref_superpag_member`, `ref_kg_edge`
  - **Private Workspaces (`ws_*`)**: `ws_project`, `ws_term`, `ws_edge` (`m_type` + 4 `r_type` OmniPath layers `full/abc/ab/cur`), `ws_gene_term`
  - **App State (`app_*`)**: `app_saved_layout`

---

## Key Features

### 1. RummaGEO Domain (GOLDEN-GNN)
- **Biological Super-PAG Theme Selector**: Browse Pair & Up/Down KGs by biological theme (e.g., `A1 · Breast Cancer`, `A3 · Human iPSC-Derived Neural & Glial Models`, `A4 · Leukemia & Lymphoma`, `A9 · T Cell & NK Cell Immune Stimulation`).
- **On-Demand Filtering**: Server-side greedy conjunctive GO-BP filtering (`top_k`, `k_node`, `k_term`), `-log10(conj adj-p)` threshold mode, edge channel toggles (`m-type`, `PubMed`, `GO-BP`), and region/direction filters.
- **On-Demand Gene Layer & Heatmap**: Click any GO-BP edge to compute `PAG_A ∩ PAG_B ∩ GO_BP` leading genes in ~3 ms, render an interactive SVG **Gene × GO-BP Heatmap**, and export Leading Genes CSV.
- **Interactive Tools**: Lazy `+ Expand Neighbours`, `Freeze Layout Physics`, server-side `Save Layout`, `GraphML` export (Cytoscape/Gephi), and direct **PAGER3** deep links (`geneset/view/{PAG_ID}`).

### 2. Private Single-Cell Workspaces (100% v7 Parity)
- **AMIN Mouse Brain v7** & **iNKT v7** served behind role-gated FastAPI endpoints (`/api/workspaces/{ws_id}/v7-app` & `/v7-data`) with full v7 presentation parity (collapsible super-PAG boxes, deterministic layouts, 4 r-type OmniPath layers, `17 AD anchors` / `Key genes`, Pair status, gene expression tables, and rescue metrics).
- **One-Way Public Reference Lookup**: From any term inside a private workspace, query matching human PAGs in **RummaGEO + PAGER3** via `POST /api/cross/to-reference` without exposing private data.

### 3. Unified Visual Grammar
- Single **Scientific Light Theme** across all views (`#ffffff` panels, `#f8fafb` canvas, `#137d8a` teal accent, `#6d28d9` PAGER3 purple).
- Consistent **`Visual Key`** bar defining edge types (`m-type` `#5b7ea6`, `Shared GO-BP` `#137d8a`, `r-type directed` `#c92a2a`, `PubMed dashed` `#d97706`) and node/icon encodings.

---

## API Overview

Interactive OpenAPI documentation is available at `http://127.0.0.1:8000/docs` when running locally.

| Endpoint | Description |
|---|---|
| `GET /api/overview` | Role-filtered catalog of accessible domains & DB stats |
| `GET /api/ref/graphs` | List all RummaGEO Pair & Up/Down super-PAG KGs with biological themes |
| `GET /api/ref/graphs/{graph_id}/subgraph` | On-demand filtered subgraph (`mode`, `topk`, `k_node`, `k_term`, `channels`, `region`) |
| `GET /api/ref/graphs/{graph_id}/expand/{pag_id}` | Lazy-load hidden 1-hop neighbors for a PAG |
| `GET /api/ref/pags/{pag_id}` | PAG metadata, corrected direction, member genes, and PAGER3 URL |
| `GET /api/ref/edges/{edge_id}/genes` | On-demand Leading Genes (`A ∩ B ∩ BP`) + Gene × GO-BP Heatmap matrix |
| `GET /api/ref/graphs/{graph_id}/export.graphml` | Download current filtered KG as GraphML |
| `GET /api/workspaces` | List private workspaces accessible to `X-Role` |
| `GET /api/workspaces/{ws_id}/graph` | Dynamic filtered single-cell graph (enforces `403` across roles) |
| `GET /api/workspaces/{ws_id}/v7-app` & `/v7-data` | Role-gated 100%-parity v7 Explorer UI and gzipped JSON payload |
| `POST /api/cross/to-reference` | One-way gene-set enrichment into Public Reference (RummaGEO + PAGER3) |
| `GET /api/cross/search?q=` | Role-scoped search across Public Reference + permitted workspaces only |
| `GET` / `PUT /api/layouts/{layout_key}` | Load / save node positions server-side |

---

## Quick Start (Local Development)

### Prerequisites
- Python 3.11+ with [`uv`](https://docs.astral.sh/uv/)
- Node.js 20+ & `npm`

### 1. Backend Setup
```bash
uv venv .venv
uv pip install --python .venv/bin/python fastapi uvicorn pydantic
```

### 2. Ingest Data (Builds `data/pager_kg.db`)
Update the read-only artifact paths at the top of `etl/ingest_all.py` if your data directory differs, then run:
```bash
.venv/bin/python etl/ingest_all.py
```

### 3. Start FastAPI Backend (Port `8000`)
```bash
.venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

### 4. Start React + TypeScript Frontend (Port `5173`)
```bash
cd frontend
npm install
npm run dev
```

Open **http://127.0.0.1:5173/** in your browser (Vite proxies `/api/*` → `http://127.0.0.1:8000`).

---

## Repository Structure

```text
PagerWebService/
├── backend/
│   ├── main.py                  # FastAPI entrypoint (CORS, GZip, routers)
│   ├── auth.py                  # Role-based workspace access control (403 isolation)
│   ├── db.py                    # SQLite WAL connection helper (PostgreSQL-ready)
│   ├── v7_bridge.py             # Role-gated v7 Explorer wrapper + one-way lookup bridge
│   └── routers/
│       ├── reference.py         # RummaGEO / GOLDEN-GNN KG, leading genes, heatmap, GraphML
│       ├── workspaces.py        # Isolated private workspaces (AMIN Brain, iNKT, Rat)
│       ├── cross.py             # One-way reference lookup & role-scoped search
│       └── layouts.py           # Server-side layout persistence
├── db/
│   ├── schema_sqlite.sql        # Local POC schema (SQLite WAL)
│   └── schema_postgres.sql      # Production schema (PostgreSQL 16 + JSONB + RLS)
├── etl/
│   └── ingest_all.py            # Read-only ETL ingesting GOLDEN-GNN, GO-BP GMT & scRNA-seq
├── frontend/
│   ├── src/
│   │   ├── App.tsx              # Unified peer-domain shell, role switcher & inspector
│   │   ├── api.ts               # Typed API client with X-Role header
│   │   ├── styles.css           # Unified Scientific Light Theme
│   │   └── components/
│   │       ├── GraphCanvas.tsx  # Shared vis-network graph canvas
│   │       ├── HeatmapSvg.tsx   # On-demand interactive Gene × GO-BP SVG heatmap
│   │       └── VisualKeyBar.tsx # Unified edge & node/icon visual grammar bar
│   ├── package.json
│   └── vite.config.ts
└── docs/
    └── PAGER_KG_AWS_Architecture_and_1Yr_Quote.pdf  # AWS deployment architecture & 1-yr estimate
```

---

## CI/CD & Docker Deployment

- **GitHub Actions CI (`.github/workflows/ci.yml`)**: Runs on every push and PR to `main` — Ruff lint, SQLite schema validation, `pytest` API & multi-tenant `403` isolation suite (`tests/test_api.py`), TypeScript `tsc --noEmit`, Vite production build, and multi-stage `Dockerfile` build check.
- **GitHub Actions CD (`.github/workflows/cd.yml`)**: Builds and publishes the multi-stage container image to **GitHub Container Registry (`ghcr.io/msqiqi10/pagerwebservice`)** on any `v*` release tag or manual dispatch.
- **Run with Docker Compose** (serves both FastAPI + compiled React SPA on port `8000` with `/api/health` healthcheck):
```bash
docker compose up --build -d
# Optional PostgreSQL 16 profile (auto-loads db/schema_postgres.sql):
docker compose --profile postgres up -d
```

---

## AWS Deployment Roadmap

See [`docs/PAGER_KG_AWS_Architecture_and_1Yr_Quote.pdf`](docs/PAGER_KG_AWS_Architecture_and_1Yr_Quote.pdf) for the full AWS architecture and cost breakdown:
1. **Pilot (~$35/mo)**: Single EC2 `t4g.medium` + PostgreSQL 16 + FastAPI + Caddy HTTPS.
2. **Production (~$50–60/mo)**: RDS PostgreSQL (with RLS) + AWS App Runner + S3/CloudFront + Cognito / Auburn SSO.
