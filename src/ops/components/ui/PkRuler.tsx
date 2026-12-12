"use client"

import { shortStationName } from "@/ops/components/shared/stationName"
import type { Pipeline, Station } from "@/ops/lib/domain/types"
import {
	buildStationLabelLanes,
	DIAGRAM_FONT_MONO,
	DIAGRAM_FONT_PX,
	DIAGRAM_LABEL_INLINE_GAP,
	DIAGRAM_MIN_WIDTH,
	kmToX,
	SvgTextAnchor,
} from "@/ops/lib/diagrams/layout"
import { useElementWidth } from "@/ops/hooks/useElementWidth"
import { formatPk } from "@/ops/lib/format"
import { ScrollHint } from "@/ops/components/shared/ScrollHint"

// ---------------------------------------------------------------------------
// PkRuler props
// ---------------------------------------------------------------------------

export const StationLabelLayout = {
	COMPACT: "compact",
	COLLISION_FREE: "collision-free",
} as const

export const StationLabelTextAnchor = SvgTextAnchor

type StationLabelLayout = (typeof StationLabelLayout)[keyof typeof StationLabelLayout]
type StationLabelTextAnchor = (typeof StationLabelTextAnchor)[keyof typeof StationLabelTextAnchor]

interface PkRulerProps {
	pipeline: Pipeline
	stations: Station[]
	/** Opt into lane assignment where dense station labels would otherwise overlap. */
	stationLabelLayout?: StationLabelLayout
	className?: string
}

// ---------------------------------------------------------------------------
// Layout constants
// ---------------------------------------------------------------------------
/** Width used until the panel is measured (server render, jsdom). */
const FALLBACK_WIDTH = 760
const RULER_BOTTOM_SPACE = 30 // track-to-bottom space, including km labels
const H_PADDING = 40 // horizontal inset so km 0 / km max station labels never clip
const TRACK_Y = 38 // compact-layout vertical center of the pipe track
const TRACK_THICKNESS = 3 // pipe track stroke width
const MAJOR_TICK_H = 12 // major tick height (every 50 km)
const MINOR_TICK_H = 6 // minor tick height (every 10 km)
const STATION_DOT_R = 5.5 // station dot radius
const LABEL_Y_TOP = 15 // first station-label baseline above track
const LABEL_LANE_HEIGHT = 16 // single-line label height plus breathing room
const LABEL_TO_TRACK_GAP = 5 // gap from the final label lane to the track

/**
 * PkRuler — "La progresiva"
 *
 * A full-width horizontal PK ruler strip rendering the pipeline from 0 → totalLengthKm.
 * Tick marks, km labels, and station positions with node-kind callouts.
 * Pure SVG, no external dependencies.
 *
 * This is the product's visual signature: the same element appears across all
 * three modules (line view, control room, maintenance/integrity) to orient the operator.
 */
export function PkRuler({
	pipeline,
	stations,
	stationLabelLayout = StationLabelLayout.COMPACT,
	className,
}: PkRulerProps) {
	const { totalLengthKm, segments } = pipeline

	// Sort stations by km
	const sorted = [...stations].sort((a, b) => a.km - b.km)

	// Drawn 1:1: the viewBox is as wide as the panel (1 unit = 1 CSS px), so the
	// 11/12 px text keeps its real size at any width. Below DIAGRAM_MIN_WIDTH the
	// panel scrolls sideways instead of shrinking the text.
	const [panelRef, panelWidth] = useElementWidth<HTMLDivElement>(FALLBACK_WIDTH)
	const vbWidth = Math.max(panelWidth, DIAGRAM_MIN_WIDTH)

	// Shared km→x mapping (same helper FlowDiagram/PipelineMap use) so the ruler
	// stays in lockstep with the rest of the diagrams. minKm=0, padding=H_PADDING.
	const xOf = (km: number) => kmToX(km, 0, totalLengthKm, vbWidth, H_PADDING)
	const collisionFree = stationLabelLayout === StationLabelLayout.COLLISION_FREE
	const labelPlacements = collisionFree
		? buildStationLabelLanes(sorted, (station) => xOf(station.km), {
				left: 0,
				right: vbWidth,
			})
		: []
	const placementByStationId = new Map(
		labelPlacements.map((placement) => [placement.stationId, placement])
	)
	const laneCount = collisionFree
		? Math.max(1, ...labelPlacements.map((placement) => placement.lane + 1))
		: 1
	const trackY = collisionFree
		? LABEL_Y_TOP + laneCount * LABEL_LANE_HEIGHT + LABEL_TO_TRACK_GAP
		: TRACK_Y
	const vbHeight = trackY + RULER_BOTTOM_SPACE
	const kmLabelY = vbHeight - 4

	// Tick generation
	const ticks: { km: number; major: boolean }[] = []
	for (let k = 0; k <= totalLengthKm; k += 10) {
		ticks.push({ km: k, major: k % 50 === 0 })
	}

	// Segment fill colors — subtle tint to show terrain zones
	const segmentTints = ["rgba(24, 24, 27, 0.025)", "rgba(24, 24, 27, 0.0)"]

	return (
		<div
			className={`bg-card w-full overflow-hidden rounded-lg border ${className ?? ""}`}
			role={collisionFree ? undefined : "img"}
			aria-label={`Progresiva del oleoducto — ${totalLengthKm} km total`}
		>
			{/* Section header */}
			<div className="flex flex-wrap items-center justify-between gap-x-3 px-4 pt-2.5 pb-1">
				<span className="text-foreground/75 text-[13px] font-medium tracking-wide uppercase">
					La progresiva — pk 0 → pk {totalLengthKm}
				</span>
				<span
					className="text-muted-foreground text-[13px]"
					style={{ fontFamily: "var(--font-geist-mono), monospace" }}
				>
					{pipeline.name} · ∅{pipeline.diameterInches}&quot; · {sorted.length} estaciones
				</span>
			</div>

			{/* SVG ruler, drawn 1:1 with the panel width; scrolls sideways when narrower than the minimum. */}
			<ScrollHint />
			<div ref={panelRef} className="overflow-x-auto">
				<svg
					width={vbWidth}
					height={vbHeight}
					viewBox={`0 0 ${vbWidth} ${vbHeight}`}
					className="block"
					role={collisionFree ? "group" : undefined}
					aria-label={
						collisionFree ? `Progresiva del oleoducto — ${totalLengthKm} km total` : undefined
					}
				>
					{/* Segment tints */}
					{segments.map((seg, i) => (
						<rect
							key={seg.id}
							x={xOf(seg.fromKm)}
							y={0}
							width={xOf(seg.toKm) - xOf(seg.fromKm)}
							height={vbHeight}
							fill={segmentTints[i % segmentTints.length]}
						/>
					))}

					{/* Segment boundary lines */}
					{segments.slice(0, -1).map((seg) => (
						<line
							key={`boundary-${seg.id}`}
							x1={xOf(seg.toKm)}
							y1={0}
							x2={xOf(seg.toKm)}
							y2={vbHeight}
							stroke="rgba(24, 24, 27, 0.15)"
							strokeWidth="1"
							strokeDasharray="2 3"
						/>
					))}

					{/* Pipe track — the main horizontal pipe line */}
					<line
						x1={0}
						y1={trackY}
						x2={vbWidth}
						y2={trackY}
						stroke="var(--ops-border-strong)"
						strokeWidth={TRACK_THICKNESS}
						strokeLinecap="square"
					/>

					{/* Tick marks */}
					{ticks.map(({ km, major }) => {
						const x = xOf(km)
						const halfH = major ? MAJOR_TICK_H / 2 : MINOR_TICK_H / 2
						return (
							<line
								key={`tick-${km}`}
								x1={x}
								y1={trackY - halfH}
								x2={x}
								y2={trackY + halfH}
								stroke={major ? "var(--ops-border-strong)" : "var(--ops-border-mid)"}
								strokeWidth={major ? 1.5 : 0.75}
							/>
						)
					})}

					{/* KM labels for major ticks */}
					{ticks
						.filter((t) => t.major)
						.map(({ km }) => (
							<text
								key={`label-${km}`}
								x={xOf(km)}
								y={kmLabelY}
								textAnchor="middle"
								fontSize={DIAGRAM_FONT_PX.caption}
								fill="var(--ops-ink-tertiary)"
								fontFamily={DIAGRAM_FONT_MONO}
								className="tabular-nums"
							>
								{km}
							</text>
						))}

					{/* Station dots + labels */}
					{sorted.map((station) => {
						const x = xOf(station.km)
						const placement = placementByStationId.get(station.id)
						const labelY = collisionFree
							? LABEL_Y_TOP + (placement?.lane ?? 0) * LABEL_LANE_HEIGHT
							: LABEL_Y_TOP
						const labelX = placement?.x ?? x
						const labelTextAnchor = placement?.textAnchor ?? StationLabelTextAnchor.MIDDLE
						const stationDetail = `${station.name} · pk ${formatPk(station.km)}`
						const isTerminalOrSource = station.kind === "SOURCE" || station.kind === "TERMINAL"

						return (
							<g
								key={station.id}
								role={collisionFree ? "group" : undefined}
								aria-label={collisionFree ? stationDetail : undefined}
								tabIndex={collisionFree ? 0 : undefined}
								className={
									collisionFree ? "outline-none focus-visible:[&_circle]:stroke-2" : undefined
								}
							>
								{collisionFree ? <title>{stationDetail}</title> : null}
								{/* Vertical connector from label to dot */}
								<line
									x1={x}
									y1={trackY - STATION_DOT_R}
									x2={x}
									y2={collisionFree ? labelY + 4 : labelY + 14}
									stroke="var(--ops-border-mid)"
									strokeWidth="0.75"
								/>

								{/* Station dot — teal accent marks terminal/source endpoints
                  (structural, not a status); pump stations stay hollow/neutral.
                  Green/amber/red are reserved strictly for semantic status. */}
								<circle
									cx={x}
									cy={trackY}
									r={STATION_DOT_R}
									fill={isTerminalOrSource ? "var(--primary)" : "var(--ops-surface-raised)"}
									stroke={isTerminalOrSource ? "var(--primary)" : "var(--ops-border-strong)"}
									strokeWidth="1.5"
								/>

								{/* Station name */}
								<text
									x={labelX}
									y={labelY}
									textAnchor={labelTextAnchor}
									fontSize={DIAGRAM_FONT_PX.name}
									fill="var(--ops-ink-secondary)"
									fontFamily={DIAGRAM_FONT_MONO}
									fontWeight="500"
								>
									{collisionFree ? (
										<>
											{shortStationName(station.name)}
											<tspan
												dx={DIAGRAM_LABEL_INLINE_GAP}
												fontSize={DIAGRAM_FONT_PX.caption}
												fill="var(--ops-ink-tertiary)"
												fontWeight="400"
											>
												· PK {formatPk(station.km)}
											</tspan>
										</>
									) : (
										shortStationName(station.name)
									)}
								</text>

								{/* PK value below name in compact mode */}
								<text
									x={x}
									y={labelY + 12}
									display={collisionFree ? "none" : undefined}
									textAnchor="middle"
									fontSize={DIAGRAM_FONT_PX.caption}
									fill="var(--ops-ink-tertiary)"
									fontFamily={DIAGRAM_FONT_MONO}
									className="tabular-nums"
								>
									pk{formatPk(station.km)}
								</text>
							</g>
						)
					})}
				</svg>
			</div>
		</div>
	)
}
