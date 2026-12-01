import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { DataSet, Network } from 'vis-network/standalone';

export interface GraphCanvasHandle {
  getPositions: () => Record<string, { x: number; y: number }>;
  focusNode: (id: string | number) => void;
  mergeEdges: (newEdges: any[]) => number;
  setFreeze: (frozen: boolean) => void;
}

interface GraphCanvasProps {
  nodes: any[];
  edges: any[];
  hasSavedPositions: boolean;
  frozen: boolean;
  onSelectNode: (id: string | number) => void;
  onSelectEdge: (edge: any) => void;
}

export const GraphCanvas = forwardRef<GraphCanvasHandle, GraphCanvasProps>(
  ({ nodes, edges, hasSavedPositions, frozen, onSelectNode, onSelectEdge }, ref) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const netRef = useRef<Network | null>(null);
    const nodesDsRef = useRef<DataSet<any> | null>(null);
    const edgesDsRef = useRef<DataSet<any> | null>(null);
    const onNodeRef = useRef(onSelectNode);
    const onEdgeRef = useRef(onSelectEdge);
    onNodeRef.current = onSelectNode;
    onEdgeRef.current = onSelectEdge;

    useImperativeHandle(ref, () => ({
      getPositions: () => (netRef.current ? netRef.current.getPositions() : {}),
      focusNode: (id) => {
        if (!netRef.current || !nodesDsRef.current?.get(id)) return;
        netRef.current.selectNodes([id]);
        netRef.current.focus(id, { scale: 1.2, animation: true });
      },
      mergeEdges: (newEdges) => {
        if (!edgesDsRef.current) return 0;
        let added = 0;
        for (const e of newEdges) {
          if (!edgesDsRef.current.get(e.id)) {
            edgesDsRef.current.add(e);
            added++;
          }
        }
        return added;
      },
      setFreeze: (isFrozen) => {
        netRef.current?.setOptions({ physics: { enabled: !isFrozen } });
      },
    }));

    useEffect(() => {
      if (!mountRef.current) return;
      const nds = new DataSet(nodes);
      const eds = new DataSet(edges);
      nodesDsRef.current = nds;
      edgesDsRef.current = eds;

      const net = new Network(
        mountRef.current,
        { nodes: nds, edges: eds },
        {
          physics: {
            enabled: !hasSavedPositions && !frozen,
            solver: 'forceAtlas2Based',
            forceAtlas2Based: {
              gravitationalConstant: -45,
              centralGravity: 0.008,
              springLength: 95,
              damping: 0.55,
            },
            stabilization: { iterations: 150, updateInterval: 25 },
          },
          interaction: { hover: true, tooltipDelay: 120, navigationButtons: true, keyboard: true },
          edges: { smooth: { enabled: true, type: 'continuous', roundness: 0.2 } },
        }
      );

      net.once('stabilizationIterationsDone', () => {
        net.setOptions({ physics: { enabled: false } });
      });

      net.on('click', (params) => {
        if (params.nodes.length > 0) {
          onNodeRef.current(params.nodes[0]);
        } else if (params.edges.length > 0) {
          const e = eds.get(params.edges[0]);
          if (e) onEdgeRef.current(e);
        }
      });

      netRef.current = net;
      return () => {
        net.destroy();
        netRef.current = null;
      };
    }, [nodes, edges, hasSavedPositions]);

    useEffect(() => {
      netRef.current?.setOptions({ physics: { enabled: !frozen } });
    }, [frozen]);

    return <div ref={mountRef} className="vis-mount" />;
  }
);
