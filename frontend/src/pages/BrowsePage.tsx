import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  ExternalLink,
  Layers,
  Lock,
  Network,
  Search,
} from 'lucide-react';
import { apiFetch, BrowseInitialFilter, PagCatalogItem, RefGraphMeta, WorkspaceMeta } from '../api';

interface Props {
  role: string;
  refGraphs: RefGraphMeta[];
  workspaces: WorkspaceMeta[];
  initialFilter?: BrowseInitialFilter | null;
  onOpenGraphInExplorer: (graphId: string, pagId?: string) => void;
  onOpenWorkspaceInExplorer: (wsId: string) => void;
}

const PAGE_SIZE = 20;

export const BrowsePage: React.FC<Props> = ({
  role,
  refGraphs,
  workspaces,
  initialFilter,
  onOpenGraphInExplorer,
  onOpenWorkspaceInExplorer,
}) => {
  const [tab, setTab] = useState<'graphs' | 'pags'>(initialFilter?.tab || 'graphs');
  const [q, setQ] = useState<string>(initialFilter?.q || '');
  const [direction, setDirection] = useState<string>(initialFilter?.direction || 'all');
  const [graphId, setGraphId] = useState<string>(initialFilter?.graphId || '');
  const [minSize, setMinSize] = useState<string>(initialFilter?.minSize ? String(initialFilter.minSize) : '');
  const [maxSize, setMaxSize] = useState<string>(initialFilter?.maxSize ? String(initialFilter.maxSize) : '');
  const [offset, setOffset] = useState<number>(0);

  const [items, setItems] = useState<PagCatalogItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [queryMs, setQueryMs] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!initialFilter) return;
    if (initialFilter.tab) setTab(initialFilter.tab);
    if (initialFilter.q !== undefined) setQ(initialFilter.q);
    if (initialFilter.direction !== undefined) setDirection(initialFilter.direction);
    if (initialFilter.graphId !== undefined) setGraphId(initialFilter.graphId);
    if (initialFilter.minSize !== undefined) setMinSize(initialFilter.minSize ? String(initialFilter.minSize) : '');
    if (initialFilter.maxSize !== undefined) setMaxSize(initialFilter.maxSize ? String(initialFilter.maxSize) : '');
    setOffset(0);
  }, [initialFilter]);

  useEffect(() => {
    if (tab !== 'pags') return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          limit: String(PAGE_SIZE),
          offset: String(offset),
        });
        if (q.trim()) params.set('q', q.trim());
        if (direction !== 'all') params.set('direction', direction);
        if (graphId) params.set('graph_id', graphId);
        if (minSize) params.set('min_size', minSize);
        if (maxSize) params.set('max_size', maxSize);

        const { data } = await apiFetch<any>(`/api/ref/pags?${params.toString()}`, role);
        if (!cancelled) {
          setItems(data.items || []);
          setTotal(data.total || 0);
          setQueryMs(data.query_ms || 0);
        }
      } catch {
        if (!cancelled) {
          setItems([]);
          setTotal(0);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [tab, q, direction, graphId, minSize, maxSize, offset, role]);

  const pageNum = Math.floor(offset / PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="portal-scroll">
      <div className="portal-container">
        <div className="page-header">
          <div>
            <h1><Compass size={22} color="#137d8a" /> Browse Super-PAGs &amp; Catalog</h1>
            <p>
              Browse biological Knowledge Graphs, role-accessible Single-Cell Workspaces, or search the full Public
              Reference PAG catalog.
            </p>
          </div>
          <div className="seg-tabs">
            <button
              className={`seg-tab ${tab === 'graphs' ? 'active' : ''}`}
              onClick={() => setTab('graphs')}
            >
              <Layers size={13} /> Super-PAG Graphs &amp; Workspaces ({refGraphs.length + workspaces.length})
            </button>
            <button
              className={`seg-tab ${tab === 'pags' ? 'active' : ''}`}
              onClick={() => setTab('pags')}
            >
              <Search size={13} /> PAG Catalog
            </button>
          </div>
        </div>

        {tab === 'graphs' ? (
          <>
            <section className="portal-section">
              <h2 className="sec-heading">Public Reference · RummaGEO Super-PAG Graphs ({refGraphs.length})</h2>
              <div className="catalog-grid">
                {refGraphs.map((g) => (
                  <div key={g.graph_id} className="catalog-card">
                    <div className="catalog-card-head">
                      <span className="sr-pill">{g.kind.toUpperCase()}</span>
                      <span className="catalog-id">{g.graph_id}</span>
                    </div>
                    <h3>{g.title}</h3>
                    <div className="stat-grid" style={{ marginTop: 10 }}>
                      <div className="stat-box">PAG Nodes<b>{g.n_nodes}</b></div>
                      <div className="stat-box">Total Edges<b>{g.n_edges_total.toLocaleString()}</b></div>
                      <div className="stat-box">GO-BP Edges<b>{g.n_edges_go.toLocaleString()}</b></div>
                      <div className="stat-box">Legacy HTML<b>{g.orig_html_mb} MB</b></div>
                    </div>
                    <div className="btn-row" style={{ marginTop: 12 }}>
                      <button className="btn primary" onClick={() => onOpenGraphInExplorer(g.graph_id)}>
                        <Network size={12} /> Open in Explorer
                      </button>
                      <button
                        className="btn"
                        onClick={() => {
                          setGraphId(g.graph_id);
                          setOffset(0);
                          setTab('pags');
                        }}
                      >
                        List PAGs
                      </button>
                      <a
                        className="btn"
                        href={`/api/ref/graphs/${encodeURIComponent(g.graph_id)}/export.graphml?topk=150`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Download size={12} /> GraphML
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="portal-section">
              <h2 className="sec-heading">Role-Accessible Private Workspaces ({workspaces.length})</h2>
              {workspaces.length === 0 ? (
                <div className="portal-panel empty-hint">
                  No private workspaces are visible under role <b>{role}</b>. Switch roles in the top bar to inspect
                  isolated collaborator domains.
                </div>
              ) : (
                <div className="catalog-grid">
                  {workspaces.map((ws) => (
                    <div key={ws.workspace_id} className="catalog-card priv">
                      <div className="catalog-card-head">
                        <span className="pill priv"><Lock size={10} /> Private Workspace</span>
                        <span className="catalog-id">{ws.species}</span>
                      </div>
                      <h3>{ws.name}</h3>
                      <p style={{ fontSize: 12, color: '#6b7378', margin: '4px 0 8px' }}>{ws.subtitle}</p>
                      <div className="stat-grid">
                        <div className="stat-box">ORA Terms<b>{ws.n_terms.toLocaleString()}</b></div>
                        <div className="stat-box">Genes<b>{ws.n_genes.toLocaleString()}</b></div>
                        <div className="stat-box">m-type Edges<b>{ws.n_m_edges.toLocaleString()}</b></div>
                        <div className="stat-box">r-type Edges<b>{ws.n_r_edges.toLocaleString()}</b></div>
                      </div>
                      <div className="btn-row" style={{ marginTop: 12 }}>
                        <button className="btn ok" onClick={() => onOpenWorkspaceInExplorer(ws.workspace_id)}>
                          <Network size={12} /> Launch v7 Workspace
                        </button>
                        <span className="pill">Owner: {ws.owner_label}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : (
          <div className="portal-panel">
            <div className="filter-bar">
              <div style={{ flex: 2, minWidth: 220 }}>
                <label className="field-lbl">Search PAG ID, Name, GSE, Study, or Exact Gene Symbol</label>
                <input
                  className="ctrl-input"
                  value={q}
                  onChange={(e) => { setQ(e.target.value); setOffset(0); }}
                  placeholder="e.g. GEX040637, TP53, Breast Cancer..."
                />
              </div>
              <div style={{ flex: 1, minWidth: 150 }}>
                <label className="field-lbl">Direction</label>
                <select
                  className="ctrl-select"
                  value={direction}
                  onChange={(e) => { setDirection(e.target.value); setOffset(0); }}
                >
                  <option value="all">All Directions</option>
                  <option value="higher_in_A">Up (higher_in_A)</option>
                  <option value="lower_in_A">Down (lower_in_A)</option>
                </select>
              </div>
              <div style={{ flex: 1.4, minWidth: 180 }}>
                <label className="field-lbl">Super-PAG Graph</label>
                <select
                  className="ctrl-select"
                  value={graphId}
                  onChange={(e) => { setGraphId(e.target.value); setOffset(0); }}
                >
                  <option value="">All Public Reference PAGs</option>
                  {refGraphs.map((g) => (
                    <option key={g.graph_id} value={g.graph_id}>{g.title}</option>
                  ))}
                </select>
              </div>
              <div style={{ width: 150 }}>
                <label className="field-lbl">Size [min, max]</label>
                <div style={{ display: 'flex', gap: 4 }}>
                  <input
                    className="ctrl-input"
                    type="number"
                    min={0}
                    placeholder="Min"
                    value={minSize}
                    onChange={(e) => { setMinSize(e.target.value); setOffset(0); }}
                  />
                  <input
                    className="ctrl-input"
                    type="number"
                    min={0}
                    placeholder="Max"
                    value={maxSize}
                    onChange={(e) => { setMaxSize(e.target.value); setOffset(0); }}
                  />
                </div>
              </div>
            </div>

            <div className="table-meta-bar">
              <span>
                {loading
                  ? 'Querying database...'
                  : `Showing ${items.length ? offset + 1 : 0}–${Math.min(offset + items.length, total)} of ${total.toLocaleString()} PAGs (${queryMs} ms)`}
              </span>
              <div className="pager-controls">
                <button
                  className="btn"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                >
                  <ChevronLeft size={13} /> Prev
                </button>
                <span className="pager-ind">Page {pageNum} / {totalPages}</span>
                <button
                  className="btn"
                  disabled={offset + PAGE_SIZE >= total}
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                >
                  Next <ChevronRight size={13} />
                </button>
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>PAG ID</th>
                    <th>Name &amp; GEO Study</th>
                    <th>Direction</th>
                    <th>Size</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((p) => (
                    <tr key={p.pag_id}>
                      <td>
                        <strong className="pag-id-code">{p.pag_id}</strong>
                        {p.gse_ids && <div className="td-sub">{p.gse_ids}</div>}
                      </td>
                      <td>
                        <div className="td-main">{p.name}</div>
                        {p.geo_title && <div className="td-sub">{p.geo_title}</div>}
                      </td>
                      <td>
                        <span className={`pill ${p.corrected_direction === 'higher_in_A' ? 'up' : 'dn'}`}>
                          {p.corrected_direction || p.pager_direction || 'N/A'}
                        </span>
                      </td>
                      <td><b>{p.gs_size}</b></td>
                      <td>
                        <div className="btn-row" style={{ marginTop: 0 }}>
                          {p.graphs_list[0] && (
                            <button
                              className="btn primary"
                              onClick={() => onOpenGraphInExplorer(p.graphs_list[0], p.pag_id)}
                            >
                              KG ↗
                            </button>
                          )}
                          <a className="btn pager" href={p.pager_url} target="_blank" rel="noreferrer">
                            PAGER3 <ExternalLink size={11} />
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!loading && items.length === 0 && (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: 28, color: '#6b7378' }}>
                        No PAGs matched the current filter criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
