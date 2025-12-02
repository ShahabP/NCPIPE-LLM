import React, { useState } from 'react';
import './AssistantPanel.css';
import axios from 'axios';

export default function AssistantPanel({ nodes, edges, folderPath, onGraphModified }) {
  const [messages, setMessages] = useState([]); // {role: 'user'|'assistant', content: string, modifiedGraph?: object}
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [includeCode, setIncludeCode] = useState(false);
  const [modifyMode, setModifyMode] = useState(false); // Toggle between chat and modify mode

  const sendMessage = async () => {
    if (!input.trim()) return;
    const userMsg = { role: 'user', content: input.trim() };
    setMessages(m => [...m, userMsg]);
    setInput('');
    setLoading(true);
    setError(null);
    
    try {
      if (modifyMode) {
        // Graph modification mode
        const resp = await axios.post('http://localhost:8000/modify-graph', {
          instruction: userMsg.content,
          nodes,
          edges,
          folder_path: folderPath
        });
        
        if (resp.data.status === 'success') {
          const assistantMsg = {
            role: 'assistant',
            content: '✅ Graph modified successfully! Click "Apply Changes" to update the canvas.',
            modifiedGraph: {
              nodes: resp.data.nodes,
              edges: resp.data.edges,
              metadata: resp.data.metadata
            }
          };
          setMessages(m => [...m, assistantMsg]);
        } else {
          throw new Error(resp.data.message || 'Modification failed');
        }
      } else {
        // Regular chat mode
        const resp = await fetch('http://localhost:8000/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: userMsg.content,
            nodes,
            edges,
            folder_path: folderPath,
            include_code: includeCode
          })
        });
        const data = await resp.json();
        if (!resp.ok || data.error) {
          throw new Error(data.error || 'Assistant error');
        }
        const assistantMsg = { role: 'assistant', content: data.answer };
        setMessages(m => [...m, assistantMsg]);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const applyGraphChanges = (modifiedGraph) => {
    if (onGraphModified && modifiedGraph) {
      onGraphModified(modifiedGraph.nodes, modifiedGraph.edges);
      setMessages(m => [...m, { 
        role: 'system', 
        content: '✓ Changes applied to canvas!' 
      }]);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      sendMessage();
    }
  };

  return (
    <div className="assistant-panel">
      <div className="assistant-header">
        Pipeline Assistant
        <button 
          className={`mode-toggle ${modifyMode ? 'active' : ''}`}
          onClick={() => setModifyMode(!modifyMode)}
          title={modifyMode ? 'Switch to Chat Mode' : 'Switch to Modify Mode'}
        >
          {modifyMode ? '🔧 Modify' : '💬 Chat'}
        </button>
      </div>
      {modifyMode && (
        <div className="mode-banner">
          🔧 Graph Modification Mode: Describe changes you want (e.g., "add a node", "remove the last connection", "change parameter X to Y")
        </div>
      )}
      <div className="assistant-messages">
        {messages.length === 0 && (
          <div className="assistant-placeholder">
            {modifyMode 
              ? 'Tell me how to modify your graph (e.g., "add a new preprocessing node between node-1 and node-2")'
              : 'Ask anything about ordering, parameters, or next steps.'}
          </div>
        )}
        {messages.map((m, idx) => (
          <div key={idx} className={`msg msg-${m.role}`}>
            {m.content}
            {m.modifiedGraph && (
              <button 
                className="apply-changes-btn"
                onClick={() => applyGraphChanges(m.modifiedGraph)}
              >
                Apply Changes
              </button>
            )}
          </div>
        ))}
        {loading && <div className="msg msg-assistant">
          {modifyMode ? 'Modifying graph...' : 'Thinking...'}
        </div>}
        {error && <div className="assistant-error">{error}</div>}
      </div>
      {!modifyMode && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0 0.25rem 0.25rem' }}>
          <input
            id="includeCodeCtx"
            type="checkbox"
            checked={includeCode}
            onChange={e => setIncludeCode(e.target.checked)}
          />
          <label htmlFor="includeCodeCtx" style={{ fontSize: '0.8rem' }}>
            Include code context (folder must be selected)
          </label>
        </div>
      )}
      <div className="assistant-input">
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKey}
          placeholder={modifyMode 
            ? "Describe the graph modification (Cmd/Ctrl+Enter to send)"
            : "Describe your pipeline goal or question (Cmd/Ctrl+Enter to send)"}
        />
        <button disabled={loading || !input.trim()} onClick={sendMessage}>
          {modifyMode ? 'Modify' : 'Send'}
        </button>
      </div>
    </div>
  );
}
