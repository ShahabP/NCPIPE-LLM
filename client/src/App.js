import React, { useState, useCallback, useRef, useEffect } from "react";
import ReactFlow, { MiniMap, Controls, Background } from "react-flow-renderer";
import axios from "axios";
import './App.css';
import { FaFolder, FaSave } from 'react-icons/fa';
import { saveAs } from 'file-saver';
import CustomNode from './CustomNode';
import StyledEdge from './StyledEdge';
import AssistantPanel from './AssistantPanel';
import useGraphStore from './store';

// Banner guard to avoid duplicate console logs in development HMR / StrictMode double mounts
let styledEdgeBannerShown = false;

// Define node and edge types outside the component to prevent re-renders
const nodeTypes = {
  custom: CustomNode,
};

const edgeTypes = { styled: StyledEdge };

// Utility: parse functions and parameters from a Python file (module scope for stability)
const getFunctionsAndVariables = (fileContent) => {
  const functionRegex = /def\s+(\w+)\s*\(([^)]*)\)/g;
  const functions = {};
  let match;
  while ((match = functionRegex.exec(fileContent)) !== null) {
    const funcName = match[1];
    const params = match[2]
      .split(',')
      .map((p) => p.trim().split('=')[0].trim())
      .filter(Boolean);
    functions[funcName] = params;
  }
  return functions;
};

// TopToolbar component
const TopToolbar = ({ isRunning, onRunScript, resourceData, scriptName, setScriptName, savePythonScript, isAutoSaving, lastAutoSaveAt, onImportJSON, fileInputRef }) => {
  return (
    <div className="top-toolbar">
      <div className="toolbar-left">
        <div className="script-controls">
          <FaFolder className="icon" />
          <input
            type="text"
            value={scriptName}
            onChange={(e) => setScriptName(e.target.value)}
            className="script-name-input"
          />
          <button onClick={savePythonScript} className="save-button">
            <FaSave className="icon" />
            Save Script
          </button>
          <input
            type="file"
            accept=".json"
            onChange={onImportJSON}
            style={{ display: 'none' }}
            ref={fileInputRef}
          />
          <button onClick={() => fileInputRef.current?.click()} className="import-button">
            📁 Import JSON
          </button>
          <span style={{ marginLeft: 8, fontSize: 12, color: '#555' }}>
            {isAutoSaving ? 'Auto-saving…' : (lastAutoSaveAt ? `Saved ${new Date(lastAutoSaveAt).toLocaleTimeString()}` : 'Not saved yet')}
          </span>
          {/* JSON export removed for simplified toolbar */}
        </div>
      </div>
      <div className="toolbar-right">
        <div style={{ display: 'flex', alignItems: 'center', marginRight: '20px' }}>
          <button 
            className={`run-button ${isRunning ? 'running' : ''}`}
            onClick={onRunScript}
            disabled={isRunning}
          >
            <span className="run-icon">▶</span>
            {isRunning ? 'Running...' : 'Run Analysis'}
          </button>
        </div>
        <div className="resource-monitors">
          <div className="resource-monitor">
            <span className="resource-label">RAM</span>
            <div className="resource-bar"><div className="resource-fill ram" style={{ width: `${resourceData.ram}%` }}></div></div>
            <span className="resource-value">{Math.round(resourceData.ram)}%</span>
          </div>
          <div className="resource-monitor">
            <span className="resource-label">CPU</span>
            <div className="resource-bar"><div className="resource-fill cpu" style={{ width: `${resourceData.cpu}%` }}></div></div>
            <span className="resource-value">{Math.round(resourceData.cpu)}%</span>
          </div>
          <div className="resource-monitor">
            <span className="resource-label">GPU</span>
            <div className="resource-bar"><div className="resource-fill gpu" style={{ width: `${resourceData.gpu}%` }}></div></div>
            <span className="resource-value">{Math.round(resourceData.gpu)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};

// FloatingDashboard component
const FloatingDashboard = ({ 
  folderPath, 
  handleFolderSelect, 
  folderInputRef, 
  loading, 
  fileList, 
  onDragStart,
  filteredFunctions,
  filterType,
  clearFilter
}) => {
  const [position, setPosition] = useState({ x: 20, y: 20 });
  const [size, setSize] = useState({ width: 350, height: 600 });
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, width: 0, height: 0 });

  const handleMouseDown = (e) => {
    if (e.target.classList.contains('floating-dashboard-header') || e.target.classList.contains('dashboard-title')) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
    }
  };

  const handleResizeMouseDown = (e) => {
    e.stopPropagation();
    setIsResizing(true);
    setResizeStart({ x: e.clientX, y: e.clientY, width: size.width, height: size.height });
  };

  const handleMouseMove = useCallback((e) => {
    if (isDragging) {
      setPosition({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
    } else if (isResizing) {
      const newWidth = Math.max(280, resizeStart.width + (e.clientX - resizeStart.x));
      const newHeight = Math.max(200, resizeStart.height + (e.clientY - resizeStart.y));
      setSize({ width: newWidth, height: newHeight });
    }
  }, [isDragging, isResizing, dragStart, resizeStart]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
    setIsResizing(false);
  }, []);

  useEffect(() => {
    if (isDragging || isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, isResizing, handleMouseMove, handleMouseUp]);

  return (
    <div 
      className="floating-dashboard"
      style={{ left: position.x, top: position.y, width: size.width, height: size.height }}
      onMouseDown={handleMouseDown}
    >
      <div className="floating-dashboard-header"><h3 className="dashboard-title">NC editor</h3></div>
      <div className="floating-dashboard-content">
        <div className="folder-section">
          <button onClick={handleFolderSelect} className="folder-select-button">Select Folder</button>
          {folderPath && <div className="selected-folder">{folderPath}</div>}
        </div>
        <input type="file" webkitdirectory="true" directory="true" multiple style={{ display: 'none' }} ref={folderInputRef} />
        {loading && <div className="loading-indicator"><div className="spinner"></div></div>}
        {folderPath && (
          <div>
            <div className="processes-header"><h4 style={{ margin: '10px 0 5px 0', color: '#333', fontSize: '16px', fontWeight: 'bold' }}>Processes</h4></div>
            <div className="file-list">
              {filteredFunctions && filteredFunctions.length > 0 && (
                <div className="filter-header">
                  <div className="filter-info">Showing {filterType === 'input' ? 'input-compatible' : 'output-compatible'} functions</div>
                  <button className="clear-filter-btn" onClick={clearFilter}>Show All</button>
                </div>
              )}
              {(filteredFunctions && filteredFunctions.length > 0 
                ? filteredFunctions.map(funcName => {
                    const item = fileList.find(f => f.functionName === funcName);
                    return item ? (
                      <button key={`filtered-${item.functionName}`} className="file-button filtered-function" draggable onDragStart={(event) => onDragStart(event, item)}>{item.functionName}</button>
                    ) : null;
                  })
                : fileList.map((item, index) => (
                    <button key={index} className="file-button" draggable onDragStart={(event) => onDragStart(event, item)}>{item.functionName}</button>
                  ))
              )}
              {filteredFunctions && filteredFunctions.length === 0 && <div className="no-compatible-functions">No compatible functions found for {filterType} connections</div>}
            </div>
          </div>
        )}
      </div>
      <div className="resize-handle" onMouseDown={handleResizeMouseDown} />
    </div>
  );
};

// Main App component
const App = () => {
  // Zustand store for graph state
  const nodes = useGraphStore((s) => s.nodes);
  const edges = useGraphStore((s) => s.edges);
  const setNodes = useGraphStore((s) => s.setNodes);
  const setEdges = useGraphStore((s) => s.setEdges);
  const onNodesChange = useGraphStore((s) => s.onNodesChange);
  const onEdgesChange = useGraphStore((s) => s.onEdgesChange);
  const [reactFlowInstance, setReactFlowInstance] = useState(null);
  const [results, setResults] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [resourceData, setResourceData] = useState({ ram: 0, cpu: 0, gpu: 0 });
  const [folderPath, setFolderPath] = useState('');
  const [fileList, setFileList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [scriptName, setScriptName] = useState('my_script.py');
  const [resizingNodeId, setResizingNodeId] = useState(null);
  const [filteredFunctions, setFilteredFunctions] = useState(null);
  const [filterType, setFilterType] = useState(null);
  const addConnection = useGraphStore((s) => s.addConnection);
  const [connectSource, setConnectSource] = useState(null); // { nodeId, handleId }
  // Autosave state
  const [fileHandle, setFileHandle] = useState(null); // File System Access API handle
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [lastAutoSaveAt, setLastAutoSaveAt] = useState(null);
  const autoSaveTimeoutRef = useRef(null);
  
  const flowRef = useRef(null);
  const wsRef = useRef(null);
  const folderInputRef = useRef(null);
  const fileInputRef = useRef(null);
  // Persistence is handled by the Zustand store (persist middleware)

  // Defensive: ensure arrays to avoid runtime map() errors
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const safeEdges = Array.isArray(edges) ? edges : [];

  const handleFolderSelect = () => {
    folderInputRef.current.click();
  };

  const handleFileChange = useCallback(async (e) => {
    if (e.target.files.length > 0) {
      setLoading(true);
      const folderName = e.target.files[0].webkitRelativePath.split('/')[0];
      setFolderPath(folderName);
      try {
        const functionsList = [];
        const filePromises = Array.from(e.target.files)
          .filter(file => file.name.endsWith('.py') && file.webkitRelativePath.split('/').length === 2)
          .map(file => new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              const functions = getFunctionsAndVariables(reader.result);
              const functionNames = Object.keys(functions);
              if (functionNames.length > 0) {
                functionsList.push({
                  filename: file.name,
                  functionName: functionNames[0],
                  parameters: functions[functionNames[0]],
                });
              }
              resolve();
            };
            reader.readAsText(file);
          }));
        await Promise.all(filePromises);
        functionsList.sort((a, b) => a.filename.localeCompare(b.filename));
        setFileList(functionsList);
      } catch (error) {
        console.error("Failed to list files:", error);
      } finally {
        setLoading(false);
      }
    }
  }, [setLoading, setFolderPath, setFileList]);

  useEffect(() => {
    const input = folderInputRef.current;
    if (!input) return;
    input.addEventListener('change', handleFileChange);
    return () => input.removeEventListener('change', handleFileChange);
  }, [handleFileChange]);

  // Always start with a blank canvas on full page reload
  useEffect(() => {
    try {
      localStorage.removeItem('ncpipe_graph_store');
    } catch {}
    setNodes([]);
    setEdges([]);
  // run only once (mount)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Migrate any legacy edges to the new styled edge type & add a console banner so you can verify code updates actually loaded
  useEffect(() => {
    setEdges((es) => (Array.isArray(es) ? es.map(e => e.type === 'styled' ? e : { ...e, type: 'styled' }) : es));
    if (!styledEdgeBannerShown) {
      styledEdgeBannerShown = true;
      // eslint-disable-next-line no-console
      console.log('%cNCPIPE StyledEdge active','background: #6366f1; color: #fff; padding:4px 8px; border-radius:4px; font-weight:600');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After each edge change, log how many styled edges exist (dev aid – comment out if noisy)
  useEffect(() => {
    const styledCount = (Array.isArray(edges)?edges:[]).filter(e => e.type === 'styled').length;
    // eslint-disable-next-line no-console
    console.log(`[StyledEdge] total edges: ${(edges||[]).length} | styled: ${styledCount}`);
  }, [edges]);

  // No interactive connection; filter UI is retained but optional

  const handleNodeResizeStateChange = useCallback((nodeId, isResizing) => {
    setResizingNodeId(isResizing ? nodeId : null);
  }, []);

  const addNode = useCallback((label, position, parameters, metadata = {}) => {
    const currentNodes = Array.isArray(nodes) ? nodes : [];
    const nodeId = `${label}-${currentNodes.length + 1}`;
    const newNode = {
      id: nodeId,
      type: 'custom',
      data: { label, displayName: label, folderPath, inputs: {}, variables: parameters, metadata },
      position,
    };
    setNodes([...(currentNodes || []), newNode]);
  }, [nodes, folderPath, setNodes]);

  const onDragStart = (event, functionItem) => {
    event.dataTransfer.setData('application/reactflow', JSON.stringify(functionItem));
    event.dataTransfer.effectAllowed = 'move';
  };

  const onDrop = useCallback((event) => {
    event.preventDefault();
    const reactFlowBounds = flowRef.current.getBoundingClientRect();
    const functionItem = JSON.parse(event.dataTransfer.getData('application/reactflow'));
    const position = reactFlowInstance.project({
      x: event.clientX - reactFlowBounds.left,
      y: event.clientY - reactFlowBounds.top,
    });
    addNode(functionItem.functionName, { x: position.x - 75, y: position.y - 25 }, functionItem.parameters);
  }, [reactFlowInstance, addNode]);

  const onDragOver = useCallback((event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onConnect = useCallback((params) => {
    // Fallback if react-flow provides direct connect (drag) use that
    addConnection(params);
  }, [addConnection]);

  // While connecting, track mouse globally and compute bezier endpoints in container coordinates
  // No interactive connection preview anymore

  // Clicking on the empty pane cancels the connection preview
  const onPaneClick = useCallback(() => {}, []);
  // Click anywhere blank to cancel source selection
  const cancelConnection = useCallback(() => setConnectSource(null), []);

  // Clear graph on page load/refresh so the canvas restarts clean
  // Keep existing persisted graph (remove forced clear on refresh)

  const generatePythonScript = useCallback(() => {
    const toLiteral = (val) => {
      if (val === undefined || val === null || val === '') return 'None';
      if (typeof val === 'string') {
        if (!isNaN(val) && val.trim() !== '') return val.trim();
        if ((val.startsWith('{') && val.endsWith('}')) || (val.startsWith('[') && val.endsWith(']'))) return val;
        return JSON.stringify(val);
      }
      return JSON.stringify(val);
    };

    const nodesArr = Array.isArray(safeNodes) ? safeNodes : [];
    const edgesArr = Array.isArray(safeEdges) ? safeEdges : [];
    const nodeMap = new Map(nodesArr.map(n => [n.id, n]));

    const indegree = {};
    nodesArr.forEach(n => { indegree[n.id] = 0; });
    edgesArr.forEach(e => { if (indegree[e.target] !== undefined) indegree[e.target]++; });
    const queue = nodesArr.filter(n => indegree[n.id] === 0).map(n => n.id);
    const topo = [];
    while (queue.length) {
      const id = queue.shift();
      topo.push(id);
      edgesArr.filter(e => e.source === id).forEach(e => {
        indegree[e.target]--;
        if (indegree[e.target] === 0) queue.push(e.target);
      });
    }
    if (topo.length !== nodesArr.length) {
      nodesArr.forEach(n => { if (!topo.includes(n.id)) topo.push(n.id); });
    }

    const metaNodes = nodesArr.map(n => ({
      id: n.id,
      function: n.data?.label,
      display_name: n.data?.displayName || n.data?.label,
      position: n.position,
      variables: n.data?.variables || [],
      inputs: n.data?.inputs || {},
      block_type: n.data?.metadata?.block_type || null,
      width: n.data?.width || null,
      height: n.data?.height || null
    }));
    const metaEdges = edgesArr.map(e => ({ id: e.id, source: e.source, target: e.target }));

    let scriptParts = [];
    scriptParts.push('# Auto-generated NCPIPE script');
    scriptParts.push('# Generated at: ' + new Date().toISOString());
    scriptParts.push('');
    scriptParts.push('# ---- Graph Metadata (Python literals) ----');
    scriptParts.push('GRAPH_NODES = ' + JSON.stringify(metaNodes, null, 2));
    scriptParts.push('GRAPH_EDGES = ' + JSON.stringify(metaEdges, null, 2));
    scriptParts.push('');

    const imports = new Set();
    nodesArr.forEach(n => {
      const filename = (n.data?.label || 'unknown') + '.py';
      const modName = filename.replace(/\.py$/, '');
      const funcName = n.data?.label;
      if (funcName) imports.add(`from ${modName} import ${funcName}`);
    });
    scriptParts.push('# ---- Imports ----');
    scriptParts.push(...Array.from(imports).sort());
    scriptParts.push('');

    scriptParts.push('# ---- Execution Plan (Topological Order) ----');
    topo.forEach((nodeId, idx) => {
      const upstream = edgesArr.filter(e => e.target === nodeId).map(e => e.source);
      scriptParts.push(`# Step ${idx + 1}: ${nodeId} (depends on: ${upstream.length ? upstream.join(', ') : 'ROOT'})`);
    });
    scriptParts.push('');

    scriptParts.push('# ---- Function Calls ----');
    topo.forEach((nodeId, idx) => {
      const node = nodeMap.get(nodeId);
      if (!node) return;
      const fn = node.data?.label;
      if (!fn) return;
      const rawVars = node.data?.variables || [];
      const inputValues = node.data?.inputs || {};
      const assignments = rawVars.map(v => {
        const [name] = v.replace(/"/g, '').split(':').map(s => s.trim());
        const val = toLiteral(inputValues[name]);
        return `${name}=${val}`;
      }).join(', ');
      const meta = [];
      if (node.data?.metadata?.block_type) meta.push(`block_type=${node.data.metadata.block_type}`);
      if (node.position) meta.push(`pos=(${Math.round(node.position.x)},${Math.round(node.position.y)})`);
      scriptParts.push(`# Step ${idx + 1} call ${fn}${meta.length ? '  [' + meta.join('; ') + ']' : ''}`);
      scriptParts.push(`${fn}(${assignments})`);
      scriptParts.push('');
    });

    scriptParts.push('# ---- Edge Summary ----');
    edgesArr.forEach(e => scriptParts.push(`# ${e.source} --> ${e.target}`));
    scriptParts.push('');

    return scriptParts.join('\n');
  }, [safeNodes, safeEdges]);

  const onImportJSON = useCallback(async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    
    try {
      const fileContent = await file.text();
      const jsonData = JSON.parse(fileContent);
      
      // Call backend to convert JSON to React Flow format
      const response = await axios.post('http://localhost:8000/import-graph-json', {
        graph_json: fileContent  // Send the raw JSON string
      });
      
      if (response.data.status === 'success') {
        const { nodes: importedNodes, edges: importedEdges, metadata } = response.data;
        
        // Update the graph state with imported data
        setNodes(importedNodes || []);
        setEdges(importedEdges || []);
        
        // Update script name if available in metadata
        if (metadata && metadata.script_name) {
          setScriptName(metadata.script_name);
        }
        
        console.log('[Import] Successfully loaded graph from JSON file');
        alert('Successfully imported graph from JSON file!');
      } else {
        console.error('[Import] Failed to import graph:', response.data.message);
        alert('Failed to import JSON file: ' + (response.data.message || 'Unknown error'));
      }
    } catch (error) {
      console.error('[Import] Error reading/parsing JSON file:', error);
      alert('Error importing JSON file: ' + error.message);
    }
    
    // Reset file input
    event.target.value = '';
  }, [setNodes, setEdges, setScriptName]);

  const savePythonScript = useCallback(async () => {
    const script = generatePythonScript();
    const baseName = scriptName.replace(/\.py$/, '') || 'my_script';
    const pythonFileName = `${baseName}.py`;
    const jsonFileName = `${baseName}.json`;
    
    try {
      // Step 1: Save Python script to desktop (server will determine desktop path)
      const pythonResponse = await axios.post('http://localhost:8000/save-script', {
        file_path: `~/Desktop/${pythonFileName}`,
        content: script
      });
      
      // Step 2: Generate and save JSON graph to desktop
      const jsonResponse = await axios.post('http://localhost:8000/export-graph-json', {
        nodes: Array.isArray(nodes) ? nodes : [],
        edges: Array.isArray(edges) ? edges : [],
        folder_path: folderPath || '~/Desktop',
        script_name: pythonFileName
      });
      
      if (jsonResponse.data?.status === 'success') {
        const jsonData = jsonResponse.data.graph_json;
        await axios.post('http://localhost:8000/save-graph-json', {
          graph_json: jsonData,
          file_path: `~/Desktop/${jsonFileName}`
        });
      }
      
      if (pythonResponse.data?.status === 'success') {
        setLastAutoSaveAt(Date.now());
        // eslint-disable-next-line no-console
        console.log(`[Save Script] Saved both files to desktop: ${pythonFileName} & ${jsonFileName}`);
        return;
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn('[Save Script] Desktop save failed, falling back to downloads', err);
    }
    
    // Fallback: Save both files as downloads if desktop save fails
    try {
      // Download Python script
      const pythonBlob = new Blob([script], { type: 'text/plain;charset=utf-8' });
      saveAs(pythonBlob, pythonFileName);
      
      // Generate and download JSON
      const jsonResponse = await axios.post('http://localhost:8000/export-graph-json', {
        nodes: Array.isArray(nodes) ? nodes : [],
        edges: Array.isArray(edges) ? edges : [],
        folder_path: folderPath || '',
        script_name: pythonFileName
      });
      
      if (jsonResponse.data?.status === 'success') {
        const jsonBlob = new Blob([jsonResponse.data.graph_json], { type: 'application/json;charset=utf-8' });
        saveAs(jsonBlob, jsonFileName);
      }
      
      setLastAutoSaveAt(Date.now());
      // eslint-disable-next-line no-console
      console.log(`[Save Script] Downloaded both files: ${pythonFileName} & ${jsonFileName}`);
    } catch (downloadErr) {
      // eslint-disable-next-line no-console
      console.error('[Save Script] All save methods failed', downloadErr);
    }
  }, [generatePythonScript, scriptName, nodes, edges, folderPath]);

  // Autosave: persist to server (if folder selected) or file handle (if granted) every few seconds on changes; always mirror latest to localStorage
  useEffect(() => {
    const content = generatePythonScript();
    try {
      localStorage.setItem('ncpipe_autosave_script', JSON.stringify({ name: scriptName || 'my_script.py', content }));
    } catch {}

    if (!folderPath && !fileHandle) return; // Only autosave to disk if user chose a location
    if (autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
    }
    autoSaveTimeoutRef.current = setTimeout(async () => {
      setIsAutoSaving(true);
      try {
        // Try server-side save first if we have a folder
        if (folderPath) {
          try {
            const fileName = scriptName.endsWith('.py') ? scriptName : `${scriptName}.py`;
            const filePath = `${folderPath}/${fileName}`;
            
            await axios.post('http://localhost:8000/save-script', {
              file_path: filePath,
              content: content
            });
            setLastAutoSaveAt(Date.now());
            return;
          } catch (err) {
            // eslint-disable-next-line no-console
            console.warn('[Autosave] Server save failed, trying file handle', err);
          }
        }
        
        // Fallback to file handle if server save failed or no folder selected
        if (fileHandle) {
          const writable = await fileHandle.createWritable();
          await writable.write(content);
          await writable.close();
          setLastAutoSaveAt(Date.now());
        }
      } catch (e) {
        // eslint-disable-next-line no-console
        console.warn('[Autosave] Failed to write file', e);
      } finally {
        setIsAutoSaving(false);
      }
    }, 3000); // 3s debounce

    return () => {
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }
    };
  }, [nodes, edges, scriptName, fileHandle, folderPath, generatePythonScript]);

  // Best-effort save before closing/reloading the page
  useEffect(() => {
    const handleBeforeUnload = async () => {
      const content = generatePythonScript();
      try {
        localStorage.setItem('ncpipe_autosave_script', JSON.stringify({ name: scriptName || 'my_script.py', content }));
      } catch {}
      
      // Try server save first if folder available
      if (folderPath) {
        try {
          const fileName = scriptName.endsWith('.py') ? scriptName : `${scriptName}.py`;
          const filePath = `${folderPath}/${fileName}`;
          
          await axios.post('http://localhost:8000/save-script', {
            file_path: filePath,
            content: content
          });
        } catch {}
      } else if (fileHandle) {
        try {
          const writable = await fileHandle.createWritable();
          await writable.write(content);
          await writable.close();
        } catch {}
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [fileHandle, folderPath, scriptName, generatePythonScript]);

  const saveGraphJson = useCallback(() => {
    const ns = Array.isArray(nodes) ? nodes : [];
    const es = Array.isArray(edges) ? edges : [];
    const payload = {
      meta: { exportedAt: new Date().toISOString(), name: scriptName.replace(/\.py$/, '') },
      nodes: ns.map(n => ({
        id: n.id,
        label: n.data?.label,
        displayName: n.data?.displayName,
        inputs: n.data?.inputs || {},
        variables: n.data?.variables || [],
        position: n.position,
      })),
      edges: es.map(e => ({ id: e.id, source: e.source, target: e.target, type: e.type })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const jsonName = scriptName.endsWith('.py') ? scriptName.replace(/\.py$/, '.json') : 'graph.json';
    saveAs(blob, jsonName);
  }, [nodes, edges, scriptName]);

  const executeGraph = async () => {
    try {
      const response = await axios.post("http://localhost:8000/execute-graph", { nodes, edges });
      setResults(response.data?.results || null);
    } catch (error) {
      console.error("Execution failed:", error);
    }
  };

  const handleRunScript = useCallback(async () => {
    if (isRunning) return;
    setIsRunning(true);
    try {
      await executeGraph();
    } finally {
      setIsRunning(false);
    }
  }, [isRunning, executeGraph]);

  const updateResourceData = useCallback(async () => {
    try {
      const response = await axios.get("http://localhost:8000/system-resources");
      setResourceData(response.data);
    } catch (error) {
      console.error("Failed to fetch resource data:", error.message);
    }
  }, []);

  useEffect(() => {
    const interval = setInterval(updateResourceData, 5000);
    updateResourceData();
    return () => clearInterval(interval);
  }, [updateResourceData]);

  useEffect(() => {
    const closedByCleanup = { current: false };
  const ws = new WebSocket("ws://localhost:8000/realtime-updates");
    wsRef.current = ws;

    ws.onopen = () => {
      console.log("WebSocket connection established");
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        console.log("Real-time update received:", data);
      } catch {
        console.log("Real-time update received:", event.data);
      }
    };

    ws.onerror = (error) => {
      // React 18 StrictMode: effect runs twice in dev; first mount may be closed immediately by cleanup
      // before onopen fires, producing a spurious error event. We ignore it when closed by cleanup.
      if (closedByCleanup.current) return;
      console.error("WebSocket error:", error);
    };

    return () => {
      closedByCleanup.current = true;
      try {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      } catch {}
      wsRef.current = null;
    };
  }, []);

  const onNodesChangeFiltered = useCallback((changes) => {
    const filteredChanges = changes.filter(change => !(change.type === 'position' && change.id === resizingNodeId));
    onNodesChange(filteredChanges);
  }, [resizingNodeId, onNodesChange]);

  const clearFilter = useCallback(() => {
    setFilteredFunctions(null);
    setFilterType(null);
  }, []);

  const onNodePropsChange = (nodeId, newProps) => {
    const currentNodes = Array.isArray(nodes) ? nodes : [];
    setNodes(currentNodes.map((node) => (node.id === nodeId ? { ...node, data: { ...node.data, ...newProps } } : node)));
  };

  // Manual connection mode: clicking source/target handles handled by React Flow default drag.

  const handleNodePropsChange = useCallback((nodeId, newProps) => {
    const currentNodes = Array.isArray(nodes) ? nodes : [];
    setNodes(currentNodes.map(n => n.id === nodeId ? { ...n, data: { ...n.data, ...newProps } } : n));
  }, [nodes, setNodes]);

  // Click-to-connect: called by nodes when a handle is clicked
  const handleHandleClick = useCallback((nodeId, handleId) => {
    setConnectSource(prev => {
      // If no previous source, start connection
      if (!prev) {
        return { nodeId, handleId };
      }
      // If clicking same handle again, cancel
      if (prev.nodeId === nodeId && prev.handleId === handleId) {
        return null;
      }
      // If previous is a source and current is a target, or vice versa, create edge
      const isPrevSource = prev.handleId === 'output';
      const isCurrTarget = handleId === 'input';
      const isPrevTarget = prev.handleId === 'input';
      const isCurrSource = handleId === 'output';
      if ((isPrevSource && isCurrTarget) || (isPrevTarget && isCurrSource)) {
        const source = isPrevSource ? prev.nodeId : nodeId;
        const target = isPrevSource ? nodeId : prev.nodeId;
        if (source !== target) {
          // Avoid duplicate edges
            const exists = (Array.isArray(edges) ? edges : []).some(e => e.source === source && e.target === target);
            if (!exists) {
              addConnection({ source, sourceHandle: 'output', target, targetHandle: 'input' });
            }
        }
        return null; // reset
      }
      // Otherwise switch to new start point
      return { nodeId, handleId };
    });
  }, [addConnection, edges]);

  // Whole-node click connection: click one node (becomes source), then another to create edge
  const handleNodeClick = useCallback((event, node) => {
    setConnectSource(prev => {
      if (!prev) return { nodeId: node.id, handleId: 'output' };
      if (prev.nodeId === node.id) return null; // toggle off
      // create edge prev -> node
      const exists = (Array.isArray(edges) ? edges : []).some(e => e.source === prev.nodeId && e.target === node.id);
      if (!exists) {
        addConnection({ source: prev.nodeId, sourceHandle: 'output', target: node.id, targetHandle: 'input' });
      }
      return null;
    });
  }, [edges, addConnection]);

  // ESC to cancel
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setConnectSource(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <TopToolbar 
        isRunning={isRunning}
        onRunScript={handleRunScript}
        resourceData={resourceData}
        scriptName={scriptName}
        setScriptName={setScriptName}
        savePythonScript={savePythonScript}
        isAutoSaving={isAutoSaving}
        lastAutoSaveAt={lastAutoSaveAt}
        onImportJSON={onImportJSON}
        fileInputRef={fileInputRef}
      />
      <div style={{ display: 'flex', flex: 1, marginTop: '60px' }}>
        <FloatingDashboard 
          folderPath={folderPath}
          handleFolderSelect={handleFolderSelect}
          folderInputRef={folderInputRef}
          loading={loading}
          fileList={fileList}
          onDragStart={onDragStart}
          filteredFunctions={filteredFunctions}
          filterType={filterType}
          clearFilter={clearFilter}
        />
        <div style={{ flexGrow: 1, position: 'relative' }} ref={flowRef} onDrop={onDrop} onDragOver={onDragOver}>
          <ReactFlow
            nodes={safeNodes.map(node => ({
              ...node,
              data: {
                ...node.data,
                onResizeStateChange: handleNodeResizeStateChange,
                onNodePropsChange: handleNodePropsChange,
                onHandleClick: handleHandleClick,
                highlightedHandle: connectSource && connectSource.nodeId === node.id ? { nodeId: node.id, handleId: connectSource.handleId } : {},
                isSourceSelected: connectSource && connectSource.nodeId === node.id,
              }
            }))}
            edges={safeEdges}
              defaultEdgeOptions={{ type: 'styled' }}
            onNodesChange={onNodesChangeFiltered}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onInit={setReactFlowInstance}
            onPaneClick={cancelConnection}
            onNodeClick={handleNodeClick}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            zoomOnScroll={false}
            panOnScroll={false}
            fitView
          >
            <MiniMap />
            <Controls />
            <Background />
          </ReactFlow>
          {/* Custom preview removed: rely on native React Flow drag connections */}
          {results && (
            <div style={{ position: 'absolute', bottom: 10, left: 10 }}>
              <h3>Results</h3>
              <pre>{JSON.stringify(results, null, 2)}</pre>
            </div>
          )}
          <AssistantPanel 
            nodes={safeNodes} 
            edges={safeEdges} 
            folderPath={folderPath}
            onGraphModified={(newNodes, newEdges) => {
              setNodes(newNodes);
              setEdges(newEdges);
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default App;
