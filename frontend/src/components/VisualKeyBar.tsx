import React from 'react';

export const VisualKeyBar: React.FC = () => (
  <div className="visual-key">
    <div className="vk-grp">
      <span className="vk-lbl">Edges</span>
      <span className="vk-item">
        <svg width="18" height="8"><line x1="0" y1="4" x2="18" y2="4" stroke="#5b7ea6" strokeWidth="2.5" /></svg>
        m-type / Gene Overlap
      </span>
      <span className="vk-item">
        <svg width="18" height="8"><line x1="0" y1="4" x2="18" y2="4" stroke="#137d8a" strokeWidth="2.5" /></svg>
        Shared GO-BP
      </span>
      <span className="vk-item">
        <svg width="20" height="8">
          <line x1="0" y1="4" x2="14" y2="4" stroke="#c92a2a" strokeWidth="2" />
          <polygon points="14,1 20,4 14,7" fill="#c92a2a" />
        </svg>
        r-type Regulatory (directed)
      </span>
      <span className="vk-item">
        <svg width="18" height="8"><line x1="0" y1="4" x2="18" y2="4" stroke="#d97706" strokeWidth="2" strokeDasharray="4,3" /></svg>
        PubMed Co-Study
      </span>
    </div>
    <span className="vk-sep" />
    <div className="vk-grp">
      <span className="vk-lbl">Nodes / Icons</span>
      <span className="vk-item">
        <svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="#94a3b8" stroke="#334155" /></svg>
        PAG / GO Term
      </span>
      <span className="vk-item">
        <svg width="12" height="12"><rect x="1.5" y="1.5" width="9" height="9" fill="#94a3b8" stroke="#334155" /></svg>
        KEGG Pathway
      </span>
      <span className="vk-item">
        <svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="#d62728" /></svg>
        Up / higher_in_A
      </span>
      <span className="vk-item">
        <svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="#2563eb" /></svg>
        Down / lower_in_A
      </span>
      <span className="vk-item">
        <svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="#7c3aed" /></svg>
        Overlap (GNN∩β) / Leading Genes
      </span>
      <span className="vk-item">
        <svg width="12" height="12"><circle cx="6" cy="6" r="4.5" fill="#fff" stroke="#eab308" strokeWidth="2.2" /></svg>
        Highlighted
      </span>
    </div>
  </div>
);
