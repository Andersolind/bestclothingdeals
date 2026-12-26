export default function SparklineSvg({ points = [], width = 84, height = 24, color = 'var(--brand)' }) {
  if (!points || points.length < 2) return null;

  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(1, max - min);
  const padY = 4;
  const padX = 3;
  const coords = points.map((val, idx) => ({
    x: padX + (idx / (points.length - 1)) * (width - padX * 2),
    y: padY + ((max - val) / span) * (height - padY * 2),
  }));

  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const lastPoint = coords[coords.length - 1] || { x: 0, y: 0 };

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polylinePoints}
      />
      <circle cx={lastPoint.x} cy={lastPoint.y} r="2.8" fill={color} />
    </svg>
  );
}
