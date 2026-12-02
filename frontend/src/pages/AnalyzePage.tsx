import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, FlaskConical, Network, Sparkles } from 'lucide-react';
import { apiFetch } from '../api';

interface Props {
  role: string;
  initialGenesText?: string;
  initialLabel?: string;
  onOpenInExplorer: (graphId: string, pagId?: string) => void;
}

const PRESETS: { label: string; desc: string; genes: string }[] = [
  {
    label: 'AD / Neuroinflammation',
    desc: 'Microglial activation & neurodegeneration signature',
    genes: 'APOE\nTREM2\nTYROBP\nCD68\nC1QA\nC1QB\nC1QC\nCST7\nSPP1\nITGAX\nLPL\nAIF1',
  },
  {
    label: 'iNKT / MAPK & AP-1',
    desc: 'Immediate-early T/NK transcriptional signaling',
    genes: 'JUN\nFOS\nFOSB\nJUNB\nJUND\nEGR1\nDUSP1\nNR4A1\nMAPK1\nMAPK3\nNFKBIA\nIL17A',
  },
  {
    label: 'Breast Cancer / Cell Cycle',
    desc: 'TNBC transcriptional & ECM remodeling markers',
    genes: 'BRCA1\nTP53\nCDK9\nESR1\nERBB2\nMYC\nCOL1A1\nMMP9\nMKI67\nTOP2A\nCCNB1\nKRAS',
  },
];

export const AnalyzePage: React.FC<Props> = ({
  role,
  initialGenesText,
  initialLabel,
  onOpenInExplorer,
}) => {
  const [genesText, setGenesText] = useState<string>(initialGenesText || PRESETS[0].genes);
  const [label, setLabel] = useState<string>(initialLabel || 'Custom Gene List');
  const [minOverlap, setMinOverlap] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [result, setResult] = useState<any>(null);

  const parseGenes = (raw: string): string[] =>
    raw
      .split(/[\s,;|\t\n]+/)
      .map((g) => g.trim().toUpperCase())
      .filter(Boolean);

  const runAnalysis = async (rawText?: string, customLabel?: string) => {
    const genes = parseGenes(rawText ?? genesText);
    if (genes.length === 0) {
      setError('Please enter at least one gene symbol.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const { data } = await apiFetch<any>('/api/cross/to-reference', role, {
        method: 'POST',
        body: JSON.stringify({ genes, source_label: customLabel ?? label }),
      });
      setResult(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to query reference PAGs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialGenesText) {
      setGenesText(initialGenesText);
      if (initialLabel) setLabel(initialLabel);
      runAnalysis(initialGenesText, initialLabel || 'Home Advanced Gene Query');
    }
  }, [initialGenesText, initialLabel]);

  const filteredPags = (result?.pags || []).filter((p: any) => (p.overlap || 0) >= minOverlap);

  const exportCsv = () => {
    if (!filteredPags.length) return;
    const q = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = ['pag_id,name,gse_ids,direction,gs_size,overlap,jaccard,graphs,hit_genes,pager_url'];
    for (const p of filteredPags) {
      rows.push([
        q(p.pag_id),
        q(p.name),
        q(p.gse_ids),
        q(p.corrected_direction),
        p.gs_size,
        p.overlap,
        p.jaccard,
        q((p.graphs_list || []).join(';')),
        q((p.hit_genes_list || []).join(';')),
        q(p.pager_url),
      ].join(','));
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' }));
    a.download = 'pager_kg_analyze_results.csv';
    a.click();
  };

  return (
    <div className="portal-scroll">
      <div className="portal-container">
        <div className="page-header">
          <div>
            <h1><FlaskConical size={22} color="#137d8a" /> Analyze Gene List</h1>
            <p>
              Map human or orthologous gene lists against the Public Reference PAG backbone (GOLDEN-GNN + PAGER3) and
              inspect enriched PAGs directly inside the Knowledge Graph Explorer.
            </p>
          </div>
          <a
            className="btn pager"
            href="https://discovery.informatics.uab.edu/PAGER/index.php/search/advanced"
            target="_blank"
            rel="noreferrer"
          >
            PAGER3 Advanced Analyze <ExternalLink size={12} />
          </a>
        </div>

        <div className="analyze-layout">
          {/* Left input column */}
          <div className="portal-panel">
            <h2 style={{ marginTop: 0 }}>Input Gene Symbols</h2>
            <p className="panel-sub">Separate symbols by newline, comma, semicolon, or space (up to 400 unique genes).</p>

            <label className="field-lbl">Analysis Label</label>
            <input
              className="ctrl-input"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Candidate Signature"
            />

            <label className="field-lbl" style={{ marginTop: 10 }}>
              Gene Symbols ({parseGenes(genesText).length} parsed)
            </label>
            <textarea
              className="portal-textarea mono"
              rows={9}
              value={genesText}
              onChange={(e) => setGenesText(e.target.value)}
              placeholder="Paste gene symbols here (e.g. APOE, JUN, FOS, BRCA1)..."
            />

            <label className="field-lbl" style={{ marginTop: 10 }}>Minimum Overlapping Genes: {minOverlap}</label>
            <input
              className="ctrl-input"
              type="number"
              min={1}
              max={50}
              value={minOverlap}
              onChange={(e) => setMinOverlap(Math.max(1, Number(e.target.value) || 1))}
            />

            <div className="btn-row" style={{ marginTop: 12 }}>
              <button className="btn primary" onClick={() => runAnalysis()} disabled={loading}>
                <Sparkles size={13} /> {loading ? 'Analyzing...' : 'Run PAG Enrichment'}
              </button>
              <button className="btn" onClick={() => { setGenesText(''); setResult(null); }}>Clear</button>
            </div>

            <div style={{ marginTop: 16, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
              <div className="sr-sec" style={{ marginLeft: 0 }}>Example Biological Signatures</div>
              <div className="preset-list">
                {PRESETS.map((pr) => (
                  <button
                    key={pr.label}
                    type="button"
                    className="preset-btn"
                    onClick={() => {
                      setGenesText(pr.genes);
                      setLabel(pr.label);
                      runAnalysis(pr.genes, pr.label);
                    }}
                  >
                    <strong>{pr.label}</strong>
                    <span>{pr.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right results column */}
          <div className="portal-panel">
            <div className="panel-head">
              <div>
                <h2>Matched Human PAGs</h2>
                <p>
                  {result
                    ? `Matched ${filteredPags.length} PAGs from ${result.n_input} unique input genes in ${result.query_ms} ms`
                    : 'Submit a gene list on the left to view ranked PAG overlaps.'}
                </p>
              </div>
              {filteredPags.length > 0 && (
                <button className="btn" onClick={exportCsv}>
                  <Download size={12} /> Export CSV
                </button>
              )}
            </div>

            {error && <div className="alert-box">{error}</div>}

            {!result && !loading && (
              <div className="empty-state">
                <FlaskConical size={28} color="#94a3b8" />
                <div>Choose an example signature or paste your own gene list and click <b>Run PAG Enrichment</b>.</div>
              </div>
            )}

            {result && filteredPags.length === 0 && (
              <div className="empty-state">
                <div>No PAGs matched with ≥ {minOverlap} overlapping genes. Try lowering the overlap threshold.</div>
              </div>
            )}

            {filteredPags.length > 0 && (
              <div className="result-cards">
                {filteredPags.map((p: any, idx: number) => (
                  <div key={p.pag_id} className="result-card">
                    <div className="result-card-top">
                      <div>
                        <span className="rank-badge">#{idx + 1}</span>{' '}
                        <strong className="pag-id-code">{p.pag_id}</strong>{' '}
                        <span className="result-name">{p.name}</span>
                      </div>
                      <div className="pill-row" style={{ margin: 0 }}>
                        <span className="pill ok-pill">{p.overlap} overlap</span>
                        <span className="pill">J = {p.jaccard}</span>
                        <span className="pill">{p.gs_size} genes</span>
                      </div>
                    </div>

                    <div className="chips" style={{ margin: '8px 0' }}>
                      {(p.hit_genes_list || []).map((g: string) => (
                        <span key={g} className="chip lead">{g}</span>
                      ))}
                    </div>

                    <div className="result-card-actions">
                      {p.graphs_list?.[0] ? (
                        <button
                          className="btn primary"
                          onClick={() => onOpenInExplorer(p.graphs_list[0], p.pag_id)}
                        >
                          <Network size={12} /> Open in KG Explorer ({p.graphs_list[0].replace('085_', '')}) ↗
                        </button>
                      ) : (
                        <span style={{ fontSize: 11, color: '#6b7378' }}>Not assigned to a Super-PAG graph</span>
                      )}
                      <a className="btn pager" href={p.pager_url} target="_blank" rel="noreferrer">
                        View in PAGER3 <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
