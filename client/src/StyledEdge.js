import React, { useState, useMemo, useEffect } from 'react';
import { getBezierPath } from 'react-flow-renderer';
import useEdgeStyle from './useEdgeStyle';

// Edge props from react-flow v10 custom edge API
let warnedInvalidPath = false;

export default function StyledEdge(props) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected, markerEnd } = props;
  const [hovered, setHovered] = useState(false);

  const [edgePath, labelX, labelY] = useMemo(() => {
    const nums = [sourceX, sourceY, targetX, targetY];
    const invalid = nums.some(n => typeof n !== 'number' || Number.isNaN(n));
    if (invalid) {
      // eslint-disable-next-line no-console
      console.warn('[StyledEdge] invalid coordinates, using fallback line', { sourceX, sourceY, targetX, targetY });
      const sx = typeof sourceX === 'number' ? sourceX : 0;
      const sy = typeof sourceY === 'number' ? sourceY : 0;
      const tx = typeof targetX === 'number' ? targetX : sx + 40;
      const ty = typeof targetY === 'number' ? targetY : sy;
      return [`M${sx},${sy} L${tx},${ty}`, (sx + tx) / 2, (sy + ty) / 2];
    }
    try {
      const pathInfo = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
      const path = pathInfo[0];
      // Basic path validity: must start with 'M' and contain coordinates, no trailing incomplete commands
      if (typeof path !== 'string' || !/^M[-0-9.,\sCQSTLA]+$/i.test(path)) {
        if (!warnedInvalidPath) {
          warnedInvalidPath = true; // eslint-disable-next-line no-console
          console.warn('[StyledEdge] Bezier path malformed, using fallback once', { path });
        }
        return [`M${sourceX},${sourceY} L${targetX},${targetY}`, pathInfo[1], pathInfo[2]];
      }
      return [path, pathInfo[1], pathInfo[2]];
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error('[StyledEdge] getBezierPath failed, fallback line', e);
      return [`M${sourceX},${sourceY} L${targetX},${targetY}`, (sourceX + targetX) / 2, (sourceY + targetY) / 2];
    }
  }, [sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition]);

  const state = selected ? 'selected' : hovered ? 'hover' : 'default';
  const style = useEdgeStyle({ state, animated: data?.animated });

  useEffect(() => {
    // eslint-disable-next-line no-console
    console.log(`[StyledEdge render] id=${id} state=${state}`);
  }, [id, state]);

  return (
    <g className={`styled-edge ${selected ? 'selected' : ''}`} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <path id={id} d={edgePath} style={style} markerEnd={markerEnd} />
      {data?.label && (
        <foreignObject x={labelX - 50} y={labelY - 12} width={100} height={24} style={{ overflow: 'visible', pointerEvents: 'none' }}>
          <div style={{
            fontSize: 10,
            background: 'var(--edge-label-bg, rgba(30,41,59,0.75))',
            color: 'var(--edge-label-color, #fff)',
            padding: '2px 6px',
            borderRadius: 6,
            textAlign: 'center',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            border: '1px solid rgba(255,255,255,0.15)',
            boxShadow: '0 2px 4px rgba(0,0,0,0.25)',
            pointerEvents: 'auto'
          }}>
            {data.label}
          </div>
        </foreignObject>
      )}
    </g>
  );
}
