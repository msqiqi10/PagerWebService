import React from 'react';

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
  if (!terms.length || !genes.length) return null;

  const cellW = 16;
  const cellH = 16;
  const cleanTerms = terms.map((t) => t.replace(/\s*\(GO:\d+\)\s*$/, '').trim());
  const maxTermChars = Math.max(...cleanTerms.map((t) => t.length), 18);
  const leftW = Math.min(Math.max(maxTermChars * 5.6 + 18, 160), 340);
  const topH = 68;
  const svgW = leftW + genes.length * cellW + 14;
  const svgH = topH + terms.length * cellH + 14;

  const colA = dirColor(dirA, '#0d9488');
  const colB = dirColor(dirB, '#ea580c');
  const tagA = dirTag(dirA);
  const tagB = dirTag(dirB);

  const downloadFullMatrixCsv = () => {
    const esc = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
    const header = ['go_id', 'go_term', 'conj_adjp', 'amigo_url', ...genes].map(esc).join(',');
    const rows = terms.map((t, i) => {
      const gid = goIds[i] || '';
      const pv = pvals[i] !== undefined ? Number(pvals[i]).toExponential(2) : '';
      const url = gid.startsWith('GO:') ? `https://amigo.geneontology.org/amigo/term/${gid}` : '';
      const cells = genes.map((_, j) => {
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
      <div className="hm-scroll">
        <svg width={svgW} height={svgH}>
          {genes.map((g, j) => {
            const gx = leftW + j * cellW + 11;
            const cnt = geneTermCounts[j];
            return (
              <text
                key={g}
                x={gx}
                y={topH - 5}
                fill="#334155"
                fontSize="8.5"
                fontWeight={cnt && cnt >= 3 ? 600 : 400}
                transform={`rotate(-58 ${gx} ${topH - 5})`}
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
            const fullLbl = cleanTerms[i];
            const y0 = topH + i * cellH;
            const labelEl = (
              <text
                x={leftW - 6}
                y={y0 + 11.5}
                fill={amigoUrl ? '#0f5c6e' : '#1d2327'}
                fontSize="9"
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
                  <a href={amigoUrl} target="_blank" rel="noreferrer">
                    {labelEl}
                  </a>
                ) : (
                  labelEl
                )}
                {genes.map((g, j) => {
                  const v = matrix[i]?.[j] ?? -1;
                  const x0 = leftW + j * cellW;
                  const w = cellW - 2;
                  const h = cellH - 2;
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
                      <line x1={x0 + w} y1={y0} x2={x0} y2={y0 + h} stroke="#cbd5e1" strokeWidth="0.6" />
                      <rect
                        x={x0}
                        y={y0}
                        width={w}
                        height={h}
                        fill="none"
                        stroke="#cbd5e1"
                        strokeWidth="0.7"
                        rx="1"
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
