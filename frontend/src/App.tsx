import React, { useEffect, useState } from 'react';
import {
  apiFetch,
  BrowseInitialFilter,
  OverviewStats,
  PortalPage,
  RefGraphMeta,
  RoleInfo,
  WorkspaceMeta,
} from './api';
import { PortalNavbar } from './components/PortalNavbar';
import { AnalyzePage } from './pages/AnalyzePage';
import { BrowsePage } from './pages/BrowsePage';
import { DownloadPage } from './pages/DownloadPage';
import { ExplorerPage } from './pages/ExplorerPage';
import { HomePage } from './pages/HomePage';
import { AboutPage, ContributePage, FaqPage } from './pages/InfoPages';

export const App: React.FC = () => {
  const [page, setPage] = useState<PortalPage>('home');
  const [role, setRole] = useState<string>('yue_admin');
  const [roles, setRoles] = useState<RoleInfo[]>([]);
  const [refGraphs, setRefGraphs] = useState<RefGraphMeta[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceMeta[]>([]);
  const [stats, setStats] = useState<OverviewStats>({ db_size_mb: 0, pag_count: 0, ref_edge_count: 0 });

  // Cross-page navigation handoff states
  const [browseFilter, setBrowseFilter] = useState<BrowseInitialFilter | null>(null);
  const [analyzeSeed, setAnalyzeSeed] = useState<{ genesText?: string; label?: string }>({});
  const [explorerTarget, setExplorerTarget] = useState<{
    view?: string;
    graphId?: string;
    pagId?: string;
    nonce: number;
  }>({ nonce: 0 });

  useEffect(() => {
    (async () => {
      try {
        const { data } = await apiFetch<any>('/api/overview', role);
        setRoles(data.available_roles || []);
        setRefGraphs(data.ref_graphs || []);
        setWorkspaces(data.workspaces || []);
        if (data.stats) setStats(data.stats);
      } catch {
        // Keep graceful fallback when backend is offline in preview
      }
    })();
  }, [role]);

  const openGraphInExplorer = (graphId: string, pagId?: string) => {
    setExplorerTarget((prev) => ({
      view: 'reference',
      graphId,
      pagId,
      nonce: prev.nonce + 1,
    }));
    setPage('explorer');
  };

  const openWorkspaceInExplorer = (wsId: string) => {
    setExplorerTarget((prev) => ({
      view: wsId,
      graphId: undefined,
      pagId: undefined,
      nonce: prev.nonce + 1,
    }));
    setPage('explorer');
  };

  const browseWithFilter = (filter: BrowseInitialFilter) => {
    setBrowseFilter({ ...filter });
    setPage('browse');
  };

  const analyzeWithGenes = (genesText: string, label?: string) => {
    setAnalyzeSeed({ genesText, label });
    setPage('analyze');
  };

  if (page === 'explorer') {
    return (
      <ExplorerPage
        page={page}
        onNavigate={setPage}
        role={role}
        roles={roles}
        onRoleChange={setRole}
        refGraphs={refGraphs}
        workspaces={workspaces}
        targetView={explorerTarget.view}
        targetGraphId={explorerTarget.graphId}
        targetPagId={explorerTarget.pagId}
        targetNonce={explorerTarget.nonce}
      />
    );
  }

  return (
    <div className="portal-shell">
      <PortalNavbar
        page={page}
        onNavigate={setPage}
        role={role}
        roles={roles}
        onRoleChange={setRole}
      />

      {page === 'home' && (
        <HomePage
          role={role}
          stats={stats}
          refGraphs={refGraphs}
          workspaces={workspaces}
          onNavigate={setPage}
          onBrowseWithFilter={browseWithFilter}
          onAnalyzeWithGenes={analyzeWithGenes}
          onOpenGraphInExplorer={openGraphInExplorer}
          onOpenWorkspaceInExplorer={openWorkspaceInExplorer}
        />
      )}

      {page === 'analyze' && (
        <AnalyzePage
          role={role}
          initialGenesText={analyzeSeed.genesText}
          initialLabel={analyzeSeed.label}
          onOpenInExplorer={openGraphInExplorer}
        />
      )}

      {page === 'browse' && (
        <BrowsePage
          role={role}
          refGraphs={refGraphs}
          workspaces={workspaces}
          initialFilter={browseFilter}
          onOpenGraphInExplorer={openGraphInExplorer}
          onOpenWorkspaceInExplorer={openWorkspaceInExplorer}
        />
      )}

      {page === 'download' && <DownloadPage refGraphs={refGraphs} />}
      {page === 'contribute' && <ContributePage />}
      {page === 'faq' && <FaqPage />}
      {page === 'about' && <AboutPage />}
    </div>
  );
};
