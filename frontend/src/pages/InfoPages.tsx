import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  ExternalLink,
  HelpCircle,
  Info,
  Shield,
  Upload,
} from 'lucide-react';

export const ContributePage: React.FC = () => {
  const [wsName, setWsName] = useState('');
  const [species, setSpecies] = useState('Homo sapiens');
  const [contact, setContact] = useState('');
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="portal-scroll">
      <div className="portal-container">
        <div className="page-header">
          <div>
            <h1><Upload size={22} color="#137d8a" /> Contribute Data or Workspace</h1>
            <p>
              Onboard a new public PAG collection or a strictly role-isolated private single-cell Super-PAG workspace
              onto the shared PAGER3 knowledge backbone.
            </p>
          </div>
        </div>

        <div className="two-col">
          <div className="portal-panel">
            <h2 style={{ marginTop: 0 }}>Onboarding Checklist</h2>
            <ol className="step-list">
              <li>
                <b>Prepare Gene-Set / ORA Input</b> — Provide standard gene symbols (GMT / CSV) or v7 Single-Cell
                Explorer JSON (<code>ws_term</code>, <code>ws_edge</code>, <code>ws_gene_term</code>).
              </li>
              <li>
                <b>Configure Multi-Tenant Access Policy</b> — Define allowed role IDs in <code>allowed_roles_json</code>{' '}
                (enforced via FastAPI RBAC &amp; PostgreSQL Row-Level Security with HTTP 403 across tenants).
              </li>
              <li>
                <b>Run ETL Ingestion</b> — Execute <code>etl/ingest_all.py</code> to index nodes, OmniPath r-type
                layers, and gene overlaps into SQLite/PostgreSQL.
              </li>
              <li>
                <b>Verify One-Way Reference Lookup</b> — Collaborators can query public GOLDEN-GNN + PAGER3 PAGs from
                any private term without exposing private datasets.
              </li>
            </ol>
          </div>

          <div className="portal-panel">
            <h2 style={{ marginTop: 0 }}>Dataset / Workspace Request</h2>
            {submitted ? (
              <div className="success-box">
                <CheckCircle2 size={20} color="#047857" />
                <div>
                  <b>Request Drafted!</b>
                  <p style={{ margin: '4px 0 0', fontSize: 12.5 }}>
                    Your submission metadata for <b>{wsName || 'New Workspace'}</b> ({species}) has been prepared.
                    Share your dataset package with the AI.pharm Lab maintainer to run <code>etl/ingest_all.py</code>.
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                <label className="field-lbl">Dataset / Workspace Title</label>
                <input
                  className="ctrl-input"
                  required
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                  placeholder="e.g. Rat Drug-Tox Single-Cell v7"
                />
                <label className="field-lbl" style={{ marginTop: 8 }}>Organism / Species</label>
                <select className="ctrl-select" value={species} onChange={(e) => setSpecies(e.target.value)}>
                  <option value="Homo sapiens">Homo sapiens</option>
                  <option value="Mus musculus">Mus musculus</option>
                  <option value="Rattus norvegicus">Rattus norvegicus</option>
                </select>
                <label className="field-lbl" style={{ marginTop: 8 }}>PI / Collaborator Email</label>
                <input
                  className="ctrl-input"
                  type="email"
                  required
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="collaborator@university.edu"
                />
                <label className="field-lbl" style={{ marginTop: 8 }}>Data Description &amp; Isolation Scope</label>
                <textarea
                  className="portal-textarea"
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Describe cell classes, gene-set source (GO/KEGG/RummaGEO), and required role isolation..."
                />
                <div className="btn-row" style={{ marginTop: 12 }}>
                  <button type="submit" className="btn primary">Prepare Submission</button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const FAQ_ITEMS = [
  {
    q: 'How does PAGER-KG relate to PAGER3 (UAB)?',
    a: 'PAGER-KG builds on the PAGER3 (Pathways, Annotated-lists, and Gene signatures Electronic Repository) framework. Every Public Reference PAG links directly to its PAGER3 detail page while adding dynamic GOLDEN-GNN Knowledge Graphs, on-demand leading-gene heatmaps, and private single-cell collaborator workspaces.',
  },
  {
    q: 'What do the different edge types mean (m-type, Shared GO-BP, r-type, PubMed)?',
    a: 'm-type (slate blue) represents direct gene-set overlap / Jaccard similarity; Shared GO-BP (teal) represents conjunctive Gene Ontology Biological Process enrichment with clickable leading-gene heatmaps; r-type (red directed arrows) encodes regulatory / OmniPath signaling directionality in single-cell workspaces; PubMed Co-Study (amber dashed) links PAGs sharing publication evidence.',
  },
  {
    q: 'How does the auto-hiding top menu work in KG Explorer?',
    a: 'To give the Knowledge Graph canvas maximum screen real estate (full 100vh), the top navigation and domain switcher automatically collapse into a compact centered pull-down pill. Hover over the top edge or click the down-arrow handle to slide the full menu down without shifting the graph layout. Click Pin if you prefer keeping it locked open.',
  },
  {
    q: 'How is multi-tenant isolation enforced for private workspaces?',
    a: 'Every private workspace (such as AMIN Mouse Brain and iNKT Single-Cell) is gated by role-based access control at the FastAPI API layer (returning HTTP 403 Forbidden across tenants). One-Way Reference Lookup lets private workspace users query Public Reference PAGs without ever exposing private data.',
  },
  {
    q: 'Why replace legacy static HTML files with dynamic subgraph queries?',
    a: 'Static KG HTML dumps reached 486 MB per cluster pair (8.5 GB total) and could not include gene-level intersection evidence. On-demand SQLite/PostgreSQL queries shrink payloads by 1,500×–3,900× while computing PAG_A ∩ PAG_B ∩ GO_BP leading genes in ~3 ms.',
  },
];

export const FaqPage: React.FC = () => {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  return (
    <div className="portal-scroll">
      <div className="portal-container">
        <div className="page-header">
          <div>
            <h1><HelpCircle size={22} color="#137d8a" /> Frequently Asked Questions</h1>
            <p>Quick answers on Knowledge Graph semantics, PAGER3 integration, and multi-tenant isolation.</p>
          </div>
        </div>

        <div className="faq-list">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={item.q} className={`faq-item ${isOpen ? 'open' : ''}`}>
                <button
                  type="button"
                  className="faq-trigger"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                >
                  <span>{item.q}</span>
                  {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
                {isOpen && <div className="faq-body">{item.a}</div>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const AboutPage: React.FC = () => (
  <div className="portal-scroll">
    <div className="portal-container">
      <div className="page-header">
        <div>
          <h1><Info size={22} color="#137d8a" /> About PAGER-KG</h1>
          <p>A modular, multi-tenant Dynamic Knowledge Graph &amp; Super-PAG Web Platform.</p>
        </div>
      </div>

      <div className="two-col">
        <div className="portal-panel">
          <h2 style={{ marginTop: 0 }}><Database size={16} color="#137d8a" style={{ verticalAlign: -2 }} /> Platform Mission</h2>
          <p style={{ fontSize: 13.5, lineHeight: 1.65, color: '#334155' }}>
            <b>PAGER-KG</b> unifies the public <b>PAGER3</b> pathway/annotated-list/gene-signature repository with
            <b> GOLDEN-GNN (RummaGEO)</b> human Super-PAG networks and strictly isolated single-cell collaborator
            workspaces. Built with FastAPI, SQLite/PostgreSQL 16, and React + TypeScript, it delivers millisecond
            subgraph filtering and on-demand gene-level biological evidence.
          </p>
          <div className="btn-row" style={{ marginTop: 14 }}>
            <a className="btn pager" href="https://discovery.informatics.uab.edu/PAGER/" target="_blank" rel="noreferrer">
              Visit PAGER3 Portal <ExternalLink size={12} />
            </a>
            <a className="btn" href="/docs" target="_blank" rel="noreferrer">
              API Documentation <ExternalLink size={12} />
            </a>
          </div>
        </div>

        <div className="portal-panel">
          <h2 style={{ marginTop: 0 }}><Shield size={16} color="#137d8a" style={{ verticalAlign: -2 }} /> Research Labs &amp; Governance</h2>
          <ul className="step-list" style={{ paddingLeft: 18 }}>
            <li>
              <b>AI.pharm Lab</b> — Auburn University (Dynamic KG Platform, GOLDEN-GNN, Multi-Tenant Single-Cell
              Workspaces).
            </li>
            <li>
              <b>AI.MED Lab</b> — Informatics Institute, University of Alabama at Birmingham (PAGER3 Repository &amp;
              PAG Knowledge Backbone).
            </li>
            <li>
              <b>Security &amp; Isolation</b> — Strict per-role access control across private domains with one-way public
              reference lookup.
            </li>
          </ul>
        </div>
      </div>
    </div>
  </div>
);
