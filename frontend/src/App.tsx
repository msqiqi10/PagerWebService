import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Database, Download, ExternalLink, Layers, Lock, Save, Search, Shield, Sparkles } from 'lucide-react';
import { apiFetch, RefGraphMeta, RoleInfo, WorkspaceMeta } from './api';
import { GraphCanvas, GraphCanvasHandle } from './components/GraphCanvas';
import { HeatmapSvg } from './components/HeatmapSvg';
import { VisualKeyBar } from './components/VisualKeyBar';

const REGION_COLOR: Record<string, string> = {
  gnn_only: '#2563eb',
  overlap: '#7c3aed',
  structure_only: '#ea580c',
  higher_in_A: '#d62728',
  lower_in_A: '#2563eb',
};
const GRP_PALETTE = ['#137d8a', '#2563eb', '#7c3aed', '#059669', '#d97706', '#dc2626', '#db2777', '#4f46e5', '#0d9488', '#ea580c'];

export const App: React.FC = () => {
  const [role, setRole] = useState<string>('yue_admin');
  const [roles, setRoles] = useState<RoleInfo[]>([]);
  const [refGraphs, setRefGraphs] = useState<RefGraphMeta[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceMeta[]>([]);

  // Active view: 'reference' or a workspace_id ('amin_brain' | 'inkt')
  const [activeView, setActiveView] = useState<string>('reference');
  const [selectedRefId, setSelectedRefId] = useState<string>('085_GNN_L1_BETA_L4');
  const [showKey, setShowKey] = useState<boolean>(true);
  const [telemetry, setTelemetry] = useState<string>('Initializing...');
  const [statusMsg, setStatusMsg] = useState<string>('Loading...');

  // Reference KG filter state
  const [refMode, setRefMode] = useState<'top_k' | 'threshold'>('top_k');
  const [refTopk, setRefTopk] = useState<number>(100);
  const [refThr, setRefThr] = useState<number>(2.0);
  const [refKnode, setRefKnode] = useState<number>(5);
  const [refKterm, setRefKterm] = useState<number>(10);
  const [refRegion, setRefRegion] = useState<string>('all');
  const [chGene, setChGene] = useState<boolean>(true);
  const [chPubmed, setChPubmed] = useState<boolean>(true);
  const [chGo, setChGo] = useState<boolean>(true);
  const [frozen, setFrozen] = useState<boolean>(false);

  // Workspace filter state
  const [wsGrouping, setWsGrouping] = useState<string>('');
  const [wsLayer, setWsLayer] = useState<string>('full');
  const [wsUnit, setWsUnit] = useState<string>('all');
  const [wsShowM, setWsShowM] = useState<boolean>(true);
  const [wsMinJ, setWsMinJ] = useState<number>(0.25);
  const [wsMinSh, setWsMinSh] = useState<number>(3);
  const [wsShowR, setWsShowR] = useState<boolean>(true);
  const [wsTopR, setWsTopR] = useState<number>(140);
  const [wsRobust, setWsRobust] = useState<boolean>(false);
  const [wsGeneQ, setWsGeneQ] = useState<string>('');
  const [wsDegOnly, setWsDegOnly] = useState<boolean>(false);

  // Graph data passed to unified GraphCanvas
  const [visNodes, setVisNodes] = useState<any[]>([]);
  const [visEdges, setVisEdges] = useState<any[]>([]);
  const [hasSavedPos, setHasSavedPos] = useState<boolean>(false);
  const [activeGraphStats, setActiveGraphStats] = useState<Record<string, any>>({});
  const canvasRef = useRef<GraphCanvasHandle | null>(null);

  // Right inspector state
  const [inspectorMode, setInspectorMode] = useState<'empty' | 'pag' | 'edge' | 'term' | 'cross'>('empty');
  const [inspectorData, setInspectorData] = useState<any>(null);
  const [crossResult, setCrossResult] = useState<any>(null);
  const v7FrameRef = useRef<HTMLIFrameElement | null>(null);
  const pendingV7MsgRef = useRef<any>(null);

  // Role-scoped search
  const [searchQ, setSearchQ] = useState<string>('');
  const [searchRes, setSearchRes] = useState<any>(null);

  // 1. Load overview whenever role changes & auto-land each collaborator on their own Domain!
  useEffect(() => {
    (async () => {
      const { data } = await apiFetch<any>('/api/overview', role);
      setRoles(data.available_roles);
      setRefGraphs(data.ref_graphs);
      setWorkspaces(data.workspaces);

      // Auto-select role-appropriate default RummaGEO cluster & land directly on collaborator's own workspace
      if (role === 'armin_brain') {
        setSelectedRefId('085_GNN_L3_BETA_L2'); // A3: Human iPSC-Derived Neural & Glial Models
        setActiveView('amin_brain');
        setInspectorMode('empty');
      } else if (role === 'rob_inkt') {
        setSelectedRefId('pubmedbert_gnn_085_L9'); // A9: T Cell & NK Cell Immune Stimulation
        setActiveView('inkt');
        setInspectorMode('empty');
      } else if (role === 'public_guest') {
        setActiveView('reference');
        setInspectorMode('empty');
      } else if (activeView !== 'reference' && !data.workspaces.some((w: WorkspaceMeta) => w.workspace_id === activeView)) {
        setActiveView('reference');
        setInspectorMode('empty');
      }
    })();
  }, [role]);

  // 2. Load Public Reference subgraph
  const loadRefGraph = useCallback(async (focusPagId?: string) => {
    const ch = [chGene && 'gene_overlap', chPubmed && 'pubmed_costudy', chGo && 'shared_go_bp'].filter(Boolean).join(',');
    const url = `/api/ref/graphs/${encodeURIComponent(selectedRefId)}/subgraph?mode=${refMode}&topk=${refTopk}&threshold=${refThr}&k_node=${refKnode}&k_term=${refKterm}&channels=${ch}&region=${refRegion}`;
    setStatusMsg(`Querying ${selectedRefId}...`);
    const [sub, lay] = await Promise.all([
      apiFetch<any>(url, role),
      apiFetch<any>(`/api/layouts/ref:${encodeURIComponent(selectedRefId)}`, role),
    ]);
    const savedPos = lay.data.found ? lay.data.positions : {};
    const nodes = sub.data.nodes.map((n: any) => {
      const pos = savedPos[n.pag_id];
      return {
        id: n.pag_id,
        label: `${n.pag_id}\n${(n.gse_ids || '').split(';')[0]}`,
        title: `${n.pag_id} (${n.region})\n${n.name || ''}\nDirection: ${n.corrected_direction || ''}`,
        shape: 'dot',
        size: 11 + Math.min(11, Math.sqrt((n.gs_size || 50) / 70)),
        color: {
          background: REGION_COLOR[n.region] || '#64748b',
          border: '#334155',
          highlight: { background: REGION_COLOR[n.region] || '#64748b', border: '#eab308' },
        },
        font: { color: '#1d2327', size: 10, strokeWidth: 3, strokeColor: '#ffffff' },
        x: pos?.x,
        y: pos?.y,
        _raw: n,
      };
    });
    const edges = sub.data.edges.map((e: any) => {
      const isGo = e.edge_type === 'shared_go_bp';
      const isGene = e.edge_type === 'gene_overlap';
      return {
        id: `e_${e.edge_id}`,
        from: e.source_pag,
        to: e.target_pag,
        color: { color: isGo ? '#137d8a' : isGene ? '#5b7ea6' : '#d97706', opacity: isGo ? 0.72 : 0.65 },
        width: isGo ? Math.min(4.5, 1 + (e.weight || 1) / 6) : 1.5,
        dashes: e.edge_type === 'pubmed_costudy' ? [4, 4] : false,
        title: isGo ? `Shared GO-BP (${e.go_count} terms) · ${e.best_go_term}` : isGene ? `m-type Gene Overlap: ${e.overlap_count}g` : `PubMed: ${e.shared_pmids}`,
        _raw: e,
      };
    });
    setHasSavedPos(Object.keys(savedPos).length > 0);
    setVisNodes(nodes);
    setVisEdges(edges);
    setActiveGraphStats({
      totalEdges: sub.data.graph.n_edges_total,
      renderedEdges: edges.length,
      nodes: nodes.length,
      origMb: sub.data.graph.orig_html_mb,
    });
    const ratio = sub.data.graph.orig_html_mb > 0 ? Math.round((sub.data.graph.orig_html_mb * 1024) / Math.max(sub.kb, 1)) : 1;
    setTelemetry(`${sub.kb} KB · ${sub.data.query_ms}ms DB vs ${sub.data.graph.orig_html_mb} MB HTML (${ratio.toLocaleString()}× smaller)`);
    setStatusMsg(`${sub.data.graph.title}: ${nodes.length} PAGs, ${edges.length} / ${sub.data.graph.n_edges_total.toLocaleString()} edges`);
    if (focusPagId) {
      setTimeout(() => {
        canvasRef.current?.focusNode(focusPagId);
        inspectPag(focusPagId);
      }, 350);
    }
  }, [selectedRefId, refMode, refTopk, refThr, refKnode, refKterm, refRegion, chGene, chPubmed, chGo, role]);

  // 3. Load Private Workspace graph
  const loadWorkspaceGraph = useCallback(async (wsId: string, focusTermIdx?: number) => {
    const url = `/api/workspaces/${encodeURIComponent(wsId)}/graph?grouping=${encodeURIComponent(wsGrouping)}&net_layer=${wsLayer}&unit=${encodeURIComponent(wsUnit)}&show_m=${wsShowM}&min_jaccard=${wsMinJ}&min_shared=${wsMinSh}&show_r=${wsShowR}&top_r=${wsTopR}&robust_only=${wsRobust}&gene_q=${encodeURIComponent(wsGeneQ)}&deg_only=${wsDegOnly}`;
    setStatusMsg(`Loading private workspace ${wsId}...`);
    const [res, lay] = await Promise.all([
      apiFetch<any>(url, role),
      apiFetch<any>(`/api/layouts/ws:${encodeURIComponent(wsId)}`, role),
    ]);
    const savedPos = lay.data.found ? lay.data.positions : {};
    const grpColors: Record<string, string> = {};
    let ci = 0;
    const inUnitMap: Record<number, boolean> = {};

    const nodes = res.data.nodes.map((t: any) => {
      if (!grpColors[t.grp_id]) grpColors[t.grp_id] = GRP_PALETTE[ci++ % GRP_PALETTE.length];
      inUnitMap[t.term_idx] = t.in_unit;
      const col = grpColors[t.grp_id];
      const pos = savedPos[String(t.term_idx)];
      return {
        id: t.term_idx,
        label: t.term_name.length > 24 ? t.term_name.slice(0, 22) + '…' : t.term_name,
        title: `${t.term_id}: ${t.term_name}\nSuper-PAG: ${t.grp_label}\nUnit: ${t.best_unit} · ${t.n_genes} genes`,
        shape: t.src === 'KEGG' ? 'square' : 'dot',
        size: 10 + Math.min(11, Math.sqrt((t.n_genes || 10) / 3)),
        color: {
          background: t.in_unit ? col : '#ffffff',
          border: t.highlighted ? '#eab308' : col,
          highlight: { background: col, border: '#eab308' },
        },
        borderWidth: t.highlighted ? 4 : t.in_unit ? 2 : 1.5,
        shapeProperties: { borderDashes: t.in_unit ? false : [4, 4] },
        font: { color: t.in_unit ? '#1d2327' : '#94a3b8', size: 10, strokeWidth: 3, strokeColor: '#ffffff' },
        x: pos?.x,
        y: pos?.y,
        _raw: t,
      };
    });

    const edges: any[] = [];
    for (const e of res.data.m_edges) {
      const both = inUnitMap[e.src_idx] && inUnitMap[e.tgt_idx];
      edges.push({
        id: `m_${e.edge_id}`,
        from: e.src_idx,
        to: e.tgt_idx,
        color: { color: '#5b7ea6', opacity: both ? 0.65 : 0.18 },
        dashes: !both,
        width: 1 + (e.jaccard || 0) * 3,
        title: `m-type: Jaccard=${(e.jaccard || 0).toFixed(3)}, shared=${e.shared_n}g`,
      });
    }
    for (const e of res.data.r_edges) {
      const both = inUnitMap[e.src_idx] && inUnitMap[e.tgt_idx];
      edges.push({
        id: `r_${e.edge_id}`,
        from: e.src_idx,
        to: e.tgt_idx,
        arrows: 'to',
        color: { color: '#c92a2a', opacity: both ? (e.robust ? 0.78 : 0.45) : 0.14 },
        dashes: !both || !e.robust,
        width: e.robust ? 2 : 1.1,
        title: `r-type (${wsLayer}): q=${e.q_val}, links=${e.n_links}, robust=${e.robust ? 'yes' : 'no'}`,
      });
    }

    setHasSavedPos(Object.keys(savedPos).length > 0);
    setVisNodes(nodes);
    setVisEdges(edges);
    setActiveGraphStats({
      terms: nodes.length,
      mEdges: res.data.m_edges.length,
      rEdges: res.data.r_edges.length,
      highlighted: res.data.highlighted_count,
    });
    setTelemetry(`${res.kb} KB · ${res.data.query_ms}ms DB (Private WS: ${wsId})`);
    setStatusMsg(`${res.data.workspace.name}: ${nodes.length} terms, ${res.data.m_edges.length} m-type, ${res.data.r_edges.length} r-type (${wsLayer})`);
    if (focusTermIdx !== undefined) {
      setTimeout(() => {
        canvasRef.current?.focusNode(focusTermIdx);
        inspectTerm(wsId, focusTermIdx);
      }, 350);
    }
  }, [wsGrouping, wsLayer, wsUnit, wsShowM, wsMinJ, wsMinSh, wsShowR, wsTopR, wsRobust, wsGeneQ, wsDegOnly, role]);

  useEffect(() => {
    if (activeView === 'reference') {
      loadRefGraph();
    } else {
      setCrossResult(null);
      setStatusMsg(`100% v7 Explorer (${activeView})`);
    }
  }, [activeView, selectedRefId, role]);

  // Listen to messages from the role-gated v7 Explorer frame (telemetry + One-Way Reference Lookup!)
  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      const m = ev.data;
      if (!m) return;
      if (m.type === 'telemetry' && typeof m.text === 'string') {
        setTelemetry(m.text);
      } else if (m.type === 'v7Ready') {
        if (pendingV7MsgRef.current && v7FrameRef.current?.contentWindow) {
          const msg = pendingV7MsgRef.current;
          pendingV7MsgRef.current = null;
          setTimeout(() => v7FrameRef.current?.contentWindow?.postMessage(msg, '*'), 120);
        }
      } else if (m.type === 'lookupReference' && Array.isArray(m.genes)) {
        mapTermToPublicReference(m.genes, m.label || 'Private Workspace');
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [role]);

  // Inspectors
  const inspectPag = async (pagId: string) => {
    const { data } = await apiFetch<any>(`/api/ref/pags/${encodeURIComponent(pagId)}`, role);
    setInspectorData(data);
    setInspectorMode('pag');
  };

  const inspectRefEdge = async (edgeObj: any) => {
    const dbId = edgeObj?._raw?.edge_id;
    if (!dbId) return;
    const { data } = await apiFetch<any>(`/api/ref/edges/${dbId}/genes?max_terms=20&max_genes=32`, role);
    setInspectorData(data);
    setInspectorMode('edge');
  };

  const inspectTerm = async (wsId: string, termIdx: number) => {
    const { data } = await apiFetch<any>(`/api/workspaces/${encodeURIComponent(wsId)}/terms/${termIdx}`, role);
    setInspectorData({ ...data, workspace_id: wsId });
    setCrossResult(null);
    setInspectorMode('term');
  };

  const mapTermToPublicReference = async (genes: string[], label: string) => {
    const { data } = await apiFetch<any>('/api/cross/to-reference', role, {
      method: 'POST',
      body: JSON.stringify({ genes, source_label: label }),
    });
    setCrossResult(data);
    setTelemetry(`One-way Reference Lookup (${data.n_input}g) in ${data.query_ms}ms → ${data.pags.length} Human PAGs`);
  };

  const expandPagNeighbors = async (pagId: string) => {
    const { data } = await apiFetch<any>(`/api/ref/graphs/${encodeURIComponent(selectedRefId)}/expand/${encodeURIComponent(pagId)}?cap=30`, role);
    const formatted = data.edges.map((e: any) => ({
      id: `e_${e.edge_id}`,
      from: e.source_pag,
      to: e.target_pag,
      color: { color: e.edge_type === 'shared_go_bp' ? '#137d8a' : '#5b7ea6', opacity: 0.78 },
      dashes: [6, 4],
      width: 1.8,
      _raw: e,
    }));
    const added = canvasRef.current?.mergeEdges(formatted) || 0;
    setStatusMsg(`Expanded ${pagId}: +${added} hidden edge(s) from DB (${data.query_ms}ms)`);
  };

  const saveLayout = async () => {
    const positions = canvasRef.current?.getPositions() || {};
    const key = activeView === 'reference' ? `ref:${selectedRefId}` : `ws:${activeView}`;
    const { data } = await apiFetch<any>(`/api/layouts/${encodeURIComponent(key)}`, role, {
      method: 'PUT',
      body: JSON.stringify({ positions }),
    });
    setStatusMsg(`Saved ${data.count} node positions to server DB (${data.updated_at})`);
  };

  const downloadLeadingCsv = () => {
    if (!inspectorData?.go_breakdown) return;
    const e = inspectorData.edge;
    const rows = ['source,target,go_id,go_term,conj_adjp,leading_both,in_source_only,in_target_only'];
    for (const b of inspectorData.go_breakdown) {
      const q = (s: any) => `"${String(s ?? '').replace(/"/g, '""')}"`;
      rows.push([q(e.source_pag), q(e.target_pag), q(b.go_id), q(b.label), b.conj_adjp, q(b.leading_both.join(';')), q(b.in_a_only.join(';')), q(b.in_b_only.join(';'))].join(','));
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' }));
    a.download = `${e.source_pag}_${e.target_pag}_leading_genes.csv`;
    a.click();
  };

  // Debounced role-scoped search
  useEffect(() => {
    if (!searchQ.trim()) { setSearchRes(null); return; }
    const t = setTimeout(async () => {
      const { data } = await apiFetch<any>(`/api/cross/search?q=${encodeURIComponent(searchQ)}`, role);
      setSearchRes(data);
    }, 200);
    return () => clearTimeout(t);
  }, [searchQ, role]);

  const activeWsMeta = workspaces.find((w) => w.workspace_id === activeView);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <Database size={16} color="#137d8a" />
          <span>PAGER-KG</span>
          <span className="brand-badge">CLEAN v2</span>
        </div>

        <select className="role-select" value={role} onChange={(e) => setRole(e.target.value)} title="Simulate Multi-Tenant Workspace Access Control">
          {roles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>

        <nav className="nav-tabs">
          {(role === 'yue_admin' || role === 'public_guest') && (
            <button
              className={`nav-tab ${activeView === 'reference' ? 'active' : ''}`}
              onClick={() => { setActiveView('reference'); setInspectorMode('empty'); }}
            >
              <Layers size={13} /> RummaGEO (GOLDEN-GNN)
            </button>
          )}
          {workspaces.map((ws) => (
            <button
              key={ws.workspace_id}
              className={`nav-tab priv ${activeView === ws.workspace_id ? 'active' : ''}`}
              onClick={() => {
                setWsGrouping(ws.config.default_grouping || '');
                setWsUnit('all');
                setWsGeneQ('');
                setActiveView(ws.workspace_id);
                setInspectorMode('empty');
              }}
            >
              <Lock size={12} /> {ws.name}
            </button>
          ))}
        </nav>

        <div className="search-box">
          <input
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Role-scoped search (JUN, APOE, GEX...)..."
          />
          {searchRes && (
            <div className="search-drop">
              <div style={{ fontSize: 10.5, color: '#6b7378', display: 'flex', justifyContent: 'space-between', padding: '0 4px' }}>
                <span>Scoped to role: <b>{role}</b> ({searchRes.query_ms}ms)</span>
                <span style={{ cursor: 'pointer', color: '#137d8a' }} onClick={() => { setSearchQ(''); setSearchRes(null); }}>Close</span>
              </div>
              <div className="sr-sec">Public Reference · PAGER3</div>
              <a href={searchRes.pager.search_url} target="_blank" rel="noreferrer" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div className="sr-row"><span>Search "{searchRes.query}" on PAGER3 ↗</span><span className="sr-pill">PAGER3</span></div>
              </a>
              {searchRes.ref_pags.length > 0 && (
                <>
                  <div className="sr-sec">Public Reference · GOLDEN-GNN ({searchRes.ref_pags.length})</div>
                  {searchRes.ref_pags.slice(0, 5).map((p: any) => {
                    const g0 = (p.graphs || '').split(',')[0];
                    return (
                      <div key={p.pag_id} className="sr-row" onClick={() => {
                        setSearchRes(null);
                        setActiveView('reference');
                        if (g0) { setSelectedRefId(g0); setTimeout(() => loadRefGraph(p.pag_id), 80); }
                        else inspectPag(p.pag_id);
                      }}>
                        <span><b>{p.pag_id}</b> · {(p.name || '').slice(0, 30)}</span>
                        <span className="sr-pill">{p.match_via}</span>
                      </div>
                    );
                  })}
                </>
              )}
              {Object.entries(searchRes.workspace_hits || {}).map(([wsId, obj]: any) => (
                <React.Fragment key={wsId}>
                  <div className="sr-sec">Private Workspace · {obj.workspace_name}</div>
                  {obj.hits.slice(0, 4).map((h: any) => (
                    <div key={`${wsId}-${h.term_idx}`} className="sr-row" onClick={() => {
                      setSearchRes(null);
                      const msg = h.match_via === 'gene' ? { type: 'highlightGenes', genes: [searchRes.query] } : { type: 'focusTerm', termIdx: h.term_idx };
                      if (activeView === wsId && v7FrameRef.current?.contentWindow) {
                        v7FrameRef.current.contentWindow.postMessage(msg, '*');
                      } else {
                        pendingV7MsgRef.current = msg;
                        setActiveView(wsId);
                      }
                    }}>
                      <span>{h.term_name}</span>
                      <span className="sr-pill">{h.best_unit} · {h.match_via}</span>
                    </div>
                  ))}
                </React.Fragment>
              ))}
            </div>
          )}
        </div>

        <button className={`btn ${showKey ? 'active' : ''}`} onClick={() => setShowKey((v) => !v)}>Visual Key</button>
        <a className="btn pager" href="https://discovery.informatics.uab.edu/PAGER/" target="_blank" rel="noreferrer">
          PAGER3 <ExternalLink size={12} />
        </a>
        <div className="telemetry">{telemetry}</div>
      </header>

      {showKey && activeView === 'reference' && <VisualKeyBar />}

      {activeView !== 'reference' ? (
        <div className="workspace-body">
          {(activeWsMeta?.config as any)?.status === 'ready_for_ingest' ? (
            <div style={{ padding: 32, maxWidth: 720, margin: '0 auto' }}>
              <div className="card" style={{ padding: 20 }}>
                <h4>Peer Domain · Ready for Ingest</h4>
                <h2 style={{ margin: '4px 0 8px' }}>{activeWsMeta?.name}</h2>
                <p style={{ color: '#475569', fontSize: 13 }}>{activeWsMeta?.subtitle}</p>
                <div className="pill-row">
                  <span className="pill priv">Species: {activeWsMeta?.species}</span>
                  <span className="pill">Owner: {activeWsMeta?.owner_label}</span>
                  <span className="pill">Schema: ws_term / ws_edge / ws_gene_term</span>
                </div>
                <p style={{ fontSize: 12.5, color: '#334155', marginTop: 12 }}>
                  This domain sits in parallel with <b>RummaGEO (GOLDEN-GNN)</b>, <b>AMIN Brain</b>, and <b>iNKT</b> on top of the shared <b>PAGER3</b> backbone.
                  Once the Rat / Drug-Tox ORA + super-PAG JSON or GNN edge CSV is ready, run <code>etl/ingest_all.py</code> to mount its full v7 Explorer + GNN KG automatically under Yue&apos;s access policy.
                </p>
              </div>
            </div>
          ) : (
            <iframe
              ref={v7FrameRef}
              key={`${activeView}-${role}`}
              src={`/api/workspaces/${encodeURIComponent(activeView)}/v7-app?role=${encodeURIComponent(role)}`}
              style={{ flex: 1, width: '100%', height: '100%', border: 'none', background: '#ffffff' }}
              title={`Workspace ${activeView} v7`}
            />
          )}
          {crossResult && (
            <aside className="right-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0 }}>One-Way Public Reference Hits</h3>
                <button className="btn" onClick={() => setCrossResult(null)}>✕</button>
              </div>
              <div style={{ fontSize: 11.5, color: '#6b7378' }}>
                Source: <b>{crossResult.source_label}</b> ({crossResult.n_input} genes · {crossResult.query_ms}ms)
              </div>
              <div className="card">
                <h4>GOLDEN-GNN Human PAGs ({crossResult.pags.length})</h4>
                {crossResult.pags.slice(0, 10).map((p: any) => (
                  <div key={p.pag_id} className="hit-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <span><b>{p.pag_id}</b> · {(p.name || '').slice(0, 30)}</span>
                      <span className="sr-pill">{p.overlap}g (J={p.jaccard})</span>
                    </div>
                    <div style={{ fontSize: 10, color: '#6b7378', marginTop: 2, fontFamily: 'ui-monospace, monospace' }}>
                      {p.hit_genes_list.slice(0, 10).join(', ')}
                    </div>
                    <div className="btn-row" style={{ marginTop: 4 }}>
                      {p.graphs_list[0] && (
                        <button className="btn primary" onClick={() => {
                          setActiveView('reference');
                          setSelectedRefId(p.graphs_list[0]);
                          setTimeout(() => loadRefGraph(p.pag_id), 100);
                        }}>
                          Open in {p.graphs_list[0].replace('085_', '')} ↗
                        </button>
                      )}
                      <a className="btn pager" href={p.pager_url} target="_blank" rel="noreferrer">PAGER3 ↗</a>
                    </div>
                  </div>
                ))}
              </div>
            </aside>
          )}
        </div>
      ) : (
      <div className="workspace-body">
        <aside className="left-panel">
          {activeView === 'reference' ? (
            <>
              <div className="card">
                <h4>RummaGEO Domain · GOLDEN-GNN</h4>
                <label className="field-lbl">Biological Super-PAG / Pair KG</label>
                <select className="ctrl-select" value={selectedRefId} onChange={(e) => setSelectedRefId(e.target.value)}>
                  {refGraphs.map((g) => (
                    <option key={g.graph_id} value={g.graph_id}>
                      [{g.kind.toUpperCase()}] {g.title} ({g.n_nodes}n · was {g.orig_html_mb} MB)
                    </option>
                  ))}
                </select>
                <div className="btn-row" style={{ marginTop: 6 }}>
                  <button className="btn" onClick={() => setSelectedRefId('085_GNN_L3_BETA_L2')}>Neural/Glial (A3)</button>
                  <button className="btn" onClick={() => setSelectedRefId('pubmedbert_gnn_085_L9')}>T/NK Immune (A9)</button>
                  <button className="btn" onClick={() => setSelectedRefId('pubmedbert_gnn_085_L4')}>Leukemia (A4)</button>
                  <button className="btn" onClick={() => setSelectedRefId('085_GNN_L1_BETA_L4')}>Breast Cancer (A1)</button>
                </div>
                <div className="stat-grid">
                  <div className="stat-box">Total DB Edges<b>{(activeGraphStats.totalEdges || 0).toLocaleString()}</b></div>
                  <div className="stat-box">Rendered Now<b>{activeGraphStats.renderedEdges || 0}</b></div>
                  <div className="stat-box">PAG Nodes<b>{activeGraphStats.nodes || 0}</b></div>
                  <div className="stat-box">Orig HTML<b>{activeGraphStats.origMb || 0} MB</b></div>
                </div>
              </div>

              <div className="card">
                <h4>On-Demand Edge Filters</h4>
                <label className="chk"><input type="checkbox" checked={chGene} onChange={(e) => setChGene(e.target.checked)} /> m-type / Gene Overlap</label>
                <label className="chk"><input type="checkbox" checked={chPubmed} onChange={(e) => setChPubmed(e.target.checked)} /> PubMed Co-Study</label>
                <label className="chk"><input type="checkbox" checked={chGo} onChange={(e) => setChGo(e.target.checked)} /> Shared GO-BP (conjunctive)</label>

                <label className="field-lbl">GO-BP Filter Mode</label>
                <select className="ctrl-select" value={refMode} onChange={(e) => setRefMode(e.target.value as any)}>
                  <option value="top_k">Top-K Greedy (k_node, k_term)</option>
                  <option value="threshold">-log10(conj adj-p) Threshold</option>
                </select>

                {refMode === 'top_k' ? (
                  <>
                    <label className="field-lbl">Top-K GO Edges: {refTopk}</label>
                    <input className="ctrl-input" type="range" min={0} max={400} step={20} value={refTopk} onChange={(e) => setRefTopk(Number(e.target.value))} />
                    <label className="field-lbl">k_node / k_term</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input className="ctrl-input" type="number" min={1} max={30} value={refKnode} onChange={(e) => setRefKnode(Number(e.target.value))} />
                      <input className="ctrl-input" type="number" min={1} max={50} value={refKterm} onChange={(e) => setRefKterm(Number(e.target.value))} />
                    </div>
                  </>
                ) : (
                  <>
                    <label className="field-lbl">Min -log10(conj adj-p)</label>
                    <input className="ctrl-input" type="number" step={0.5} min={1.3} value={refThr} onChange={(e) => setRefThr(Number(e.target.value))} />
                  </>
                )}

                <label className="field-lbl">Region / Direction Filter</label>
                <select className="ctrl-select" value={refRegion} onChange={(e) => setRefRegion(e.target.value)}>
                  <option value="all">All Nodes</option>
                  <option value="overlap">Overlap (GNN ∩ β)</option>
                  <option value="gnn_only">GNN-only</option>
                  <option value="structure_only">GNN-β only</option>
                  <option value="higher_in_A">Up (higher_in_A)</option>
                  <option value="lower_in_A">Down (lower_in_A)</option>
                </select>

                <label className="chk" style={{ marginTop: 8 }}>
                  <input type="checkbox" checked={frozen} onChange={(e) => setFrozen(e.target.checked)} /> Freeze Layout Physics
                </label>

                <div className="btn-row">
                  <button className="btn primary" onClick={() => loadRefGraph()}>Apply Query</button>
                  <button className="btn" onClick={saveLayout}><Save size={12} /> Save</button>
                  <a className="btn" href={`/api/ref/graphs/${encodeURIComponent(selectedRefId)}/export.graphml?topk=${refTopk}`} target="_blank" rel="noreferrer">
                    <Download size={12} /> GraphML
                  </a>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="card">
                <h4>Private Workspace (Isolated)</h4>
                <div style={{ fontSize: 12, fontWeight: 700 }}>{activeWsMeta?.name}</div>
                <div style={{ fontSize: 11, color: '#6b7378', margin: '2px 0 6px' }}>{activeWsMeta?.subtitle}</div>
                <span className="pill priv"><Shield size={10} style={{ verticalAlign: -1 }} /> Owner: {activeWsMeta?.owner_label}</span>
                <div className="stat-grid">
                  <div className="stat-box">ORA Terms<b>{activeGraphStats.terms || 0}</b></div>
                  <div className="stat-box">Genes<b>{(activeWsMeta?.n_genes || 0).toLocaleString()}</b></div>
                  <div className="stat-box">m-type Shown<b>{activeGraphStats.mEdges || 0}</b></div>
                  <div className="stat-box">r-type Shown<b>{activeGraphStats.rEdges || 0}</b></div>
                </div>
              </div>

              <div className="card">
                <h4>Single-Cell Controls (A1–A6)</h4>
                <label className="field-lbl">Super-PAG Grouping</label>
                <select className="ctrl-select" value={wsGrouping} onChange={(e) => setWsGrouping(e.target.value)}>
                  {Object.entries(activeWsMeta?.config.groupings || {}).map(([k, v]) => (
                    <option key={k} value={k}>{v.label || k}</option>
                  ))}
                </select>

                <label className="field-lbl">Cell Class / Condition (A1 dashed)</label>
                <select className="ctrl-select" value={wsUnit} onChange={(e) => setWsUnit(e.target.value)}>
                  <option value="all">All Units</option>
                  {(activeWsMeta?.config.units || []).map((u) => <option key={u} value={u}>{u}</option>)}
                </select>

                <label className="field-lbl">r-type Network Layer</label>
                <select className="ctrl-select" value={wsLayer} onChange={(e) => setWsLayer(e.target.value)}>
                  {(activeWsMeta?.config.net_layers || ['full']).map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
                </select>

                <label className="chk" style={{ marginTop: 6 }}><input type="checkbox" checked={wsShowM} onChange={(e) => setWsShowM(e.target.checked)} /> m-type (Gene Overlap)</label>
                <label className="field-lbl">Min Jaccard / Min Shared (A5)</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input className="ctrl-input" type="number" step={0.05} min={0} max={1} value={wsMinJ} onChange={(e) => setWsMinJ(Number(e.target.value))} />
                  <input className="ctrl-input" type="number" step={1} min={1} max={50} value={wsMinSh} onChange={(e) => setWsMinSh(Number(e.target.value))} />
                </div>

                <label className="chk" style={{ marginTop: 6 }}><input type="checkbox" checked={wsShowR} onChange={(e) => setWsShowR(e.target.checked)} /> r-type (Directed OmniPath)</label>
                <label className="chk"><input type="checkbox" checked={wsRobust} onChange={(e) => setWsRobust(e.target.checked)} /> Robust edges only</label>
                <label className="field-lbl">Top-R Directed Edges: {wsTopR}</label>
                <input className="ctrl-input" type="range" min={0} max={500} step={20} value={wsTopR} onChange={(e) => setWsTopR(Number(e.target.value))} />

                <label className="field-lbl">Gene Highlight (A3)</label>
                <input className="ctrl-input" value={wsGeneQ} onChange={(e) => setWsGeneQ(e.target.value)} placeholder="e.g. Apoe, Jun, Fos" />
                <label className="chk"><input type="checkbox" checked={wsDegOnly} onChange={(e) => setWsDegOnly(e.target.checked)} /> DEG hits only</label>

                <div className="btn-row">
                  <button className="btn primary" onClick={() => loadWorkspaceGraph(activeView)}>Apply Query</button>
                  <button className="btn" onClick={saveLayout}><Save size={12} /> Save</button>
                </div>
              </div>
            </>
          )}
        </aside>

        <main className="canvas-area">
          <GraphCanvas
            ref={canvasRef}
            nodes={visNodes}
            edges={visEdges}
            hasSavedPositions={hasSavedPos}
            frozen={frozen}
            onSelectNode={(id) => {
              if (activeView === 'reference') inspectPag(String(id));
              else inspectTerm(activeView, Number(id));
            }}
            onSelectEdge={(e) => {
              if (activeView === 'reference') inspectRefEdge(e);
            }}
          />
          <div className="canvas-status">{statusMsg}</div>
        </main>

        <aside className="right-panel">
          {inspectorMode === 'empty' && (
            <div className="card">
              <h4>Inspector — Clean Multi-Tenant Architecture</h4>
              <p style={{ fontSize: 12, color: '#475569', margin: '6px 0' }}>
                <b>Public Reference Layer (PAGER3 + GOLDEN-GNN):</b> Click any PAG node to inspect or expand neighbors; click any teal <b>Shared GO-BP</b> edge to compute on-demand <b>Leading Genes (PAG_A ∩ PAG_B ∩ GO_BP)</b> and render an interactive <b>Gene × GO-BP Heatmap</b>.
              </p>
              <p style={{ fontSize: 12, color: '#475569', margin: '6px 0' }}>
                <b>Private Workspaces (iNKT / AMIN Brain):</b> Strictly isolated by role (try switching roles in the top bar!). Click any term to run a <b>One-Way Reference Lookup</b> into GOLDEN-GNN + PAGER3 without leaking private data.
              </p>
            </div>
          )}

          {inspectorMode === 'pag' && inspectorData && (
            <>
              <div className="card">
                <h4>Public Reference PAG · {inspectorData.query_ms} ms</h4>
                <h3>{inspectorData.pag_id}</h3>
                <div style={{ fontSize: 12, color: '#475569', marginTop: 3 }}>{inspectorData.name}</div>
                <div className="pill-row">
                  <span className={`pill ${inspectorData.corrected_direction === 'higher_in_A' ? 'up' : 'dn'}`}>
                    {inspectorData.corrected_direction || inspectorData.pager_direction}
                  </span>
                  <span className="pill">GSE: {inspectorData.gse_ids || 'N/A'}</span>
                  <span className="pill">{inspectorData.gene_count} genes</span>
                </div>
                <div className="btn-row">
                  <button className="btn primary" onClick={() => expandPagNeighbors(inspectorData.pag_id)}>+ Expand Neighbours</button>
                  <a className="btn pager" href={inspectorData.pager_url} target="_blank" rel="noreferrer">View in PAGER3 ↗</a>
                </div>
                {inspectorData.geo_title && <p style={{ fontSize: 11.5, marginTop: 8 }}><b>Study:</b> {inspectorData.geo_title}</p>}
                {inspectorData.description && <p style={{ fontSize: 11, color: '#6b7378' }}>{inspectorData.description}</p>}
              </div>
              <div className="card">
                <h4>Member Genes (first {inspectorData.genes_preview.length} of {inspectorData.gene_count})</h4>
                <div className="chips">
                  {inspectorData.genes_preview.map((g: string) => (
                    <span key={g} className="chip" onClick={() => setSearchQ(g)}>{g}</span>
                  ))}
                </div>
              </div>
            </>
          )}

          {inspectorMode === 'edge' && inspectorData && (
            <>
              <div className="card">
                <h4>On-Demand Edge Gene Evidence · {inspectorData.query_ms} ms</h4>
                <h3>{inspectorData.edge.source_pag} ↔ {inspectorData.edge.target_pag}</h3>
                <div style={{ fontSize: 11.5, color: '#475569', marginTop: 4 }}>
                  <b>A:</b> {inspectorData.pag_a.name} ({inspectorData.n_genes_a}g)<br />
                  <b>B:</b> {inspectorData.pag_b.name} ({inspectorData.n_genes_b}g)
                </div>
                <div className="pill-row">
                  <span className="pill">{inspectorData.edge.edge_type}</span>
                  <span className="pill">A ∩ B = {inspectorData.n_shared_ab}g</span>
                  {inspectorData.edge.go_count && <span className="pill">{inspectorData.edge.go_count} GO-BP</span>}
                </div>
                <div className="btn-row">
                  <button className="btn" onClick={downloadLeadingCsv}><Download size={12} /> Leading Genes CSV</button>
                  <a className="btn pager" href="https://discovery.informatics.uab.edu/PAGER/index.php/search/advanced" target="_blank" rel="noreferrer">PAGER3 Analyze ↗</a>
                </div>
              </div>

              {inspectorData.heatmap && (
                <div className="card">
                  <h4>Gene × GO-BP Heatmap ({inspectorData.heatmap.terms.length} × {inspectorData.heatmap.genes.length})</h4>
                  <HeatmapSvg
                    terms={inspectorData.heatmap.terms}
                    genes={inspectorData.heatmap.genes}
                    matrix={inspectorData.heatmap.matrix}
                    srcLabel={inspectorData.edge.source_pag}
                    tgtLabel={inspectorData.edge.target_pag}
                  />
                </div>
              )}

              {inspectorData.go_breakdown?.length > 0 && (
                <div className="card">
                  <h4>Shared GO-BP Leading Genes (A ∩ B ∩ BP)</h4>
                  {inspectorData.go_breakdown.slice(0, 10).map((b: any) => (
                    <div key={b.go_id} style={{ borderBottom: '1px solid #e2e8f0', padding: '5px 0', fontSize: 11.5 }}>
                      <b>{b.label}</b> <span style={{ color: '#047857' }}>p={Number(b.conj_adjp).toExponential(1)}</span>
                      <div className="chips" style={{ marginTop: 3 }}>
                        {b.leading_both.length ? b.leading_both.slice(0, 16).map((g: string) => (
                          <span key={g} className="chip lead" onClick={() => setSearchQ(g)}>{g}</span>
                        )) : <span style={{ color: '#6b7378', fontSize: 10.5 }}>Pathway convergence (A={b.in_a_only.length}g, B={b.in_b_only.length}g)</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {inspectorMode === 'term' && inspectorData && (
            <>
              <div className="card">
                <h4>Private Workspace Term · {inspectorData.query_ms} ms</h4>
                <h3>{inspectorData.term_name}</h3>
                <div className="pill-row">
                  <span className="pill">{inspectorData.term_id}</span>
                  <span className="pill">{inspectorData.src}</span>
                  <span className="pill">Unit: {inspectorData.best_unit}</span>
                  <span className="pill">{inspectorData.n_genes} genes</span>
                </div>
                <div className="btn-row">
                  <button
                    className="btn primary"
                    onClick={() => mapTermToPublicReference(inspectorData.stats.genes || [], `${inspectorData.workspace_id} · ${inspectorData.term_name}`)}
                  >
                    <Sparkles size={12} /> Lookup in Public Reference (GOLDEN + PAGER3)
                  </button>
                  <a
                    className="btn pager"
                    href={`https://discovery.informatics.uab.edu/PAGER/index.php/search/basic/${encodeURIComponent(inspectorData.term_name)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    PAGER3 ↗
                  </a>
                </div>
              </div>

              {crossResult && (
                <div className="card">
                  <h4>One-Way Reference Hits ({crossResult.pags.length} Human PAGs · {crossResult.query_ms}ms)</h4>
                  {crossResult.pags.slice(0, 6).map((p: any) => (
                    <div key={p.pag_id} className="hit-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                        <span><b>{p.pag_id}</b> · {(p.name || '').slice(0, 30)}</span>
                        <span className="sr-pill">{p.overlap}g (J={p.jaccard})</span>
                      </div>
                      <div style={{ fontSize: 10, color: '#6b7378', marginTop: 2, fontFamily: 'ui-monospace, monospace' }}>
                        {p.hit_genes_list.slice(0, 10).join(', ')}
                      </div>
                      <div className="btn-row" style={{ marginTop: 4 }}>
                        {p.graphs_list[0] && (
                          <button className="btn primary" onClick={() => {
                            setActiveView('reference');
                            setSelectedRefId(p.graphs_list[0]);
                            setTimeout(() => loadRefGraph(p.pag_id), 80);
                          }}>
                            Open in {p.graphs_list[0].replace('085_', '')} ↗
                          </button>
                        )}
                        <a className="btn pager" href={p.pager_url} target="_blank" rel="noreferrer">PAGER3 ↗</a>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="card">
                <h4>Term Genes ({(inspectorData.stats.genes || []).length})</h4>
                <div className="chips">
                  {(inspectorData.stats.genes || []).slice(0, 60).map((g: string) => (
                    <span key={g} className="chip" onClick={() => { setWsGeneQ(g); loadWorkspaceGraph(activeView); }}>{g}</span>
                  ))}
                </div>
              </div>
            </>
          )}
        </aside>
      </div>
      )}
    </div>
  );
};
