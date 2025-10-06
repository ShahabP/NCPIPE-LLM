// Hook to supply style object for edges based on state
// States: default, hover, selected
// Additional flag: animated
export default function useEdgeStyle({ state = 'default', animated = false }) {
  const base = {
    fill: 'none',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    transition: 'stroke 120ms ease, stroke-width 120ms ease, filter 120ms ease',
  };
  const palette = {
    default: 'var(--edge-color, #6366f1)',
    hover: 'var(--edge-hover-color, #818cf8)',
    selected: 'var(--edge-selected-color, #f472b6)'
  };
  const widths = {
    default: 3.5,
    hover: 5,
    selected: 5.5
  };
  const color = palette[state] || palette.default;
  const strokeWidth = widths[state] || widths.default;
  const style = {
    ...base,
    stroke: color,
    strokeWidth,
    filter: state === 'selected' ? 'drop-shadow(0 0 4px rgba(244,114,182,0.6))' : 'drop-shadow(0 1px 2px rgba(0,0,0,0.15))'
  };
  if (animated) {
    style.strokeDasharray = '6 4';
    style.animation = 'edge-dash 1s linear infinite';
  }
  return style;
}
