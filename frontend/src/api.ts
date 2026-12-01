export interface RoleInfo {
  id: string;
  label: string;
  is_admin: boolean;
}

export interface RefGraphMeta {
  graph_id: string;
  kind: 'pair' | 'updown';
  subset: string;
  title: string;
  n_nodes: number;
  n_edges_total: number;
  n_edges_go: number;
  orig_html_mb: number;
  summary: Record<string, any>;
}

export interface WorkspaceMeta {
  workspace_id: string;
  name: string;
  subtitle: string;
  species: string;
  owner_label: string;
  allowed_roles: string[];
  n_terms: number;
  n_m_edges: number;
  n_r_edges: number;
  n_genes: number;
  orig_html_mb: number;
  config: {
    units: string[];
    groupings: Record<string, { label: string; names: Record<string, string>; col: Record<string, string> }>;
    net_layers: string[];
    default_grouping: string;
  };
}

export async function apiFetch<T>(path: string, role: string, init?: RequestInit): Promise<{ data: T; ms: number; kb: number }> {
  const t0 = performance.now();
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Role': role,
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  if (!res.ok) {
    let msg = text;
    try { msg = JSON.parse(text).detail || text; } catch {}
    throw new Error(`HTTP ${res.status}: ${msg}`);
  }
  const ms = Math.round(performance.now() - t0);
  const kb = Number((new Blob([text]).size / 1024).toFixed(1));
  return { data: JSON.parse(text) as T, ms, kb };
}
