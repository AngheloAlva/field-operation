/**
 * Pure SVG layout helpers for the FlowDiagram component.
 * SR-005 req 2 (data-derived positions), SR-014 (no hardcoded km values).
 * No side effects, no store imports, no React dependencies.
 */

import { shortStationName } from "@/ops/components/shared/stationName"
import { formatPk } from "@/ops/lib/format"

// ============================================================================
// TYPES
// ============================================================================

export interface StationLayoutEntry {
	stationId: string
	x: number
}

export interface NodePosition {
	x: number
	y: number
}

export const SvgTextAnchor = {
	START: "start",
	MIDDLE: "middle",
	END: "end",
} as const

export type SvgTextAnchor = (typeof SvgTextAnchor)[keyof typeof SvgTextAnchor]

export interface AnchorAwareLaneItem {
	id: string
	x: number
	width: number
}

export interface AnchorAwareLaneBounds {
	left: number
	right: number
}

export interface AnchorAwareLanePlacement {
	id: string
	lane: number
	x: number
	textAnchor: SvgTextAnchor
	left: number
	right: number
}

export interface EdgeEntry {
	fromNodeId: string
	toNodeId: string
	x1: number
	y1: number
	x2: number
	y2: number
}

// ============================================================================
// allocateAnchorAwareLanes — keep labels readable without dropping markers
// ============================================================================

/**
 * Assign labels to the first lane whose guttered horizontal interval is free.
 * Labels at either viewport edge grow inward instead of clipping beyond the SVG.
 * The helper is deliberately domain-agnostic so every pipeline view shares the
 * same legibility rule while retaining its own text metrics and vertical geometry.
 */
export function allocateAnchorAwareLanes(
	items: readonly AnchorAwareLaneItem[],
	bounds?: AnchorAwareLaneBounds,
	gutter = 8
): AnchorAwareLanePlacement[] {
	const laneEnds: number[] = []

	return [...items]
		.sort((a, b) => a.x - b.x || a.id.localeCompare(b.id))
		.map((item) => {
			const overflowsLeft = bounds !== undefined && item.x - item.width / 2 < bounds.left
			const overflowsRight = bounds !== undefined && item.x + item.width / 2 > bounds.right
			let textAnchor: SvgTextAnchor = SvgTextAnchor.MIDDLE
			let textLeft = item.x - item.width / 2

			if (overflowsLeft) {
				textAnchor = SvgTextAnchor.START
				textLeft = item.x
			} else if (overflowsRight) {
				textAnchor = SvgTextAnchor.END
				textLeft = item.x - item.width
			}

			const left = textLeft - gutter / 2
			const right = textLeft + item.width + gutter / 2
			const lane = laneEnds.findIndex((laneEnd) => laneEnd <= left)
			const assignedLane = lane === -1 ? laneEnds.length : lane
			laneEnds[assignedLane] = right

			return { id: item.id, lane: assignedLane, x: item.x, textAnchor, left, right }
		})
}

// ============================================================================
// kmToX — map a kilometer value to an SVG x-coordinate
// ============================================================================

/**
 * Map a `km` value within [minKm, maxKm] to an SVG x coordinate within
 * [padding, viewWidth - padding].
 *
 * @param km         The kilometer position to convert.
 * @param minKm      The minimum km in the world (leftmost station).
 * @param maxKm      The maximum km in the world (rightmost station).
 * @param viewWidth  The SVG viewBox width.
 * @param padding    Left/right padding in SVG units.
 */
export function kmToX(
	km: number,
	minKm: number,
	maxKm: number,
	viewWidth: number,
	padding: number
): number {
	const span = maxKm - minKm
	if (span === 0) return padding

	const usable = viewWidth - 2 * padding
	const ratio = Math.max(0, Math.min(1, (km - minKm) / span))
	return padding + ratio * usable
}

// ============================================================================
// buildStationLayout — compute x positions for all stations
// ============================================================================

interface StationLike {
	id: string
	km: number
	name?: string
}

/**
 * Build a layout entry (x position) for each station, sorted by km ascending.
 *
 * @param stations   Array of station-like objects with id and km.
 * @param viewWidth  SVG viewBox width.
 * @param padding    Left/right padding in SVG units.
 */
export function buildStationLayout(
	stations: StationLike[],
	viewWidth: number,
	padding: number
): StationLayoutEntry[] {
	if (stations.length === 0) return []

	const sorted = [...stations].sort((a, b) => a.km - b.km)
	const minKm = sorted[0].km
	const maxKm = sorted[sorted.length - 1].km

	return sorted.map((s) => ({
		stationId: s.id,
		x: kmToX(s.km, minKm, maxKm, viewWidth, padding),
	}))
}

// ============================================================================
// buildEdges — compute edge entries from activeFlows and node positions
// ============================================================================

interface ActiveFlowLike {
	fromNodeId: string
	toNodeId: string
	flowRateM3h: number
}

/**
 * Pixels a flow dash travels per second of `flowRateToAnimDur` tempo. Low on
 * purpose: the flow reads as a steady drift along the pipe, not a ticker.
 */
export const FLOW_PACE = 45

// ============================================================================
// flowRateToAnimDur — map flow rate to animateMotion duration
// ============================================================================

/**
 * Map a volumetric flow rate (m³/h) to an SVG animateMotion duration in seconds.
 *
 * Faster flow → shorter duration (snappier dot animation).
 * Domain range: 300–1500 m³/h (SR-001 req 8).
 * Output range: 1–6 s (clamped).
 *
 * Mapping: linear inverse — dur = 6 at rate=300, dur = 1 at rate=1500.
 * Formula: dur = 6 - ((rate - 300) / (1500 - 300)) * (6 - 1)
 *
 * @param flowRateM3h  Volumetric flow rate in m³/h.
 * @returns            Duration in seconds, clamped to [1, 6].
 */
export function flowRateToAnimDur(flowRateM3h: number): number {
	const MIN_RATE = 300
	const MAX_RATE = 1500
	const MAX_DUR = 6
	const MIN_DUR = 1

	const clamped = Math.max(MIN_RATE, Math.min(MAX_RATE, flowRateM3h))
	const ratio = (clamped - MIN_RATE) / (MAX_RATE - MIN_RATE)
	const dur = MAX_DUR - ratio * (MAX_DUR - MIN_DUR)
	return Math.round(dur * 10) / 10 // round to 1 decimal
}

// ============================================================================
// buildEdges — compute edge entries from activeFlows and node positions
// ============================================================================

/**
 * Build edge render entries from activeFlows.
 * Deduplicates identical fromNodeId/toNodeId pairs.
 * Omits edges where either endpoint has no position in nodePositions.
 *
 * @param activeFlows    Current active flows.
 * @param nodePositions  Map of nodeId → {x, y}.
 */
export function buildEdges(
	activeFlows: ActiveFlowLike[],
	nodePositions: Record<string, NodePosition>
): EdgeEntry[] {
	const seen = new Set<string>()
	const edges: EdgeEntry[] = []

	for (const flow of activeFlows) {
		const key = `${flow.fromNodeId}→${flow.toNodeId}`
		if (seen.has(key)) continue
		seen.add(key)

		const from = nodePositions[flow.fromNodeId]
		const to = nodePositions[flow.toNodeId]
		if (!from || !to) continue

		edges.push({
			fromNodeId: flow.fromNodeId,
			toNodeId: flow.toNodeId,
			x1: from.x,
			y1: from.y,
			x2: to.x,
			y2: to.y,
		})
	}

	return edges
}

// ============================================================================
// Type tiers and text metrics for 1:1 SVG diagrams
// ============================================================================

/**
 * Real rendered font sizes (px) inside the diagrams. The SVGs are drawn 1:1
 * (1 viewBox unit = 1 CSS px), so these are the sizes the user sees.
 */
export const DIAGRAM_FONT_PX = {
	/** Axis numbers, units and secondary captions. */
	caption: 11,
	/** Names of things: stations, bands. */
	name: 12,
} as const

export const DIAGRAM_FONT_MONO = "var(--font-geist-mono), monospace"

/** Narrowest width a diagram is drawn at; below it the panel scrolls sideways. */
export const DIAGRAM_MIN_WIDTH = 700

/** Geist Mono advances 0.6 em per character. */
const MONO_ADVANCE_EM = 0.6
/** Space between a station name and its muted PK value. */
export const DIAGRAM_LABEL_INLINE_GAP = 4
const STATION_LABEL_GUTTER = 12

/** Estimated width of `text` in a monospace face at `fontPx`. */
export function monoTextWidth(text: string, fontPx: number): number {
	return text.length * fontPx * MONO_ADVANCE_EM
}

export interface StationLabelSource {
	id: string
	km: number
	name: string
}

export interface StationLabelLane extends AnchorAwareLanePlacement {
	stationId: string
}

/**
 * Collision-free lanes for "<short name> · PK <km>" labels at the real tiers:
 * the name at 12 px, the PK caption at 11 px. Same lane rule as
 * `allocateAnchorAwareLanes`; only the width estimate follows the real sizes.
 */
export function buildStationLabelLanes(
	stations: readonly StationLabelSource[],
	xOf: (station: StationLabelSource) => number,
	bounds?: AnchorAwareLaneBounds
): StationLabelLane[] {
	return allocateAnchorAwareLanes(
		stations.map((station) => ({
			id: station.id,
			x: xOf(station),
			width:
				monoTextWidth(shortStationName(station.name), DIAGRAM_FONT_PX.name) +
				DIAGRAM_LABEL_INLINE_GAP +
				monoTextWidth(`· PK ${formatPk(station.km)}`, DIAGRAM_FONT_PX.caption),
		})),
		bounds,
		STATION_LABEL_GUTTER
	).map((placement) => ({ ...placement, stationId: placement.id }))
}
