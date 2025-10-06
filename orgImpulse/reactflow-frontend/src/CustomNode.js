import React, { useState, useCallback, useEffect } from "react";
import { Handle, Position } from "react-flow-renderer";
import './CustomNode.css';

const CustomNode = ({ id, data, selected, type }) => {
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
  const [showConnectable, setShowConnectable] = useState(false);
  const [connectableNodes, setConnectableNodes] = useState({ inputs: [], outputs: [] });
  const [filterType, setFilterType] = useState(null); // 'input' or 'output'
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
    data.inputs = updatedInputs;
  };

  const toggleExpand = () => {
    setIsExpanded(!isExpanded);
  };

  const toggleConnectable = async (type = null) => {
    if (!showConnectable && data.folderPath) {
      try {
        const response = await window.axios.post("http://localhost:8000/get-connectable-functions", {
          function_name: data.label,
          folder_path: data.folderPath,
        });
        setConnectableNodes(response.data.connectable);
        setFilterType(type);
        setShowConnectable(true);
        if (data.onHandleClick) {
          const targetFunctions = type === 'input' ? response.data.connectable.inputs : response.data.connectable.outputs;
          data.onHandleClick(type, targetFunctions);
        }
        return response.data.connectable;
      } catch (error) {
        console.error("Failed to get connectable functions:", error);
        return { inputs: [], outputs: [] };
      }
    } else if (showConnectable && type === filterType) {
      setShowConnectable(false);
      setFilterType(null);
      if (data.onHandleClick) {
        data.onHandleClick(null, null);
      }
    } else if (showConnectable && type !== filterType) {
      setFilterType(type);
      if (data.onHandleClick) {
        const targetFunctions = type === 'input' ? connectableNodes.inputs : connectableNodes.outputs;
        data.onHandleClick(type, targetFunctions);
      }
    } else {
      setShowConnectable(!showConnectable);
      setFilterType(type);
      if (data.onHandleClick) {
        data.onHandleClick(type, type === 'input' ? connectableNodes.inputs : connectableNodes.outputs);
      }
    }
  };

  const handleInputClick = async (e) => {
    e.stopPropagation();
    await toggleConnectable('input');
  };

  const handleOutputClick = async (e) => {
    e.stopPropagation();
    await toggleConnectable('output');
  };

  const handleNameClick = (e) => {
    e.stopPropagation();
    setIsEditingName(true);
  };

  const handleNameChange = (e) => {
    const newName = e.target.value;
    setDisplayName(newName);
    data.displayName = newName;
  };

  const handleNameSubmit = (e) => {
    if (e.key === 'Enter' || e.type === 'blur') {
      setIsEditingName(false);
    }
  };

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
      data.width = newWidth;
      data.height = newHeight;
    }
  }, [isResizing, resizeStart, data]);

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
  const handleInputMouseDown = () => {
    console.log(`Input handle mouse down on node ${id}`);
  };
  const handleOutputMouseDown = () => {
    console.log(`Output handle mouse down on node ${id}`);
  };

  return (
    <div 
      className={`custom-node ${selected ? 'selected' : ''}`}
      style={{
        width: size.width,
        height: size.height,
        position: 'relative'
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
          style={{ background: '#6366f1' }}
          onMouseDown={handleInputMouseDown}
        />
        <Handle
          type="source"
          position={Position.Right}
          id="output"
          style={{ background: '#6366f1' }}
          onMouseDown={handleOutputMouseDown}
        />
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

export default CustomNode;
