import React, { useState } from 'react';
import { Check, Code2, Copy, Download, ExternalLink, FileDown } from 'lucide-react';
import { RefGraphMeta } from '../api';

interface Props {
  refGraphs: RefGraphMeta[];
}

export const DownloadPage: React.FC<Props> = ({ refGraphs }) => {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const snippets = [
    {
      title: '1. Query Public Reference Subgraph (Top-K Greedy GO-BP)',
      code: `curl -s "http://127.0.0.1:8000/api/ref/graphs/085_GNN_L1_BETA_L4/subgraph?mode=top_k&topk=100" | jq '.nodes | length'`,
    },
    {
      title: '2. Map a Gene List to Human PAGs (One-Way Reference Lookup)',
      code: `curl -s -X POST "http://127.0.0.1:8000/api/cross/to-reference" \\
  -H "Content-Type: application/json" \\
  -d '{"genes": ["APOE", "TREM2", "JUN", "FOS"], "source_label": "api_demo"}' | jq '.pags[:3]'`,
    },
    {
      title: '3. Export Filtered Super-PAG Knowledge Graph as GraphML (Cytoscape / Gephi)',
      code: `curl -s "http://127.0.0.1:8000/api/ref/graphs/085_GNN_L3_BETA_L2/export.graphml?topk=150" -o neural_glial.graphml`,
    },
  ];

  const copySnippet = (idx: number, code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1600);
  };

  return (
    <div className="portal-scroll">
      <div className="portal-container">
        <div className="page-header">
          <div>
            <h1><Download size={22} color="#137d8a" /> Download &amp; API Access</h1>
            <p>
              Export Knowledge Graph subgraphs directly in GraphML format for Cytoscape / Gephi, or integrate PAGER-KG
              into bioinformatics pipelines via FastAPI REST endpoints.
            </p>
          </div>
          <div className="btn-row" style={{ marginTop: 0 }}>
            <a className="btn primary" href="/docs" target="_blank" rel="noreferrer">
              OpenAPI Swagger (/docs) <ExternalLink size={12} />
            </a>
            <a className="btn" href="/api/health" target="_blank" rel="noreferrer">
              API Health JSON <ExternalLink size={12} />
            </a>
          </div>
        </div>

        <section className="portal-section">
          <div className="portal-panel">
            <div className="panel-head">
              <div>
                <h2>Super-PAG GraphML Exports</h2>
                <p>On-demand server-generated GraphML exports (includes PAG node attributes and top shared GO-BP / m-type edges)</p>
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Graph ID</th>
                    <th>Biological Theme</th>
                    <th>Kind</th>
                    <th>PAGs</th>
                    <th>Total Edges</th>
                    <th>Export</th>
                  </tr>
                </thead>
                <tbody>
                  {refGraphs.map((g) => (
                    <tr key={g.graph_id}>
                      <td><code className="pag-id-code">{g.graph_id}</code></td>
                      <td><b>{g.title}</b></td>
                      <td><span className="sr-pill">{g.kind.toUpperCase()}</span></td>
                      <td>{g.n_nodes}</td>
                      <td>{g.n_edges_total.toLocaleString()}</td>
                      <td>
                        <div className="btn-row" style={{ marginTop: 0 }}>
                          <a
                            className="btn primary"
                            href={`/api/ref/graphs/${encodeURIComponent(g.graph_id)}/export.graphml?topk=150`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <FileDown size={12} /> Top-150 GraphML
                          </a>
                          <a
                            className="btn"
                            href={`/api/ref/graphs/${encodeURIComponent(g.graph_id)}/export.graphml?topk=400`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Top-400
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="portal-section">
          <div className="portal-panel">
            <div className="panel-head">
              <div>
                <h2><Code2 size={16} style={{ verticalAlign: -2 }} /> Programmatic REST API Quickstart</h2>
                <p>All public endpoints support JSON + GZip compression; private workspace endpoints require the <code>X-Role</code> header.</p>
              </div>
            </div>
            <div className="snippet-list">
              {snippets.map((s, idx) => (
                <div key={s.title} className="snippet-card">
                  <div className="snippet-head">
                    <span>{s.title}</span>
                    <button className="btn" onClick={() => copySnippet(idx, s.code)}>
                      {copiedIdx === idx ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy</>}
                    </button>
                  </div>
                  <pre className="code-block">{s.code}</pre>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
