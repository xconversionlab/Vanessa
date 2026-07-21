import { COACHING_DIMENSION_LABELS } from "@/types/coaching";
import type { CoachingDimension } from "@/types/coaching";

/**
 * Hand-built SVG radar chart (Module 9) — no charting library, per the
 * instruction's "prefer simple SVG... avoid heavy visualization
 * libraries unless clearly justified." Renders the 9 real tracked
 * dimensions (DL-019), each score 1-10 mapped to a point on its own
 * axis, connected into a polygon.
 */
export function RadarChart({
  scores,
  size = 280,
}: {
  scores: Partial<Record<CoachingDimension, number>>;
  size?: number;
}) {
  const dimensions = Object.keys(COACHING_DIMENSION_LABELS) as CoachingDimension[];
  const center = size / 2;
  const maxRadius = size / 2 - 40;
  const angleStep = (2 * Math.PI) / dimensions.length;

  function pointFor(index: number, value: number) {
    const angle = index * angleStep - Math.PI / 2;
    const radius = (value / 10) * maxRadius;
    return { x: center + radius * Math.cos(angle), y: center + radius * Math.sin(angle) };
  }

  const polygonPoints = dimensions
    .map((dim, i) => {
      const value = scores[dim] ?? 0;
      const { x, y } = pointFor(i, value);
      return `${x},${y}`;
    })
    .join(" ");

  const gridRings = [2, 4, 6, 8, 10];

  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label="Coaching scorecard radar chart">
      {gridRings.map((ring) => {
        const ringPoints = dimensions
          .map((_, i) => {
            const { x, y } = pointFor(i, ring);
            return `${x},${y}`;
          })
          .join(" ");
        return (
          <polygon
            key={ring}
            points={ringPoints}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.1}
            className="text-text-secondary"
          />
        );
      })}

      {dimensions.map((dim, i) => {
        const { x, y } = pointFor(i, 10);
        return (
          <line
            key={dim}
            x1={center}
            y1={center}
            x2={x}
            y2={y}
            stroke="currentColor"
            strokeOpacity={0.1}
            className="text-text-secondary"
          />
        );
      })}

      <polygon
        points={polygonPoints}
        fill="currentColor"
        fillOpacity={0.15}
        stroke="currentColor"
        strokeWidth={2}
        className="text-accent-primary"
      />

      {dimensions.map((dim, i) => {
        const value = scores[dim] ?? 0;
        const { x, y } = pointFor(i, value);
        return <circle key={dim} cx={x} cy={y} r={3} fill="currentColor" className="text-accent-primary" />;
      })}

      {dimensions.map((dim, i) => {
        const labelPoint = pointFor(i, 12.5);
        return (
          <text
            key={dim}
            x={labelPoint.x}
            y={labelPoint.y}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={10}
            fill="currentColor"
            className="text-text-secondary"
          >
            {COACHING_DIMENSION_LABELS[dim]}
          </text>
        );
      })}
    </svg>
  );
}
