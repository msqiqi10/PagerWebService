import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface HeatmapProps {
  terms: string[];
  goIds?: string[];
  pvals?: number[];
  genes: string[];
  geneTermCounts?: number[];
  dirA?: string;
  dirB?: string;
  matrix: number[][];
  srcLabel: string;
  tgtLabel: string;
}

function dirColor(dir?: string, fallback = '#0d9488'): string {
  if (dir === 'up') return '#dc2626';
  if (dir === 'down') return '#2563eb';
  return fallback;
}

function dirTag(dir?: string): string {
  if (dir === 'up') return 'Up';
  if (dir === 'down') return 'Down';
  return 'DE';
}

export const HeatmapSvg: React.FC<HeatmapProps> = ({
  terms,
  goIds = [],
  pvals = [],
  genes,
  geneTermCounts = [],
  dirA = 'unknown',
  dirB = 'unknown',
  matrix,
  srcLabel,
  tgtLabel,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const modalSvgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  if (!terms.length || !genes.length) return null;

  const cleanTerms = terms.map((t) => t.replace(/\s*\(GO:\d+\)\s*$/, '').trim());
  const maxTermChars = Math.max(...cleanTerms.map((t) => t.length), 18);

  const colA = dirColor(dirA, '#0d9488');
  const colB = dirColor(dirB, '#ea580c');
  const tagA = dirTag(dirA);
  const tagB = dirTag(dirB);

  const downloadFullMatrixCsv = () => {
    const esc = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
    const header = ['go_id', 'go_term', 'conj_adjp', 'amigo_url', ...genes].map(esc).join(',');
    const rows = terms.map((_, i) => {
      const gid = goIds[i] || '';
      const pv = pvals[i] !== undefined ? Number(pvals[i]).toExponential(2) : '';
      const url = gid.startsWith('GO:') ? `https://amigo.geneontology.org/amigo/term/${gid}` : '';
      const cells = genes.map((__, j) => {
        const v = matrix[i]?.[j] ?? -1;
        if (v === -1) return 'NA';
        if (v === 0) return 'annotated_none';
        if (v === 1) return `A:${tagA}|B:none`;
        if (v === 2) return `A:none|B:${tagB}`;
        return `A:${tagA}|B:${tagB}`;
      });
      return [gid, cleanTerms[i], pv, url, ...cells].map(esc).join(',');
    });
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `heatmap_${srcLabel}_${tgtLabel}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const downloadSvg = () => {
    const svgEl = modalSvgRef.current;
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    let src = serializer.serializeToString(svgEl);
    if (!src.includes('xmlns=')) {
      src = src.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"');
    }
    const blob = new Blob([src], { type: 'image/svg+xml;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `heatmap_${srcLabel}_${tgtLabel}.svg`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const renderSvg = (expanded: boolean) => {
    const cellW = expanded ? 21 : 16;
    const cellH = expanded ? 21 : 16;
    const fontSizeGene = expanded ? 10.5 : 8.5;
    const fontSizeTerm = expanded ? 11 : 9;
    const leftW = expanded
      ? Math.min(Math.max(maxTermChars * 6.5 + 24, 240), 440)
      : Math.min(Math.max(maxTermChars * 5.2 + 16, 155), 210);
    const topH = expanded ? 92 : 68;
    const svgW = leftW + genes.length * cellW + 24;
    const svgH = topH + terms.length * cellH + 18;

    return (
      <svg
        ref={expanded ? modalSvgRef : undefined}
        width={svgW}
        height={svgH}
        style={{ display: 'block', background: '#ffffff' }}
      >
        {genes.map((g, j) => {
          const gx = leftW + j * cellW + cellW * 0.65;
          const cnt = geneTermCounts[j];
          return (
            <text
              key={g}
              x={gx}
              y={topH - 6}
              fill="#334155"
              fontSize={fontSizeGene}
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight={cnt && cnt >= 3 ? 600 : 400}
              transform={`rotate(-55 ${gx} ${topH - 6})`}
            >
              <title>{`${g}${cnt ? ` (shared by ${cnt} displayed GO terms)` : ''}`}</title>
              {g}
            </text>
          );
        })}
        {terms.map((t, i) => {
          const gid = goIds[i] || '';
          const amigoUrl = gid.startsWith('GO:')
            ? `https://amigo.geneontology.org/amigo/term/${encodeURIComponent(gid)}`
            : '';
          const fullLbl = expanded ? cleanTerms[i] : (cleanTerms[i].length > 32 ? `${cleanTerms[i].slice(0, 31)}…` : cleanTerms[i]);
          const y0 = topH + i * cellH;
          const labelEl = (
            <text
              x={leftW - 8}
              y={y0 + cellH * 0.7}
              fill={amigoUrl ? '#0f5c6e' : '#1d2327'}
              fontSize={fontSizeTerm}
              fontFamily="system-ui, -apple-system, sans-serif"
              textAnchor="end"
              style={{ cursor: amigoUrl ? 'pointer' : 'default', textDecoration: amigoUrl ? 'underline' : 'none' }}
            >
              <title>{`${t}${amigoUrl ? ' — Click to open in AmiGO 2 / Gene Ontology' : ''}`}</title>
              {fullLbl}
            </text>
          );

          return (
            <g key={`${gid}-${i}`}>
              {amigoUrl ? (
                <a href={amigoUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                  {labelEl}
                </a>
              ) : (
                labelEl
              )}
              {genes.map((g, j) => {
                const v = matrix[i]?.[j] ?? -1;
                const x0 = leftW + j * cellW;
                const w = cellW - 2.5;
                const h = cellH - 2.5;
                if (v === -1) {
                  return (
                    <rect key={`${i}-${j}`} x={x0} y={y0} width={w} height={h} fill="transparent">
                      <title>{`${t} × ${g}: NA (not annotated in this GO term)`}</title>
                    </rect>
                  );
                }
                const hasA = v === 1 || v === 3;
                const hasB = v === 2 || v === 3;
                const fillA = hasA ? colA : '#ffffff';
                const fillB = hasB ? colB : '#ffffff';
                const tip =
                  v === 3
                    ? `${t} × ${g}: ${srcLabel} (${tagA}) & ${tgtLabel} (${tagB})`
                    : v === 1
                      ? `${t} × ${g}: ${srcLabel} (${tagA}) only`
                      : v === 2
                        ? `${t} × ${g}: ${tgtLabel} (${tagB}) only`
                        : `${t} × ${g}: annotated in GO term, not DE in either study`;
                return (
                  <g key={`${i}-${j}`}>
                    <title>{tip}</title>
                    <polygon points={`${x0},${y0} ${x0 + w},${y0} ${x0},${y0 + h}`} fill={fillA} />
                    <polygon points={`${x0 + w},${y0} ${x0 + w},${y0 + h} ${x0},${y0 + h}`} fill={fillB} />
                    <line x1={x0 + w} y1={y0} x2={x0} y2={y0 + h} stroke="#cbd5e1" strokeWidth="0.65" />
                    <rect
                      x={x0}
                      y={y0}
                      width={w}
                      height={h}
                      fill="none"
                      stroke="#cbd5e1"
                      strokeWidth="0.75"
                      rx="1.2"
                    />
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    );
  };

  return (
    <div>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 6,
          fontSize: 10.5,
          color: '#475569',
          marginBottom: 6,
        }}
      >
        <div style={{ lineHeight: 1.45 }}>
          <span style={{ color: '#dc2626', fontWeight: 700 }}>■ Up</span> ·{' '}
          <span style={{ color: '#2563eb', fontWeight: 700 }}>■ Down</span> ·{' '}
          <span style={{ color: '#64748b' }}>◤ {srcLabel} ({tagA})</span> /{' '}
          <span style={{ color: '#64748b' }}>◢ {tgtLabel} ({tagB})</span> ·{' '}
          <span style={{ color: '#94a3b8' }}>blank = NA (not in GO)</span>
        </div>
        <div style={{ display: 'flex', gap: 5 }}>
          <button
            type="button"
            className="btn primary"
            style={{ padding: '2px 8px', fontSize: 10.5 }}
            onClick={() => setModalOpen(true)}
            title="Open full-size publication heatmap in popup window"
          >
            Expand ⤢
          </button>
          <button
            type="button"
            className="btn"
            style={{ padding: '2px 7px', fontSize: 10.5 }}
            onClick={downloadFullMatrixCsv}
            title="Download full Gene × GO-BP matrix with NA / Up / Down annotations"
          >
            Full Matrix CSV ↓
          </button>
        </div>
      </div>

      <div
        className="hm-scroll"
        style={{ cursor: 'zoom-in' }}
        onClick={() => setModalOpen(true)}
        title="Click to open full-size heatmap popup"
      >
        {renderSvg(false)}
      </div>

      {modalOpen &&
        createPortal(
          <div
            onClick={() => setModalOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              background: 'rgba(15, 23, 42, 0.58)',
              backdropFilter: 'blur(2px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: '#ffffff',
                borderRadius: 12,
                boxShadow: '0 24px 60px rgba(15, 23, 42, 0.28)',
                border: '1px solid #cbd5e1',
                maxWidth: '94vw',
                maxHeight: '90vh',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: '12px 16px',
                  borderBottom: '1px solid #e2e8f0',
                  background: '#f8fafc',
                }}
              >
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                    Gene × GO-BP Split-Cell Heatmap ({terms.length} GO terms × {genes.length} genes)
                  </div>
                  <div style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }}>
                    <span style={{ color: '#dc2626', fontWeight: 700 }}>■ Up</span> ·{' '}
                    <span style={{ color: '#2563eb', fontWeight: 700 }}>■ Down</span> ·{' '}
                    <b>◤ {srcLabel} ({tagA})</b> / <b>◢ {tgtLabel} ({tagB})</b> ·{' '}
                    <span style={{ color: '#64748b' }}>blank = NA (not annotated in GO term) · genes sorted by shared GO-term frequency · click any GO term for AmiGO 2</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <button type="button" className="btn" onClick={downloadSvg}>
                    Download SVG ↓
                  </button>
                  <button type="button" className="btn" onClick={downloadFullMatrixCsv}>
                    Full Matrix CSV ↓
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setModalOpen(false)}
                    style={{ fontWeight: 700 }}
                    title="Close (Esc)"
                  >
                    Close ✕
                  </button>
                </div>
              </div>
              <div style={{ overflow: 'auto', padding: '14px 18px', background: '#ffffff' }}>
                {renderSvg(true)}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
