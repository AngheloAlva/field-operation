"use client"

import { shortStationName } from "@/ops/components/shared/stationName"
import type { Pipeline, Station } from "@/ops/lib/domain/types"
import { allocateAnchorAwareLanes, kmToX, SvgTextAnchor } from "@/ops/lib/diagrams/layout"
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

export interface StationLabelPlacement {
	stationId: string
	lane: number
	x: number
	textAnchor: StationLabelTextAnchor
	left: number
	right: number
}

interface StationLabelBounds {
	left: number
	right: number
}

// ---------------------------------------------------------------------------
// Layout constants
// ---------------------------------------------------------------------------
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
const LABEL_CHARACTER_WIDTH = 6.6 // 11px monospace station-name width estimate in SVG units
const PK_CHARACTER_WIDTH = 6.6 // 11px monospace PK width estimate in SVG units
const LABEL_INLINE_GAP = 4 // space between station name and muted PK value
const LABEL_HORIZONTAL_GUTTER = 8 // prevents labels in one lane from touching

/**
 * Allocate station labels to the first lane with enough horizontal space.
 *
 * The output is pure and data-derived: labels in the same lane have disjoint
 * intervals, while every station remains represented by its marker and label.
 */
export function buildCollisionFreeStationLabels(
	stations: readonly Station[],
	xOf: (km: number) => number,
	bounds?: StationLabelBounds
): StationLabelPlacement[] {
	return allocateAnchorAwareLanes(
		stations.map((station) => {
			const pkLabel = `· PK ${formatPk(station.km)}`
			return {
				id: station.id,
				x: xOf(station.km),
				width: Math.max(
					20,
					shortStationName(station.name).length * LABEL_CHARACTER_WIDTH +
						LABEL_INLINE_GAP +
						pkLabel.length * PK_CHARACTER_WIDTH
				),
			}
		}),
		bounds,
		LABEL_HORIZONTAL_GUTTER
	).map((placement) => ({
		stationId: placement.id,
		lane: placement.lane,
		x: placement.x,
		textAnchor: placement.textAnchor,
		left: placement.left,
		right: placement.right,
	}))
}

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

	// We render at 100% width — use a viewBox so SVG scales.
	// ViewBox width = totalLengthKm * 4 for reasonable resolution, then scale with preserveAspectRatio.
	const vbWidth = 760 // fixed logical width for the viewBox (1 unit ≈ 1 px at the panel width)

	// Shared km→x mapping (same helper FlowDiagram/PipelineMap use) so the ruler
	// stays in lockstep with the rest of the diagrams. minKm=0, padding=H_PADDING.
	const xOf = (km: number) => kmToX(km, 0, totalLengthKm, vbWidth, H_PADDING)
	const collisionFree = stationLabelLayout === StationLabelLayout.COLLISION_FREE
	const labelPlacements = collisionFree
		? buildCollisionFreeStationLabels(sorted, xOf, { left: 0, right: vbWidth })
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
				<span className="text-foreground/75 text-[12px] font-medium tracking-wide uppercase">
					La progresiva — pk 0 → pk {totalLengthKm}
				</span>
				<span
					className="text-muted-foreground text-[12px]"
					style={{ fontFamily: "var(--font-geist-mono), monospace" }}
				>
					{pipeline.name} · ∅{pipeline.diameterInches}&quot; · {sorted.length} estaciones
				</span>
			</div>

			{/* SVG ruler — below sm it keeps a readable minimum width inside a
          horizontal scroll container; from sm up it scales to the panel. */}
			<ScrollHint />
			<div className="overflow-x-auto">
				<svg
					viewBox={`0 0 ${vbWidth} ${vbHeight}`}
					preserveAspectRatio="xMidYMid meet"
					className="mx-auto block w-full min-w-[720px] sm:min-w-0"
					style={{
						display: "block",
						aspectRatio: `${vbWidth} / ${vbHeight}`,
						maxWidth: "1100px",
					}}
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
								fontSize="11"
								fill="var(--ops-ink-tertiary)"
								fontFamily="var(--font-geist-mono), monospace"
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
									fontSize="11"
									fill="var(--ops-ink-secondary)"
									fontFamily="var(--font-geist-mono), monospace"
									fontWeight="500"
								>
									{collisionFree ? (
										<>
											{shortStationName(station.name)}
											<tspan
												dx={LABEL_INLINE_GAP}
												fontSize="11"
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
									y={labelY + 10}
									display={collisionFree ? "none" : undefined}
									textAnchor="middle"
									fontSize="11"
									fill="var(--ops-ink-tertiary)"
									fontFamily="var(--font-geist-mono), monospace"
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
