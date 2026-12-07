/**
 * Station label lane placement shared by every pipeline view (PK ruler, flow
 * diagram, cathodic potential map). One rule for label width and lanes, so the
 * same station reads the same way everywhere; each view keeps its own
 * vertical geometry and decides where a station sits horizontally.
 */

import { shortStationName } from "@/ops/components/shared/stationName"
import type { Station } from "@/ops/lib/domain/types"
import { allocateAnchorAwareLanes, SvgTextAnchor } from "./layout"
import { formatPk } from "@/ops/lib/format"

type StationLabelTextAnchor = (typeof SvgTextAnchor)[keyof typeof SvgTextAnchor]

export interface StationLabelPlacement {
	stationId: string
	lane: number
	x: number
	textAnchor: StationLabelTextAnchor
	left: number
	right: number
}

export interface StationLabelBounds {
	left: number
	right: number
}

/** 11px monospace character width estimate, in SVG units at 1:1 scale. */
export const STATION_LABEL_CHARACTER_WIDTH = 6.6
/** Space between the station name and its muted PK value. */
export const STATION_LABEL_INLINE_GAP = 4
const LABEL_MIN_WIDTH = 20
const LABEL_HORIZONTAL_GUTTER = 8

/** Label text is "<short name> · PK <km>"; this is its estimated width. */
export function stationLabelWidth(station: Station): number {
	const pkLabel = `· PK ${formatPk(station.km)}`
	return Math.max(
		LABEL_MIN_WIDTH,
		shortStationName(station.name).length * STATION_LABEL_CHARACTER_WIDTH +
			STATION_LABEL_INLINE_GAP +
			pkLabel.length * STATION_LABEL_CHARACTER_WIDTH
	)
}

/**
 * Allocate station labels to the first lane with enough horizontal space.
 *
 * Pure and data-derived: labels in the same lane have disjoint intervals, and
 * every station keeps its label. `xOf` gives the station's x in the caller's
 * SVG units (km-linear on the ruler, layout-driven on the flow diagram).
 */
export function buildCollisionFreeStationLabels(
	stations: readonly Station[],
	xOf: (station: Station) => number,
	bounds?: StationLabelBounds
): StationLabelPlacement[] {
	return allocateAnchorAwareLanes(
		stations.map((station) => ({
			id: station.id,
			x: xOf(station),
			width: stationLabelWidth(station),
		})),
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
