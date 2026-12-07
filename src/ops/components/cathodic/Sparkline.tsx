/**
 * Sparkline — inline SVG polyline micro-trend for the readings table.
 * Stateless, no chart library. Y is normalised per series (min/max of its own
 * readings); a flat series draws a centre line; fewer than 2 points draws
 * nothing and never throws.
 */

import type { ReadingSeriesPoint } from "@/ops/lib/integrity/selectors"
import { cn } from "@/ops/lib/cn"

export interface SparklineProps {
	/** Series sorted ascending by time. May be empty or have one point. */
	series: ReadingSeriesPoint[]
	width?: number
	height?: number
	/** Draw in the critical color when the point is degrading. */
	degrading?: boolean
	/** Accessible label for the svg. */
	label?: string
}

export function Sparkline({
	series,
	width = 64,
	height = 20,
	degrading = false,
	label,
}: SparklineProps) {
	let points = ""

	if (series.length >= 2) {
		const potentials = series.map((pt) => pt.potentialV)
		const minV = Math.min(...potentials)
		const maxV = Math.max(...potentials)
		const range = maxV - minV

		points = series
			.map((pt, i) => {
				const x = (i / (series.length - 1)) * width
				// Less negative (worse protection) is drawn higher.
				const y = range === 0 ? height / 2 : height - ((pt.potentialV - minV) / range) * height
				return `${x.toFixed(1)},${y.toFixed(1)}`
			})
			.join(" ")
	}

	return (
		<svg
			viewBox={`0 0 ${width} ${height}`}
			width={width}
			height={height}
			role="img"
			aria-label={label ?? "Tendencia del potencial"}
			className={cn("block overflow-visible", degrading ? "text-ops-critical" : "text-primary")}
		>
			<polyline
				points={points}
				fill="none"
				stroke="currentColor"
				strokeWidth={1.5}
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	)
}
