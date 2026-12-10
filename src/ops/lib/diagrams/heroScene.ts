/**
 * Isometric scene of the crude movement hero — plain data + pure helpers.
 *
 * World layout (ground units, see lib/diagrams/iso.ts) for the topology of
 * the line, keyed by stable tags (lib/data/canonical.ts):
 *
 *   shippers (inlets) → Paso Alto (head station, tanks) → pump stations →
 *   custody valve → pump station → Terminal Costa (tanks) → process plant
 *   and loading berth inside the terminal.
 *
 * The trunk turns 90° at every pump station, alternating +x and −y, so on
 * screen it zigzags left to right. Each leg is as long as the kilometres
 * between its two stations, which keeps the picture proportional to the line.
 *
 * No React, no store access, no side effects.
 */

import {
	CANONICAL_STATIONS,
	CANONICAL_STATION_TAGS,
	CUSTODY_MANIFOLD_TAG,
	corridorKp,
} from "@/ops/lib/data/canonical"
import { boundsOf, type GroundPoint } from "./iso"

const TAGS = CANONICAL_STATION_TAGS

// ============================================================================
// TYPES
// ============================================================================

/** Which figure a node is drawn as. */
export const HeroNodeKind = {
	/** Shipper entry point: a metering skid at the start of its feed line. */
	INLET: "inlet",
	/** Head station: control building with a mast, next to its tanks. */
	HEAD: "head",
	/** Intermediate pump station: pump house with its pump skid. */
	PUMP: "pump",
	/** Custody valve on the trunk. */
	VALVE: "valve",
	/** Terminal: two-storey terminal building next to its tank yard. */
	TERMINAL: "terminal",
	/** Process plant: columns, unit and stack. */
	PLANT: "plant",
	/** Loading berth: pier over the water with a tanker alongside. */
	BERTH: "berth",
} as const
export type HeroNodeKind = (typeof HeroNodeKind)[keyof typeof HeroNodeKind]

/** Where a node's label sits relative to its anchor. */
export const LabelPlacement = {
	BELOW: "below",
	ABOVE: "above",
	LEFT: "left",
} as const
export type LabelPlacement = (typeof LabelPlacement)[keyof typeof LabelPlacement]

export interface HeroNode {
	tag: string
	kind: HeroNodeKind
	/** Ground position of the figure. */
	x: number
	y: number
	/** World anchor [x, y, z] the label hangs from, and on which side. */
	labelAt: readonly [number, number, number]
	labelPlacement: LabelPlacement
	/** Shipper index for inlet nodes (resolved to a name by the component). */
	shipperIndex?: number
}

export interface HeroTank {
	tag: string
	stationTag: string
	x: number
	y: number
	/** Side of the roof the label hangs off — away from the neighbouring tank. */
	labelSide: "left" | "right"
}

/**
 * Edge groups map live flows onto the drawn pipes: the dataset's movements
 * run between stations, so pipes animate per GROUP (inlets / trunk /
 * deliveries) rather than per station pair.
 */
export const HeroEdgeGroup = {
	INLETS: "inlets",
	TRUNK: "trunk",
	DELIVERIES: "deliveries",
} as const
export type HeroEdgeGroup = (typeof HeroEdgeGroup)[keyof typeof HeroEdgeGroup]

export interface HeroPipe {
	id: string
	fromTag: string
	toTag: string
	group: HeroEdgeGroup
	/** Ground polyline from source to destination. */
	route: readonly GroundPoint[]
}

/** Ground rectangle: a concrete pad or the water. */
export interface HeroPlate {
	id: string
	x: number
	y: number
	w: number
	d: number
}

// ============================================================================
// DIMENSIONS
// ============================================================================

/** Storage tank shell: wide and squat, like a real crude tank. */
export const TANK = { r: 30, h: 32 } as const
/** Height of the pipe centreline above the ground. */
export const PIPE_Z = 3
/** Thickness of a concrete pad. */
export const PAD_H = 3
/** World units per kilometre of line. */
const UNITS_PER_KM = 3.7

// ============================================================================
// TRUNK — stations placed by their kilometre point
// ============================================================================

const STATION_KP = new Map(
	CANONICAL_STATIONS.map((spec) => [spec.tag, corridorKp(spec.corridorName)])
)

function kp(tag: string): number {
	return STATION_KP.get(tag) ?? 0
}

function leg(fromTag: string, toTag: string): number {
	return (kp(toTag) - kp(fromTag)) * UNITS_PER_KM
}

const PASO_ALTO: GroundPoint = { x: 0, y: 0 }
const PORTEZUELO: GroundPoint = { x: leg(TAGS.RECEPCION, TAGS.EB_PORTEZUELO), y: 0 }
const VEGA_CENTRAL: GroundPoint = {
	x: PORTEZUELO.x,
	y: -leg(TAGS.EB_PORTEZUELO, TAGS.EB_VEGA_CENTRAL),
}
const RIO_CLARO: GroundPoint = {
	x: VEGA_CENTRAL.x + leg(TAGS.EB_VEGA_CENTRAL, TAGS.EB_RIO_CLARO),
	y: VEGA_CENTRAL.y,
}
/** The custody valve sits halfway between the two pump stations around it. */
const VALVE: GroundPoint = { x: (VEGA_CENTRAL.x + RIO_CLARO.x) / 2, y: VEGA_CENTRAL.y }
const TERMINAL: GroundPoint = {
	x: RIO_CLARO.x,
	y: RIO_CLARO.y - leg(TAGS.EB_RIO_CLARO, TAGS.ENTREGA),
}

/** Half side of a pump station pad. */
const PUMP_PAD = 36

// ============================================================================
// INLETS
// ============================================================================

/** Tag of the i-th shipper inlet node (0-based). */
export function heroInletTag(index: number): string {
	return `INLET-${index + 1}`
}

/** Number of shipper inlets the scene has room for. */
export const HERO_INLET_COUNT = 4

/**
 * One feed line runs along +x into the head station; each shipper joins it
 * through a short lateral, like tributaries into a river.
 */
const INLET_XS = [-290, -238, -186, -134] as const
const INLET_Y = 58

// ============================================================================
// TERMINAL COSTA — yard street, tanks, plant and berth
// ============================================================================

/** The yard street runs −y from the terminal building to the plant. */
const YARD_END_Y = TERMINAL.y - 258
const PLANT: GroundPoint = { x: TERMINAL.x, y: YARD_END_Y - 30 }
/** Tanks stand behind the street, away from the shore. */
const YARD_TANK_X = TERMINAL.x - 74
const YARD_TANK_YS = [TERMINAL.y - 78, TERMINAL.y - 152, TERMINAL.y - 226] as const

/** The berth line runs +x from the terminal building out over the water. */
const SHORE_X = TERMINAL.x + 60
const PIER_END_X = SHORE_X + 150
const BERTH: GroundPoint = { x: PIER_END_X, y: TERMINAL.y }

// ============================================================================
// PASO ALTO — two tanks side by side behind the control building
// ============================================================================

const HEAD_TANKS: readonly GroundPoint[] = [
	{ x: PASO_ALTO.x - 4, y: PASO_ALTO.y - 84 },
	{ x: PASO_ALTO.x - 78, y: PASO_ALTO.y - 84 },
]

// ============================================================================
// NODES
// ============================================================================

function pumpNode(tag: string, at: GroundPoint, placement: LabelPlacement): HeroNode {
	return {
		tag,
		kind: HeroNodeKind.PUMP,
		x: at.x,
		y: at.y,
		labelAt:
			placement === LabelPlacement.BELOW
				? [at.x + PUMP_PAD, at.y + PUMP_PAD, 0]
				: [at.x - 4, at.y - 4, 42],
		labelPlacement: placement,
	}
}

/** Fixed scene nodes — inlets, stations, custody valve, facilities. */
export const HERO_NODES: readonly HeroNode[] = [
	...INLET_XS.map((x, i): HeroNode => ({
		tag: heroInletTag(i),
		kind: HeroNodeKind.INLET,
		x,
		y: INLET_Y,
		labelAt: [x - 8, INLET_Y + 8, 6],
		labelPlacement: LabelPlacement.LEFT,
		shipperIndex: i,
	})),
	{
		tag: TAGS.RECEPCION,
		kind: HeroNodeKind.HEAD,
		x: PASO_ALTO.x,
		y: PASO_ALTO.y,
		labelAt: [PASO_ALTO.x + 10, PASO_ALTO.y + 78, 0],
		labelPlacement: LabelPlacement.BELOW,
	},
	pumpNode(TAGS.EB_PORTEZUELO, PORTEZUELO, LabelPlacement.BELOW),
	pumpNode(TAGS.EB_VEGA_CENTRAL, VEGA_CENTRAL, LabelPlacement.BELOW),
	{
		tag: CUSTODY_MANIFOLD_TAG,
		kind: HeroNodeKind.VALVE,
		x: VALVE.x,
		y: VALVE.y,
		labelAt: [VALVE.x + 14, VALVE.y + 70, 0],
		labelPlacement: LabelPlacement.BELOW,
	},
	pumpNode(TAGS.EB_RIO_CLARO, RIO_CLARO, LabelPlacement.BELOW),
	{
		tag: TAGS.ENTREGA,
		kind: HeroNodeKind.TERMINAL,
		x: TERMINAL.x,
		y: TERMINAL.y,
		labelAt: [SHORE_X - 16, TERMINAL.y + 66, 0],
		labelPlacement: LabelPlacement.BELOW,
	},
	{
		tag: TAGS.PLANTA_PROCESO,
		kind: HeroNodeKind.PLANT,
		x: PLANT.x,
		y: PLANT.y,
		labelAt: [PLANT.x - 8, PLANT.y - 16, 76],
		labelPlacement: LabelPlacement.ABOVE,
	},
	{
		tag: TAGS.MUELLE,
		kind: HeroNodeKind.BERTH,
		x: BERTH.x,
		y: BERTH.y,
		labelAt: [BERTH.x + 20, BERTH.y + 80, 0],
		labelPlacement: LabelPlacement.BELOW,
	},
] as const

// ============================================================================
// TANKS
// ============================================================================

/** Custody tanks, next to the station that hosts them. */
export const HERO_TANKS: readonly HeroTank[] = [
	{ tag: "TK-R101", stationTag: TAGS.RECEPCION, ...HEAD_TANKS[0], labelSide: "right" },
	{ tag: "TK-R102", stationTag: TAGS.RECEPCION, ...HEAD_TANKS[1], labelSide: "right" },
	...YARD_TANK_YS.map((y, i): HeroTank => ({
		tag: `TK-E20${i + 1}`,
		stationTag: TAGS.ENTREGA,
		x: YARD_TANK_X,
		y,
		labelSide: "left",
	})),
] as const

// ============================================================================
// PLATES — water first, then the pads the figures stand on
// ============================================================================

export const HERO_WATER: HeroPlate = {
	id: "water",
	x: SHORE_X,
	y: TERMINAL.y - 140,
	w: 236,
	d: 214,
}

export const HERO_PADS: readonly HeroPlate[] = [
	{ id: "pad-paso-alto", x: -114, y: -120, w: 156, d: 162 },
	...[PORTEZUELO, VEGA_CENTRAL, RIO_CLARO].map(
		(at, i): HeroPlate => ({
			id: `pad-pump-${i + 1}`,
			x: at.x - PUMP_PAD,
			y: at.y - PUMP_PAD,
			w: PUMP_PAD * 2,
			d: PUMP_PAD * 2,
		})
	),
	{
		id: "pad-terminal",
		x: TERMINAL.x - 118,
		y: PLANT.y - 44,
		w: SHORE_X - (TERMINAL.x - 118),
		d: TERMINAL.y + 46 - (PLANT.y - 44),
	},
] as const

/** Pier from the shore to the berth head. */
export const HERO_PIER = { x: SHORE_X, y: TERMINAL.y - 9, w: PIER_END_X - SHORE_X, d: 18 } as const
/** Tanker moored at the pier head, bow toward −y. */
export const HERO_VESSEL = { x: PIER_END_X + 6, y: TERMINAL.y - 100, beam: 30, length: 150 } as const

// ============================================================================
// CUSTODY BOUNDARY
// ============================================================================

/**
 * Custody boundary: a line across the ground through the custody valve.
 * Recepción (15 °C) is on the side of Paso Alto, Entrega (60 °F) on the side
 * of Terminal Costa. The regime labels and the custody-difference chip hang
 * off its far end (`to`).
 */
export const HERO_BOUNDARY = {
	from: { x: VALVE.x, y: VALVE.y + 62 },
	to: { x: VALVE.x, y: VALVE.y - 112 },
} as const

// ============================================================================
// PIPES
// ============================================================================

function edgeId(fromTag: string, toTag: string): string {
	return `${fromTag}-to-${toTag}`.toLowerCase()
}

/** Each inlet runs up its lateral to the feed line, then into the head station. */
const INLET_PIPES: HeroPipe[] = INLET_XS.map((x, i) => ({
	id: edgeId(heroInletTag(i), TAGS.RECEPCION),
	fromTag: heroInletTag(i),
	toTag: TAGS.RECEPCION,
	group: HeroEdgeGroup.INLETS,
	route: [{ x, y: INLET_Y }, { x, y: 0 }, PASO_ALTO],
}))

const TRUNK_STOPS: ReadonlyArray<readonly [string, GroundPoint]> = [
	[TAGS.RECEPCION, PASO_ALTO],
	[TAGS.EB_PORTEZUELO, PORTEZUELO],
	[TAGS.EB_VEGA_CENTRAL, VEGA_CENTRAL],
	[CUSTODY_MANIFOLD_TAG, VALVE],
	[TAGS.EB_RIO_CLARO, RIO_CLARO],
	[TAGS.ENTREGA, TERMINAL],
]

const TRUNK_PIPES: HeroPipe[] = TRUNK_STOPS.slice(1).map(([toTag, to], i) => {
	const [fromTag, from] = TRUNK_STOPS[i]
	return {
		id: edgeId(fromTag, toTag),
		fromTag,
		toTag,
		group: HeroEdgeGroup.TRUNK,
		route: [from, to],
	}
})

const DELIVERY_PIPES: HeroPipe[] = [
	{
		id: edgeId(TAGS.ENTREGA, TAGS.PLANTA_PROCESO),
		fromTag: TAGS.ENTREGA,
		toTag: TAGS.PLANTA_PROCESO,
		group: HeroEdgeGroup.DELIVERIES,
		route: [TERMINAL, PLANT],
	},
	{
		id: edgeId(TAGS.ENTREGA, TAGS.MUELLE),
		fromTag: TAGS.ENTREGA,
		toTag: TAGS.MUELLE,
		group: HeroEdgeGroup.DELIVERIES,
		route: [TERMINAL, { x: PIER_END_X - 14, y: TERMINAL.y }],
	},
]

/** Pipes that carry the flow animation. */
export const HERO_PIPES: readonly HeroPipe[] = [
	...INLET_PIPES,
	...TRUNK_PIPES,
	...DELIVERY_PIPES,
] as const

/** Short still lines that tie each tank to its station or to the yard street. */
export const HERO_TANK_LINES: ReadonlyArray<readonly GroundPoint[]> = [
	[{ x: HEAD_TANKS[0].x, y: PASO_ALTO.y }, HEAD_TANKS[0], HEAD_TANKS[1]],
	...YARD_TANK_YS.map((y) => [
		{ x: TERMINAL.x, y },
		{ x: YARD_TANK_X, y },
	]),
]

// ============================================================================
// VIEW
// ============================================================================

/** Room kept around the drawing for the labels that hang off it. */
const MARGIN = { left: 196, right: 20, top: 56, bottom: 52 } as const

const drawn = boundsOf([
	...HERO_NODES.map((node) => [node.x, node.y, 0] as const),
	...HERO_TANKS.flatMap((tank) => [
		[tank.x - TANK.r, tank.y - TANK.r, TANK.h] as const,
		[tank.x + TANK.r, tank.y + TANK.r, 0] as const,
	]),
	...[HERO_WATER, ...HERO_PADS].flatMap((plate) => [
		[plate.x, plate.y, 0] as const,
		[plate.x + plate.w, plate.y, 0] as const,
		[plate.x, plate.y + plate.d, 0] as const,
		[plate.x + plate.w, plate.y + plate.d, 0] as const,
	]),
	[PLANT.x, PLANT.y, 70],
	[HERO_BOUNDARY.to.x, HERO_BOUNDARY.to.y, 0],
])

/** viewBox of the scene: the drawing plus the label margins. */
export const HERO_VIEW = {
	x: Math.floor(drawn.minX - MARGIN.left),
	y: Math.floor(drawn.minY - MARGIN.top),
	width: Math.ceil(drawn.maxX - drawn.minX + MARGIN.left + MARGIN.right),
	height: Math.ceil(drawn.maxY - drawn.minY + MARGIN.top + MARGIN.bottom),
} as const

// ============================================================================
// EDGE-GROUP ACTIVITY — map live flows onto the drawn pipes
// ============================================================================

/** A live flow reduced to canonical tags (null = non-canonical station). */
export interface HeroFlowTags {
	fromTag: string | null
	toTag: string | null
	flowRateM3h: number
}

/** Whether a group animates, and the fastest matching flow rate. */
export interface HeroGroupActivity {
	active: boolean
	flowRateM3h: number
}

const MAINLINE_TAGS = new Set<string>([
	TAGS.RECEPCION,
	TAGS.EB_PORTEZUELO,
	TAGS.EB_VEGA_CENTRAL,
	TAGS.EB_RIO_CLARO,
	TAGS.ENTREGA,
])

/** Terminal Costa and the facilities inside it. */
const TERMINAL_TAGS = new Set<string>([
	TAGS.ENTREGA,
	TAGS.PATIO_TANQUES,
	TAGS.PLANTA_PROCESO,
	TAGS.MUELLE,
])

/**
 * Derive per-group activity from live flows. Movements run between stations,
 * so activity aggregates around the two custody points:
 * - inlets:     any flow touching Paso Alto (crude entering the head station)
 * - trunk:      any flow touching a mainline station (the line itself)
 * - deliveries: any flow touching Terminal Costa or a facility inside it
 */
export function computeEdgeGroupActivity(
	flows: readonly HeroFlowTags[]
): Record<HeroEdgeGroup, HeroGroupActivity> {
	const touches = (f: HeroFlowTags, tags: ReadonlySet<string>) =>
		(f.fromTag !== null && tags.has(f.fromTag)) || (f.toTag !== null && tags.has(f.toTag))
	const REC = new Set<string>([TAGS.RECEPCION])

	const matchers: Record<HeroEdgeGroup, (flow: HeroFlowTags) => boolean> = {
		[HeroEdgeGroup.INLETS]: (f) => touches(f, REC),
		[HeroEdgeGroup.TRUNK]: (f) => touches(f, MAINLINE_TAGS),
		[HeroEdgeGroup.DELIVERIES]: (f) => touches(f, TERMINAL_TAGS),
	}

	const activity = {} as Record<HeroEdgeGroup, HeroGroupActivity>
	for (const group of Object.values(HeroEdgeGroup)) {
		const matching = flows.filter(matchers[group])
		activity[group] = {
			active: matching.length > 0,
			flowRateM3h: matching.reduce((max, f) => Math.max(max, f.flowRateM3h), 0),
		}
	}
	return activity
}
