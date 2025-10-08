import React, { useState } from 'react';
import './AssistantPanel.css';

export default function AssistantPanel({ nodes, edges, folderPath }) {
  const [messages, setMessages] = useState([]); // {role: 'user'|'assistant', content: string}
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [includeCode, setIncludeCode] = useState(false);

  const sendMessage = async () => {
    if (!input.trim()) return;
    const userMsg = { role: 'user', content: input.trim() };
    setMessages(m => [...m, userMsg]);
    setInput('');
    setLoading(true);
    setError(null);
    try {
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
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      sendMessage();
    }
  };

  return (
    <div className="assistant-panel">
      <div className="assistant-header">Pipeline Assistant</div>
      <div className="assistant-messages">
        {messages.length === 0 && <div className="assistant-placeholder">Ask anything about ordering, parameters, or next steps.</div>}
        {messages.map((m, idx) => (
          <div key={idx} className={`msg msg-${m.role}`}>{m.content}</div>
        ))}
        {loading && <div className="msg msg-assistant">Thinking...</div>}
        {error && <div className="assistant-error">{error}</div>}
      </div>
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
      <div className="assistant-input">
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKey}
          placeholder="Describe your pipeline goal or question (Cmd/Ctrl+Enter to send)"
        />
        <button disabled={loading || !input.trim()} onClick={sendMessage}>Send</button>
      </div>
    </div>
  );
}
