import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Database,
  ExternalLink,
  Layers,
  Lock,
  Pin,
  PinOff,
  Search,
  X,
} from 'lucide-react';
import { PortalPage, RoleInfo, WorkspaceMeta } from '../api';
import { PORTAL_NAV_ITEMS } from './PortalNavbar';

interface Props {
  page: PortalPage;
  onNavigate: (page: PortalPage) => void;
  role: string;
  roles: RoleInfo[];
  onRoleChange: (role: string) => void;
  activeView: string;
  activeViewLabel: string;
  workspaces: WorkspaceMeta[];
  onSelectReference: () => void;
  onSelectWorkspace: (ws: WorkspaceMeta) => void;
  searchQ: string;
  onSearchQChange: (q: string) => void;
  searchRes: any;
  onCloseSearch: () => void;
  onSelectRefSearchHit: (pag: any) => void;
  onSelectWsSearchHit: (wsId: string, hit: any) => void;
  showKey: boolean;
  onToggleKey: () => void;
  telemetry: string;
}

export const ExplorerHoverHeader: React.FC<Props> = ({
  page,
  onNavigate,
  role,
  roles,
  onRoleChange,
  activeView,
  activeViewLabel,
  workspaces,
  onSelectReference,
  onSelectWorkspace,
  searchQ,
  onSearchQChange,
  searchRes,
  onCloseSearch,
  onSelectRefSearchHit,
  onSelectWsSearchHit,
  showKey,
  onToggleKey,
  telemetry,
}) => {
  const [open, setOpen] = useState<boolean>(false);
  const [pinned, setPinned] = useState<boolean>(false);
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const closeTimerRef = useRef<number | null>(null);

  const currentRoleLabel = roles.find((r) => r.id === role)?.label || role;

  const cancelClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openDrawer = () => {
    cancelClose();
    setOpen(true);
  };

  const scheduleClose = () => {
    if (pinned || searchFocused || searchRes) return;
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 280);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open && !pinned) {
        setOpen(false);
        onCloseSearch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      cancelClose();
    };
  }, [open, pinned, onCloseSearch]);

  const isVisible = open || pinned;

  return (
    <>
      {/* Top-edge invisible hover trigger strip */}
      {!isVisible && (
        <div
          className="exp-hover-hotspot"
          onMouseEnter={openDrawer}
          aria-hidden="true"
        />
      )}

      {/* Minimal centered pull-down handle when collapsed */}
      {!isVisible && (
        <button
          type="button"
          className="exp-pull-handle"
          onMouseEnter={openDrawer}
          onClick={openDrawer}
          title="Hover or click to expand PAGER-KG navigation & domain menu"
          aria-expanded={false}
        >
          <ChevronDown size={14} className="exp-pull-chev" />
          <span className="exp-pull-brand">PAGER-KG</span>
          <span className="exp-pull-sep">·</span>
          <span className="exp-pull-view">{activeViewLabel}</span>
          <span className="exp-pull-role">{currentRoleLabel}</span>
        </button>
      )}

      {/* Floating auto-hide / pinnable 2-row Explorer Drawer */}
      <div
        className={`exp-drawer ${isVisible ? 'open' : ''} ${pinned ? 'pinned' : ''}`}
        onMouseEnter={openDrawer}
        onMouseLeave={scheduleClose}
      >
        {/* Row 1: Portal navigation + Role + Pin/Close */}
        <div className="exp-drawer-row top">
          <button className="brand-btn" onClick={() => onNavigate('home')} title="Return to PAGER-KG Home">
            <Database size={16} color="#137d8a" />
            <span className="brand-title">PAGER-KG</span>
            <span className="brand-badge">v2</span>
          </button>

          <nav className="exp-portal-links" aria-label="Portal Pages">
            {PORTAL_NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                className={`exp-portal-link ${page === item.id ? 'active' : ''}`}
                onClick={() => onNavigate(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="exp-drawer-actions">
            <select
              className="role-select"
              value={role}
              onChange={(e) => onRoleChange(e.target.value)}
              title="Simulate Multi-Tenant Workspace Access Control"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>

            <button
              type="button"
              className={`btn ${pinned ? 'active' : ''}`}
              onClick={() => {
                const next = !pinned;
                setPinned(next);
                if (next) setOpen(true);
              }}
              title={pinned ? 'Unpin header (auto-hide for maximum canvas)' : 'Pin header open'}
            >
              {pinned ? <PinOff size={12} /> : <Pin size={12} />}
              {pinned ? 'Unpin' : 'Pin'}
            </button>

            <button
              type="button"
              className="btn"
              onClick={() => {
                setPinned(false);
                setOpen(false);
              }}
              title="Collapse header for full-screen canvas"
            >
              <ChevronUp size={13} /> Hide
            </button>
          </div>
        </div>

        {/* Row 2: Domain Switcher + Role-Scoped Search + Visual Key + PAGER3 + Telemetry */}
        <div className="exp-drawer-row bottom">
          <nav className="nav-tabs" aria-label="Knowledge Graph Domains">
            {(role === 'yue_admin' || role === 'public_guest') && (
              <button
                className={`nav-tab ${activeView === 'reference' ? 'active' : ''}`}
                onClick={onSelectReference}
              >
                <Layers size={13} /> RummaGEO (GOLDEN-GNN)
              </button>
            )}
            {workspaces.map((ws) => (
              <button
                key={ws.workspace_id}
                className={`nav-tab priv ${activeView === ws.workspace_id ? 'active' : ''}`}
                onClick={() => onSelectWorkspace(ws)}
              >
                <Lock size={12} /> {ws.name}
              </button>
            ))}
          </nav>

          <div className="search-box">
            <Search size={13} className="search-icon" />
            <input
              value={searchQ}
              onChange={(e) => onSearchQChange(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              placeholder="Role-scoped search (JUN, APOE, GEX...)..."
            />
            {searchQ && (
              <button
                type="button"
                className="search-clear"
                onClick={onCloseSearch}
                aria-label="Clear search"
              >
                <X size={12} />
              </button>
            )}

            {searchRes && (
              <div className="search-drop">
                <div style={{ fontSize: 10.5, color: '#6b7378', display: 'flex', justifyContent: 'space-between', padding: '0 4px' }}>
                  <span>Scoped to role: <b>{role}</b> ({searchRes.query_ms}ms)</span>
                  <span style={{ cursor: 'pointer', color: '#137d8a' }} onClick={onCloseSearch}>Close</span>
                </div>
                <div className="sr-sec">Public Reference · PAGER3</div>
                <a href={searchRes.pager.search_url} target="_blank" rel="noreferrer" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div className="sr-row">
                    <span>Search &quot;{searchRes.query}&quot; on PAGER3 ↗</span>
                    <span className="sr-pill">PAGER3</span>
                  </div>
                </a>
                {searchRes.ref_pags.length > 0 && (
                  <>
                    <div className="sr-sec">Public Reference · GOLDEN-GNN ({searchRes.ref_pags.length})</div>
                    {searchRes.ref_pags.slice(0, 5).map((p: any) => (
                      <div key={p.pag_id} className="sr-row" onClick={() => onSelectRefSearchHit(p)}>
                        <span><b>{p.pag_id}</b> · {(p.name || '').slice(0, 30)}</span>
                        <span className="sr-pill">{p.match_via}</span>
                      </div>
                    ))}
                  </>
                )}
                {Object.entries(searchRes.workspace_hits || {}).map(([wsId, obj]: any) => (
                  <React.Fragment key={wsId}>
                    <div className="sr-sec">Private Workspace · {obj.workspace_name}</div>
                    {obj.hits.slice(0, 4).map((h: any) => (
                      <div key={`${wsId}-${h.term_idx}`} className="sr-row" onClick={() => onSelectWsSearchHit(wsId, h)}>
                        <span>{h.term_name}</span>
                        <span className="sr-pill">{h.best_unit} · {h.match_via}</span>
                      </div>
                    ))}
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          {activeView === 'reference' && (
            <button className={`btn ${showKey ? 'active' : ''}`} onClick={onToggleKey}>
              Visual Key
            </button>
          )}
          <a className="btn pager" href="https://discovery.informatics.uab.edu/PAGER/" target="_blank" rel="noreferrer">
            PAGER3 <ExternalLink size={12} />
          </a>
          <div className="telemetry">{telemetry}</div>
        </div>
      </div>
    </>
  );
};
