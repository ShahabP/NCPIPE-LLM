import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { applyNodeChanges, applyEdgeChanges, addEdge as rfAddEdge } from 'react-flow-renderer';

const useGraphStore = create(
  persist(
    (set, get) => ({
      nodes: [],
      edges: [],

      setNodes: (updater) =>
        set((state) => ({ nodes: typeof updater === 'function' ? updater(state.nodes) : updater })),
      setEdges: (updater) =>
        set((state) => ({ edges: typeof updater === 'function' ? updater(state.edges) : updater })),

      onNodesChange: (changes) =>
        set((state) => ({ nodes: applyNodeChanges(changes, state.nodes) })),

      onEdgesChange: (changes) =>
        set((state) => ({ edges: applyEdgeChanges(changes, state.edges) })),

      addConnection: (params) =>
        set((state) => ({
          edges: rfAddEdge(
            { ...params, type: 'styled', id: `e${params.source}-${params.target}-${Date.now()}` },
            state.edges
          ),
        })),

      updateNodeData: (id, newProps) =>
        set((state) => ({
          nodes: state.nodes.map((n) =>
            n.id === id ? { ...n, data: { ...n.data, ...newProps } } : n
          ),
        })),
    }),
    {
      name: 'ncpipe_graph_store',
      version: 1,
    }
  )
);

export default useGraphStore;
