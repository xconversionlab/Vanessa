import type { TrendPoint } from "@/types/coaching";

/** Hand-built SVG line chart (Module 9) — overall score across calls
 * over time. No charting library, same reasoning as RadarChart. */
export function TrendChart({
  points,
  width = 600,
  height = 160,
}: {
  points: TrendPoint[];
  width?: number;
  height?: number;
}) {
  if (points.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-text-secondary">
        Not enough coached calls yet to show a trend.
      </div>
    );
  }

  const padding = 24;
  const chartWidth = width - padding * 2;
  const chartHeight = height - padding * 2;

  const xFor = (i: number) => padding + (points.length === 1 ? chartWidth / 2 : (i / (points.length - 1)) * chartWidth);
  const yFor = (score: number) => padding + chartHeight - (score / 10) * chartHeight;

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${xFor(i)} ${yFor(p.overallScore)}`).join(" ");

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img" aria-label="Overall coaching score trend over time" preserveAspectRatio="xMidYMid meet">
      {[2, 4, 6, 8, 10].map((gridScore) => (
        <line
          key={gridScore}
          x1={padding}
          y1={yFor(gridScore)}
          x2={width - padding}
          y2={yFor(gridScore)}
          stroke="currentColor"
          strokeOpacity={0.08}
          className="text-text-secondary"
        />
      ))}

      <path d={linePath} fill="none" stroke="currentColor" strokeWidth={2} className="text-accent-primary" />

      {points.map((p, i) => (
        <circle key={p.interactionId} cx={xFor(i)} cy={yFor(p.overallScore)} r={3.5} fill="currentColor" className="text-accent-primary" />
      ))}
    </svg>
  );
}
