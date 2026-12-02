import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Compass,
  Database,
  Download,
  ExternalLink,
  FlaskConical,
  Network,
  Search,
  Shield,
  Sparkles,
  Upload,
} from 'lucide-react';
import { BrowseInitialFilter, OverviewStats, PortalPage, RefGraphMeta, WorkspaceMeta } from '../api';

interface Props {
  role: string;
  stats: OverviewStats;
  refGraphs: RefGraphMeta[];
  workspaces: WorkspaceMeta[];
  onNavigate: (page: PortalPage) => void;
  onBrowseWithFilter: (filter: BrowseInitialFilter) => void;
  onAnalyzeWithGenes: (genesText: string, label?: string) => void;
  onOpenGraphInExplorer: (graphId: string, pagId?: string) => void;
  onOpenWorkspaceInExplorer: (wsId: string) => void;
}

const EXAMPLE_QUERIES = ['Breast Cancer', 'KRAS', 'BRCA1', 'APOE', 'JUN', 'GSE131375'];

const EXAMPLE_GENE_LIST = 'APOE, TREM2, TYROBP, JUN, FOS, CD68, C1QA, C1QB, CDK9, TP53';

const LATEST_UPDATES = [
  {
    date: '2026-04',
    tag: 'Portal v2',
    text: 'Unified PAGER-KG Portal launched with PAGER3-aligned Home, Analyze, Browse, Download, and immersive auto-hide KG Explorer.',
  },
  {
    date: '2026-03',
    tag: 'Multi-Tenant',
    text: 'Role-isolated single-cell workspaces (AMIN Mouse Brain 10x Flex v7 & iNKT Single-Cell v7) with One-Way Public Reference Lookup.',
  },
  {
    date: '2026-02',
    tag: 'Dynamic KG',
    text: 'Replaced 8.5 GB static HTML dumps with on-demand SQLite/PostgreSQL subgraph APIs and real-time Gene × GO-BP Leading-Gene Heatmaps.',
  },
];

export const HomePage: React.FC<Props> = ({
  role,
  stats,
  refGraphs,
  workspaces,
  onNavigate,
  onBrowseWithFilter,
  onAnalyzeWithGenes,
  onOpenGraphInExplorer,
  onOpenWorkspaceInExplorer,
}) => {
  const [query, setQuery] = useState<string>('');
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [advMode, setAdvMode] = useState<'keyword' | 'genes'>('keyword');
  const [geneList, setGeneList] = useState<string>('');
  const [direction, setDirection] = useState<string>('all');
  const [graphId, setGraphId] = useState<string>('');
  const [minSize, setMinSize] = useState<string>('');
  const [maxSize, setMaxSize] = useState<string>('');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (showAdvanced && advMode === 'genes' && geneList.trim()) {
      onAnalyzeWithGenes(geneList, 'Home Advanced Gene Query');
      return;
    }
    onBrowseWithFilter({
      q: query.trim(),
      direction,
      graphId,
      minSize: minSize ? Number(minSize) : 0,
      maxSize: maxSize ? Number(maxSize) : 0,
      tab: 'pags',
    });
  };

  return (
    <div className="portal-scroll">
      {/* Hero Banner modeled after PAGER3 */}
      <section className="hero-section">
        <div className="hero-inner">
          <div className="hero-eyebrow">
            <Sparkles size={13} /> Pathways, Annotated-Lists &amp; Gene Signatures · Dynamic Knowledge Graph
          </div>
          <h1 className="hero-title">
            Find pathways, annotated-lists, and gene signatures (PAGs) related to human network biology
          </h1>
          <p className="hero-subtitle">
            Unified dynamic Knowledge Graph platform connecting <b>PAGER3</b>, <b>GOLDEN-GNN (RummaGEO)</b>, and
            role-isolated single-cell super-PAG workspaces with real-time leading-gene heatmaps.
          </p>

          <form className="hero-search-card" onSubmit={handleSearchSubmit}>
            <div className="hero-search-row">
              <div className="hero-input-wrap">
                <Search size={17} className="hero-input-icon" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search for PAGs, gene symbols, GSE studies, or biological themes (e.g. KRAS, APOE, Breast Cancer)..."
                />
              </div>
              <button type="submit" className="btn primary hero-submit">
                Search PAGs <ArrowRight size={14} />
              </button>
            </div>

            <div className="hero-examples">
              <span className="hero-ex-lbl">Examples:</span>
              {EXAMPLE_QUERIES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  className="hero-ex-chip"
                  onClick={() => {
                    setQuery(ex);
                    onBrowseWithFilter({ q: ex, tab: 'pags' });
                  }}
                >
                  {ex}
                </button>
              ))}
              <button
                type="button"
                className="hero-adv-toggle"
                onClick={() => setShowAdvanced((v) => !v)}
              >
                Advanced Parameters {showAdvanced ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            </div>

            {showAdvanced && (
              <div className="hero-adv-panel">
                <div className="adv-mode-tabs">
                  <button
                    type="button"
                    className={`adv-mode-tab ${advMode === 'keyword' ? 'active' : ''}`}
                    onClick={() => setAdvMode('keyword')}
                  >
                    PAG Metadata &amp; Gene Filter
                  </button>
                  <button
                    type="button"
                    className={`adv-mode-tab ${advMode === 'genes' ? 'active' : ''}`}
                    onClick={() => setAdvMode('genes')}
                  >
                    Multi-Gene List Enrichment (Analyze)
                  </button>
                </div>

                {advMode === 'keyword' ? (
                  <div className="adv-grid">
                    <div>
                      <label className="field-lbl">Direction / Regulation</label>
                      <select className="ctrl-select" value={direction} onChange={(e) => setDirection(e.target.value)}>
                        <option value="all">All Directions</option>
                        <option value="higher_in_A">Up-regulated (higher_in_A)</option>
                        <option value="lower_in_A">Down-regulated (lower_in_A)</option>
                      </select>
                    </div>
                    <div>
                      <label className="field-lbl">Super-PAG / KG Domain</label>
                      <select className="ctrl-select" value={graphId} onChange={(e) => setGraphId(e.target.value)}>
                        <option value="">All Public Reference PAGs</option>
                        {refGraphs.map((g) => (
                          <option key={g.graph_id} value={g.graph_id}>{g.title}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="field-lbl">Size of Genes in PAGs [min, max]</label>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input
                          className="ctrl-input"
                          type="number"
                          min={0}
                          placeholder="Min (e.g. 10)"
                          value={minSize}
                          onChange={(e) => setMinSize(e.target.value)}
                        />
                        <input
                          className="ctrl-input"
                          type="number"
                          min={0}
                          placeholder="Max (e.g. 500)"
                          value={maxSize}
                          onChange={(e) => setMaxSize(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <label className="field-lbl" style={{ margin: 0 }}>
                        Enter a list of gene symbols separated by newline or comma
                      </label>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setGeneList(EXAMPLE_GENE_LIST)}
                      >
                        Load Example Genes
                      </button>
                    </div>
                    <textarea
                      className="portal-textarea"
                      rows={3}
                      value={geneList}
                      onChange={(e) => setGeneList(e.target.value)}
                      placeholder="e.g. APOE, TREM2, JUN, FOS, CDK9, TP53..."
                    />
                  </div>
                )}
              </div>
            )}
          </form>

          {/* Live Platform KPIs */}
          <div className="hero-kpi-strip">
            <div className="hero-kpi">
              <span className="hero-kpi-val">{(stats.pag_count || 0).toLocaleString()}</span>
              <span className="hero-kpi-lbl">Public Reference PAGs</span>
            </div>
            <div className="hero-kpi">
              <span className="hero-kpi-val">{(stats.ref_edge_count || 0).toLocaleString()}</span>
              <span className="hero-kpi-lbl">Indexed KG Edges</span>
            </div>
            <div className="hero-kpi">
              <span className="hero-kpi-val">{refGraphs.length}</span>
              <span className="hero-kpi-lbl">Super-PAG Knowledge Graphs</span>
            </div>
            <div className="hero-kpi">
              <span className="hero-kpi-val">{workspaces.length}</span>
              <span className="hero-kpi-lbl">Accessible Workspaces ({role})</span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Portal Body */}
      <div className="portal-container">
        {/* 4 Core Action Cards (PAGER3-inspired) */}
        <section className="portal-section">
          <div className="feature-grid">
            <div className="feature-card primary-accent" onClick={() => onNavigate('explorer')}>
              <div className="feature-icon teal"><Network size={22} /></div>
              <h3>KG Explorer</h3>
              <p>
                Interactive full-screen Knowledge Graph canvas with auto-hiding top menu, on-demand GO-BP leading-gene
                heatmaps, and isolated v7 single-cell workspaces.
              </p>
              <span className="feature-cta">Launch Explorer <ArrowRight size={13} /></span>
            </div>

            <div className="feature-card" onClick={() => onNavigate('analyze')}>
              <div className="feature-icon purple"><FlaskConical size={22} /></div>
              <h3>Analyze</h3>
              <p>
                Paste any gene list to compute instant overlap &amp; Jaccard enrichment against human RummaGEO PAGs and
                jump directly into PAGER3 or KG subgraphs.
              </p>
              <span className="feature-cta">Run Gene Analysis <ArrowRight size={13} /></span>
            </div>

            <div className="feature-card" onClick={() => onNavigate('browse')}>
              <div className="feature-icon blue"><Compass size={22} /></div>
              <h3>Browse</h3>
              <p>
                Explore biological Super-PAG themes (Neural/Glial, T/NK Immune, Leukemia, Breast Cancer) and search the
                paginated catalog of human PAGs.
              </p>
              <span className="feature-cta">Browse Catalog <ArrowRight size={13} /></span>
            </div>

            <div className="feature-card" onClick={() => onNavigate('download')}>
              <div className="feature-icon green"><Download size={22} /></div>
              <h3>Download &amp; API</h3>
              <p>
                Export filtered KG subgraphs in GraphML format for Cytoscape/Gephi or query the live FastAPI REST
                endpoints programmatically.
              </p>
              <span className="feature-cta">Downloads &amp; OpenAPI <ArrowRight size={13} /></span>
            </div>
          </div>
        </section>

        {/* Quick Launch: Featured Super-PAG Themes + Role Workspaces */}
        <section className="portal-section two-col">
          <div className="portal-panel">
            <div className="panel-head">
              <div>
                <h2>Featured Super-PAG Domains</h2>
                <p>Jump straight into dynamic GOLDEN-GNN subgraphs (1,500× smaller than legacy static HTML)</p>
              </div>
              <button className="btn" onClick={() => onNavigate('browse')}>View All</button>
            </div>
            <div className="quick-list">
              {refGraphs.slice(0, 5).map((g) => (
                <div key={g.graph_id} className="quick-item">
                  <div>
                    <div className="quick-item-title">
                      <span className="sr-pill">{g.kind.toUpperCase()}</span> {g.title}
                    </div>
                    <div className="quick-item-sub">
                      {g.n_nodes} PAGs · {g.n_edges_total.toLocaleString()} edges · legacy {g.orig_html_mb} MB HTML
                    </div>
                  </div>
                  <button className="btn primary" onClick={() => onOpenGraphInExplorer(g.graph_id)}>
                    Explore ↗
                  </button>
                </div>
              ))}
              {refGraphs.length === 0 && (
                <div className="empty-hint">No reference graphs loaded in current database.</div>
              )}
            </div>
          </div>

          <div className="portal-panel">
            <div className="panel-head">
              <div>
                <h2>Latest Updates &amp; Workspaces</h2>
                <p>Platform milestones and role-scoped private single-cell domains</p>
              </div>
              <button className="btn" onClick={() => onNavigate('contribute')}>
                <Upload size={12} /> Contribute
              </button>
            </div>

            {workspaces.length > 0 && (
              <div className="ws-mini-strip">
                <div className="sr-sec" style={{ marginTop: 0 }}>
                  <Shield size={11} style={{ verticalAlign: -1 }} /> Accessible Private Workspaces ({role})
                </div>
                <div className="ws-mini-pills">
                  {workspaces.map((ws) => (
                    <button
                      key={ws.workspace_id}
                      className="btn ok"
                      onClick={() => onOpenWorkspaceInExplorer(ws.workspace_id)}
                    >
                      {ws.name} ↗
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="updates-list">
              {LATEST_UPDATES.map((u) => (
                <div key={u.date} className="update-row">
                  <div className="update-meta">
                    <span className="update-date">{u.date}</span>
                    <span className="sr-pill">{u.tag}</span>
                  </div>
                  <div className="update-text">{u.text}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Academic Footer */}
      <footer className="portal-footer">
        <div className="portal-footer-inner">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#1d2327' }}>
              <Database size={15} color="#137d8a" /> PAGER-KG Unified Web Platform
            </div>
            <p className="footer-note">
              AI.pharm Lab at Auburn University · Built in alignment with PAGER3 (AI.MED Lab at the Informatics
              Institute, University of Alabama at Birmingham).
            </p>
          </div>
          <div className="footer-links">
            <a href="https://discovery.informatics.uab.edu/PAGER/" target="_blank" rel="noreferrer">
              PAGER3 Portal <ExternalLink size={11} />
            </a>
            <a href="/docs" target="_blank" rel="noreferrer">
              REST API (/docs) <ExternalLink size={11} />
            </a>
            <button type="button" className="footer-link-btn" onClick={() => onNavigate('faq')}>FAQ</button>
            <button type="button" className="footer-link-btn" onClick={() => onNavigate('about')}>About Us</button>
          </div>
        </div>
      </footer>
    </div>
  );
};
