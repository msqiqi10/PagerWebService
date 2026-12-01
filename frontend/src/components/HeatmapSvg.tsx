import React from 'react';

interface HeatmapProps {
  terms: string[];
  genes: string[];
  matrix: number[][];
  srcLabel: string;
  tgtLabel: string;
}

const COLORS: Record<number, string> = {
  0: '#f1f5f9',
  1: '#2563eb',
  2: '#ea580c',
  3: '#7c3aed',
};

export const HeatmapSvg: React.FC<HeatmapProps> = ({ terms, genes, matrix, srcLabel, tgtLabel }) => {
  if (!terms.length || !genes.length) return null;
  const cellW = 13;
  const cellH = 13;
  const leftW = 130;
  const topH = 60;
  const svgW = leftW + genes.length * cellW + 10;
  const svgH = topH + terms.length * cellH + 10;

  return (
    <div className="hm-scroll">
      <div style={{ fontSize: 10.5, color: '#475569', marginBottom: 4 }}>
        <span style={{ color: '#7c3aed', fontWeight: 700 }}>■ Both (Leading)</span> ·{' '}
        <span style={{ color: '#2563eb', fontWeight: 700 }}>■ {srcLabel}</span> ·{' '}
        <span style={{ color: '#ea580c', fontWeight: 700 }}>■ {tgtLabel}</span>
      </div>
      <svg width={svgW} height={svgH}>
        {genes.map((g, j) => {
          const gx = leftW + j * cellW + 9;
          return (
            <text
              key={g}
              x={gx}
              y={topH - 4}
              fill="#475569"
              fontSize="8.5"
              transform={`rotate(-60 ${gx} ${topH - 4})`}
            >
              {g}
            </text>
          );
        })}
        {terms.map((t, i) => {
          const shortLbl = t.replace(/\s*\(GO:\d+\)\s*$/, '').slice(0, 20);
          return (
            <g key={t}>
              <text x={leftW - 5} y={topH + i * cellH + 10} fill="#1d2327" fontSize="9" textAnchor="end">
                {shortLbl}
              </text>
              {genes.map((g, j) => {
                const v = matrix[i][j];
                return (
                  <rect
                    key={`${i}-${j}`}
                    x={leftW + j * cellW}
                    y={topH + i * cellH}
                    width={cellW - 1.5}
                    height={cellH - 1.5}
                    rx="1.5"
                    fill={COLORS[v]}
                  >
                    <title>{`${t} × ${g} (${v === 3 ? 'Both PAGs' : v === 1 ? srcLabel : v === 2 ? tgtLabel : 'none'})`}</title>
                  </rect>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
