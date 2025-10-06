import React, { useState, useCallback, useEffect } from "react";
import { Handle, Position } from "react-flow-renderer";
import './CustomNode.css';

const CustomNode = ({ id, data, selected, type }) => {
  const highlightedHandle = data.highlightedHandle || {};
  const variables = data.variables || [];
  const metadata = data.metadata || {};

  const [inputs, setInputs] = useState(() => {
    const initialInputs = {};
    variables.forEach(variable => {
      const [varName, defaultValue] = variable.replace(/"/g, '').split(':').map(v => v.trim());
      initialInputs[varName] = data.inputs?.[varName] || defaultValue || '';
    });
    return initialInputs;
  });

  const [isExpanded, setIsExpanded] = useState(false);
  // Removed connectable/tag logic for manual line drawing mode
  const [isEditingName, setIsEditingName] = useState(false);
  const [displayName, setDisplayName] = useState(data.displayName || data.label);
  const [size, setSize] = useState({ width: data.width || 250, height: data.height || 150 });
  const [isResizing, setIsResizing] = useState(false);
  const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, width: 0, height: 0 });

  const handleInputChange = (variable, value) => {
    const updatedInputs = {
      ...inputs,
      [variable]: value,
    };
    setInputs(updatedInputs);
    if (data.onNodePropsChange) {
      data.onNodePropsChange(id, { inputs: updatedInputs });
    }
  };

  const toggleExpand = () => {
    setIsExpanded(!isExpanded);
  };

  const handleInputClick = () => {};
  const handleOutputClick = () => {};

  const handleNameClick = (e) => {
    e.stopPropagation();
    setIsEditingName(true);
  };

  const handleNameChange = (e) => {
    const newName = e.target.value;
    setDisplayName(newName);
    if (data.onNodePropsChange) {
      data.onNodePropsChange(id, { displayName: newName });
    }
  };

  const handleNameSubmit = (e) => {
    if (e.key === 'Enter' || e.type === 'blur') {
      setIsEditingName(false);
    }
  };

  // Tag inputs removed (reverting to manual connection mode)

  const handleResizeMouseDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsResizing(true);
    if (data.onResizeStateChange) {
      data.onResizeStateChange(id, true);
    }
    setResizeStart({
      x: e.clientX,
      y: e.clientY,
      width: size.width,
      height: size.height
    });
  };

  const handleMouseMove = useCallback((e) => {
    if (isResizing) {
      const newWidth = Math.max(200, resizeStart.width + (e.clientX - resizeStart.x));
      const newHeight = Math.max(120, resizeStart.height + (e.clientY - resizeStart.y));
      setSize({ width: newWidth, height: newHeight });
      if (data.onNodePropsChange) {
        data.onNodePropsChange(id, { width: newWidth, height: newHeight });
      }
    }
  }, [isResizing, resizeStart, data, id]);

  const handleMouseUp = useCallback(() => {
    setIsResizing(false);
    if (data.onResizeStateChange) {
      data.onResizeStateChange(id, false);
    }
  }, [data, id]);

  useEffect(() => {
    if (isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isResizing, handleMouseMove, handleMouseUp]);

  // Log handle events
  const handleInputMouseDown = (e) => {
    e.stopPropagation();
    if (data.onHandleClick) data.onHandleClick(id, 'input');
  };
  const handleOutputMouseDown = (e) => {
    e.stopPropagation();
    if (data.onHandleClick) data.onHandleClick(id, 'output');
  };

  const isSourceSelected = data.isSourceSelected;
  return (
    <div 
      className={`custom-node ${selected ? 'selected' : ''}`}
      style={{
        width: size.width,
        height: size.height,
        position: 'relative',
        boxShadow: isSourceSelected ? '0 0 0 3px #6366f1 inset' : undefined,
        transition: 'box-shadow 120ms'
      }}
    >
      <div className="node-function-header">
        <div className="function-name" onClick={handleNameClick}>
          {isEditingName ? (
            <input
              type="text"
              value={displayName}
              onChange={handleNameChange}
              onKeyDown={handleNameSubmit}
              onBlur={handleNameSubmit}
              autoFocus
              style={{
                background: 'transparent',
                border: '1px solid #ccc',
                borderRadius: '4px',
                padding: '2px 6px',
                fontSize: 'inherit',
                fontWeight: 'inherit',
                color: 'inherit',
                width: '100%',
                minWidth: '120px',
                maxWidth: '100%',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}
            />
          ) : (
            <span style={{ 
              cursor: 'pointer',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              display: 'block',
              maxWidth: '100%'
            }} title={`Original function: ${data.label}`}>
              {displayName}
            </span>
          )}
        </div>
        {metadata.block_type && metadata.block_type !== 'unknown' && (
          <div className="block-type">{metadata.block_type}</div>
        )}
        {metadata.pipeline_position > 0 && (
          <div className="pipeline-position">Position: {metadata.pipeline_position}</div>
        )}
      </div>
      <div className="node-body" style={{ height: 'calc(100% - 40px)' }}>
        {/* Always show input and output handles for connection */}
        <Handle
          type="target"
          position={Position.Left}
          id="input"
          style={{
            background: highlightedHandle.nodeId === id && highlightedHandle.handleId === 'input' ? '#22c55e' : '#6366f1',
            border: '2px solid #222',
          }}
          onMouseDown={handleInputMouseDown}
        >
          <span style={{ fontSize: '10px', color: '#222', background: '#fff', borderRadius: '3px', padding: '1px 3px', position: 'absolute', left: '-40px', top: '-8px' }}>input</span>
        </Handle>
        <Handle
          type="source"
          position={Position.Right}
          id="output"
          style={{
            background: highlightedHandle.nodeId === id && highlightedHandle.handleId === 'output' ? '#22c55e' : '#6366f1',
            border: '2px solid #222',
          }}
          onMouseDown={handleOutputMouseDown}
        >
          <span style={{ fontSize: '10px', color: '#222', background: '#fff', borderRadius: '3px', padding: '1px 3px', position: 'absolute', right: '-40px', top: '-8px' }}>output</span>
        </Handle>
        <div className="input-label" onClick={handleInputClick} style={{
          position: 'absolute',
          left: '12px',
          top: '50%',
          transform: 'translateY(-50%)',
          fontSize: '12px',
          color: '#666',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          maxWidth: '60px',
          overflow: 'hidden',
          textOverflow: 'ellipsis'
        }}>
          Input
          {metadata.input_folders && metadata.input_folders.length > 0 && (
            <div className="folder-info" style={{ 
              fontSize: '10px', 
              marginTop: '2px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              maxWidth: '60px'
            }}>
              {metadata.input_folders.join(', ')}
            </div>
          )}
        </div>
        <div className="center-section" style={{ 
          height: '100%', 
          display: 'flex', 
          flexDirection: 'column',
          padding: '10px 30px'
        }}>
          <div className="original-function-name" style={{
            fontSize: '11px',
            color: '#666',
            textAlign: 'center',
            marginBottom: '8px',
            padding: '2px 4px',
            fontStyle: 'italic',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: '100%'
          }}>
            {data.label}
          </div>
          {/* Tag inputs removed */}
          <div style={{ flex: 1 }}></div>
          <div className="variables-section" style={{ marginTop: 'auto' }}>
            <div className="variables-toggle" onClick={toggleExpand}>
              <span className={`triangle ${isExpanded ? 'expanded' : ''}`}>▶</span>
              <span className="variables-text">Variables</span>
            </div>
            {isExpanded && (
              <div className="variables-content">
                <table className="variable-table">
                  <tbody>
                    {variables.map((variable) => {
                      const [varName] = variable.replace(/"/g, '').split(':').map(v => v.trim());
                      return (
                        <tr key={varName}>
                          <td className="variable-name">{varName}</td>
                          <td className="variable-input">
                            <input
                              type="text"
                              value={inputs[varName] || ''}
                              onChange={(e) => handleInputChange(varName, e.target.value)}
                              placeholder="Enter value"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
        <div className="output-label" onClick={handleOutputClick} style={{
          position: 'absolute',
          right: '12px',
          top: '50%',
          transform: 'translateY(-50%)',
          fontSize: '12px',
          color: '#666',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          maxWidth: '60px',
          overflow: 'hidden',
          textOverflow: 'ellipsis'
        }}>
          Output
          {metadata.output_folders && metadata.output_folders.length > 0 && (
            <div className="folder-info" style={{ 
              fontSize: '10px', 
              marginTop: '2px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              maxWidth: '60px'
            }}>
              {metadata.output_folders.join(', ')}
            </div>
          )}
        </div>
      </div>
      <div 
        className="node-resize-handle"
        onMouseDown={handleResizeMouseDown}
        style={{
          position: 'absolute',
          bottom: 0,
          right: 0,
          width: '20px',
          height: '20px',
          cursor: 'se-resize',
          zIndex: 1001,
          userSelect: 'none',
          pointerEvents: 'all'
        }}
        title="Drag to resize node"
      />
    </div>
  );
};

function areEqual(prevProps, nextProps) {
  if (prevProps.id !== nextProps.id) return false;
  if (prevProps.selected !== nextProps.selected) return false;
  if (prevProps.type !== nextProps.type) return false;
  const pd = prevProps.data || {};
  const nd = nextProps.data || {};
  if (pd.label !== nd.label) return false;
  if (pd.displayName !== nd.displayName) return false;
  if ((pd.width || 0) !== (nd.width || 0)) return false;
  if ((pd.height || 0) !== (nd.height || 0)) return false;
  const ph = (pd.highlightedHandle || {});
  const nh = (nd.highlightedHandle || {});
  if (ph.nodeId !== nh.nodeId || ph.handleId !== nh.handleId) return false;
  // Shallow-compare inputs so variable edits still update
  const pInputs = pd.inputs || {};
  const nInputs = nd.inputs || {};
  const pKeys = Object.keys(pInputs);
  const nKeys = Object.keys(nInputs);
  if (pKeys.length !== nKeys.length) return false;
  for (let k of pKeys) {
    if (pInputs[k] !== nInputs[k]) return false;
  }
  return true;
}

export default React.memo(CustomNode, areEqual);
