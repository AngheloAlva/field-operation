/**
 * Pure illustrative layout for the crude movement hero diagram.
 *
 * Fixed positions, sizes, edge waypoints and the custody-boundary line for the
 * topology of the line, keyed by stable node tags (lib/data/canonical.ts):
 *
 *   shippers (inlets) → Recepción (Paso Alto, tanks) → pump stations →
 *   custody manifold → pump station → Terminal Costa (tanks) → facilities
 *   inside the terminal (process plant, loading berth).
 *
 * The x position of each station along the trunk is derived from its corridor
 * KP, so the picture stays proportional to the real line. Coordinates are SVG
 * viewBox units (fixed logical viewBox rendered with preserveAspectRatio + CSS
 * aspect-ratio + max-width by the consuming component).
 *
 * No React, no store access, no side effects — plain data + pure helpers.
 */

import {
	CANONICAL_STATIONS,
	CANONICAL_STATION_TAGS,
	CUSTODY_MANIFOLD_TAG,
	corridorKp,
} from "@/ops/lib/data/canonical"

// ============================================================================
// VIEWBOX
// ============================================================================

/** Logical viewBox of the hero diagram (fixed logical size). */
export const HERO_VIEW = { width: 1200, height: 600 } as const

// ============================================================================
// TYPES
// ============================================================================

/** Custody side of a hero node: Recepción (15°C, left), Entrega (60°F, right). */
export const HeroSide = {
	RECEPCION: "RECEPCION",
	ENTREGA: "ENTREGA",
	/** Sits exactly on the custody boundary (the manifold valve). */
	BOUNDARY: "BOUNDARY",
} as const
export type HeroSide = (typeof HeroSide)[keyof typeof HeroSide]

/** Visual role of a hero node — drives label placement and footprint. */
export const HeroNodeRole = {
	/** Shipper inlet entering the line. */
	SOURCE: "source",
	/** Station with a tank group above it (Recepción, Terminal Costa). */
	STORAGE: "storage",
	/** Intermediate pump station on the trunk. */
	PUMP: "pump",
	MANIFOLD: "manifold",
	/** Facility inside Terminal Costa (process plant, loading berth). */
	FACILITY: "facility",
} as const
export type HeroNodeRole = (typeof HeroNodeRole)[keyof typeof HeroNodeRole]

/**
 * Which figure a node is drawn as. Separate from HeroNodeRole because role
 * drives *layout* (label placement, footprint) while glyph is the render axis.
 */
export const HeroGlyph = {
	/** Shipper entry point. */
	INLET: "inlet",
	/** Station — drawn as its transfer pump (P&ID: circle + impeller). */
	PUMP_STATION: "pump-station",
	/** Custody valve on the boundary. */
	MANIFOLD: "manifold",
	/** Process plant. */
	REFINERY: "refinery",
	/** Marine loading berth — a jetty over water. */
	JETTY: "jetty",
	/** Tanker under load. */
	VESSEL: "vessel",
} as const
export type HeroGlyph = (typeof HeroGlyph)[keyof typeof HeroGlyph]

export interface HeroPoint {
	x: number
	y: number
}

/** Fixed layout entry for one hero node, keyed by its stable tag. */
export interface HeroNodeSpec {
	tag: string
	x: number
	y: number
	side: HeroSide
	role: HeroNodeRole
	glyph: HeroGlyph
	/** Shipper index for inlet nodes (resolved to a name by the component). */
	shipperIndex?: number
}

/**
 * Edge groups map live flows onto the illustrative edges: the seed's
 * movements run between stations, so hero edges animate per GROUP
 * (inlets / trunk / deliveries) rather than per station pair.
 */
export const HeroEdgeGroup = {
	INLETS: "inlets",
	TRUNK: "trunk",
	DELIVERIES: "deliveries",
} as const
export type HeroEdgeGroup = (typeof HeroEdgeGroup)[keyof typeof HeroEdgeGroup]

/** Fixed polyline edge between two hero nodes. */
export interface HeroEdgeSpec {
	id: string
	fromTag: string
	toTag: string
	group: HeroEdgeGroup
	/** Ordered waypoints from source to destination (viewBox units). */
	waypoints: readonly HeroPoint[]
}

/** Overlay slot (viewBox units) where a canonical tank card renders. */
export interface HeroTankSlot {
	tag: string
	stationTag: string
	x: number
	y: number
	w: number
	h: number
}

// ============================================================================
// NODES
// ============================================================================

const TAGS = CANONICAL_STATION_TAGS

/** Tag of the i-th shipper inlet node (0-based). */
export function heroInletTag(index: number): string {
	return `INLET-${index + 1}`
}

/** Number of shipper inlets the layout has room for. */
export const HERO_INLET_COUNT = 4

/** Main pipeline axis (viewBox y). */
const AXIS_Y = 470

const INLET_X = 62
const INLET_YS = [280, 352, 424, 496] as const

const REC_X = 330
const ENT_X = 880

/** x of a station on the trunk, proportional to its corridor KP. */
function trunkX(kp: number, kpEnd: number): number {
	return REC_X + (kp / kpEnd) * (ENT_X - REC_X)
}

const STATION_KP = new Map(
	CANONICAL_STATIONS.map((spec) => [spec.tag, corridorKp(spec.corridorName)])
)
const KP_END = STATION_KP.get(TAGS.ENTREGA) ?? 1

/** x of the custody boundary: halfway between the two pump stations around it. */
const BOUNDARY_X = Math.round(
	(trunkX(STATION_KP.get(TAGS.EB_VEGA_CENTRAL) ?? 0, KP_END) +
		trunkX(STATION_KP.get(TAGS.EB_RIO_CLARO) ?? 0, KP_END)) /
		2
)

function pumpNode(tag: string): HeroNodeSpec {
	const x = Math.round(trunkX(STATION_KP.get(tag) ?? 0, KP_END))
	return {
		tag,
		x,
		y: AXIS_Y,
		side: x < BOUNDARY_X ? HeroSide.RECEPCION : HeroSide.ENTREGA,
		role: HeroNodeRole.PUMP,
		glyph: HeroGlyph.PUMP_STATION,
	}
}

/** Fixed hero node layout — inlets, stations, custody manifold, facilities. */
export const HERO_NODES: readonly HeroNodeSpec[] = [
	// Shipper inlets (left column), converging into Recepción
	...INLET_YS.map((y, i): HeroNodeSpec => ({
		tag: heroInletTag(i),
		x: INLET_X,
		y,
		side: HeroSide.RECEPCION,
		role: HeroNodeRole.SOURCE,
		glyph: HeroGlyph.INLET,
		shipperIndex: i,
	})),
	// Recepción — head station with its custody tanks (15°C)
	{
		tag: TAGS.RECEPCION,
		x: REC_X,
		y: AXIS_Y,
		side: HeroSide.RECEPCION,
		role: HeroNodeRole.STORAGE,
		glyph: HeroGlyph.PUMP_STATION,
	},
	// Pump stations, placed by KP
	pumpNode(TAGS.EB_PORTEZUELO),
	pumpNode(TAGS.EB_VEGA_CENTRAL),
	// Custody manifold valve — sits exactly on the boundary
	{
		tag: CUSTODY_MANIFOLD_TAG,
		x: BOUNDARY_X,
		y: AXIS_Y,
		side: HeroSide.BOUNDARY,
		role: HeroNodeRole.MANIFOLD,
		glyph: HeroGlyph.MANIFOLD,
	},
	pumpNode(TAGS.EB_RIO_CLARO),
	// Entrega — Terminal Costa with its custody tanks (60°F)
	{
		tag: TAGS.ENTREGA,
		x: ENT_X,
		y: AXIS_Y,
		side: HeroSide.ENTREGA,
		role: HeroNodeRole.STORAGE,
		glyph: HeroGlyph.PUMP_STATION,
	},
	// Facilities inside Terminal Costa (the tank yard is the tank group above)
	{
		tag: TAGS.PLANTA_PROCESO,
		x: 1090,
		y: 350,
		side: HeroSide.ENTREGA,
		role: HeroNodeRole.FACILITY,
		glyph: HeroGlyph.REFINERY,
	},
	{
		tag: TAGS.MUELLE,
		x: 1090,
		y: 540,
		side: HeroSide.ENTREGA,
		role: HeroNodeRole.FACILITY,
		glyph: HeroGlyph.JETTY,
	},
] as const

// ============================================================================
// CUSTODY BOUNDARY + TERMINAL ENCLOSURE
// ============================================================================

/**
 * Vertical custody boundary: Recepción 15°C regime on the left, Entrega 60°F
 * regime on the right. `chip` anchors the custody-difference chip on the line.
 */
export const HERO_BOUNDARY = {
	x: BOUNDARY_X,
	topY: 30,
	bottomY: 580,
	chip: { x: BOUNDARY_X, y: 200 },
} as const

/** Frame drawn around everything that lives inside Terminal Costa. */
export const HERO_TERMINAL_FRAME = { x: 765, y: 24, w: 420, h: 560 } as const

// ============================================================================
// TANK SLOTS
// ============================================================================

const SLOT_W = 200
const SLOT_H = 104
/** Vertical pitch between stacked slots (leaves an 8-unit gap). */
const SLOT_PITCH = 120

/** Overlay slots for the canonical custody tanks, above their station node. */
export const HERO_TANK_SLOTS: readonly HeroTankSlot[] = [
	// Recepción — 15°C regime (left of the boundary)
	{
		tag: "TK-R101",
		stationTag: TAGS.RECEPCION,
		x: REC_X - SLOT_W / 2,
		y: 210,
		w: SLOT_W,
		h: SLOT_H,
	},
	{
		tag: "TK-R102",
		stationTag: TAGS.RECEPCION,
		x: REC_X - SLOT_W / 2,
		y: 210 + SLOT_PITCH,
		w: SLOT_W,
		h: SLOT_H,
	},
	// Terminal Costa — 60°F regime (right of the boundary)
	{ tag: "TK-E201", stationTag: TAGS.ENTREGA, x: ENT_X - SLOT_W / 2, y: 52, w: SLOT_W, h: SLOT_H },
	{
		tag: "TK-E202",
		stationTag: TAGS.ENTREGA,
		x: ENT_X - SLOT_W / 2,
		y: 52 + SLOT_PITCH,
		w: SLOT_W,
		h: SLOT_H,
	},
	{
		tag: "TK-E203",
		stationTag: TAGS.ENTREGA,
		x: ENT_X - SLOT_W / 2,
		y: 52 + SLOT_PITCH * 2,
		w: SLOT_W,
		h: SLOT_H,
	},
] as const

// ============================================================================
// EDGES
// ============================================================================

/** Clearance between a node centre and the end of an edge touching it. */
const EDGE_GAP: Record<HeroNodeRole, number> = {
	[HeroNodeRole.SOURCE]: 20,
	[HeroNodeRole.STORAGE]: 24,
	[HeroNodeRole.PUMP]: 24,
	[HeroNodeRole.MANIFOLD]: 22,
	[HeroNodeRole.FACILITY]: 28,
}

const nodeByTag = new Map(HERO_NODES.map((n) => [n.tag, n]))

function edgeId(fromTag: string, toTag: string): string {
	return `${fromTag}-to-${toTag}`.toLowerCase()
}

/** Inlets converge into Recepción with one elbow each. */
const INLET_EDGES: HeroEdgeSpec[] = INLET_YS.map((y, i) => ({
	id: edgeId(heroInletTag(i), TAGS.RECEPCION),
	fromTag: heroInletTag(i),
	toTag: TAGS.RECEPCION,
	group: HeroEdgeGroup.INLETS,
	waypoints: [
		{ x: INLET_X + EDGE_GAP[HeroNodeRole.SOURCE], y },
		{ x: 176, y },
		{ x: 250, y: AXIS_Y },
		{ x: REC_X - EDGE_GAP[HeroNodeRole.STORAGE], y: AXIS_Y },
	],
}))

/** Trunk: consecutive nodes along the axis, left to right. */
const TRUNK_ORDER: readonly string[] = [
	TAGS.RECEPCION,
	TAGS.EB_PORTEZUELO,
	TAGS.EB_VEGA_CENTRAL,
	CUSTODY_MANIFOLD_TAG,
	TAGS.EB_RIO_CLARO,
	TAGS.ENTREGA,
]

const TRUNK_EDGES: HeroEdgeSpec[] = TRUNK_ORDER.slice(1).map((toTag, i) => {
	const fromTag = TRUNK_ORDER[i]
	const from = nodeByTag.get(fromTag)!
	const to = nodeByTag.get(toTag)!
	return {
		id: edgeId(fromTag, toTag),
		fromTag,
		toTag,
		group: HeroEdgeGroup.TRUNK,
		waypoints: [
			{ x: from.x + EDGE_GAP[from.role], y: AXIS_Y },
			{ x: to.x - EDGE_GAP[to.role], y: AXIS_Y },
		],
	}
})

/** x of the riser the delivery edges share, clear of the tank cards. */
const DELIVERY_RISER_X = 1004

/** Deliveries fan out of Terminal Costa into its facilities. */
const DELIVERY_EDGES: HeroEdgeSpec[] = [TAGS.PLANTA_PROCESO, TAGS.MUELLE].map((toTag) => {
	const to = nodeByTag.get(toTag)!
	return {
		id: edgeId(TAGS.ENTREGA, toTag),
		fromTag: TAGS.ENTREGA,
		toTag,
		group: HeroEdgeGroup.DELIVERIES,
		// Out along the axis, then up/down the shared riser, then into the facility.
		waypoints: [
			{ x: ENT_X + EDGE_GAP[HeroNodeRole.STORAGE], y: AXIS_Y },
			{ x: DELIVERY_RISER_X, y: AXIS_Y },
			{ x: DELIVERY_RISER_X, y: to.y },
			{ x: to.x - EDGE_GAP[HeroNodeRole.FACILITY], y: to.y },
		],
	}
})

/** Fixed polyline edges: inlets → Recepción → trunk → Terminal Costa → facilities. */
export const HERO_EDGES: readonly HeroEdgeSpec[] = [
	...INLET_EDGES,
	...TRUNK_EDGES,
	...DELIVERY_EDGES,
] as const

// ============================================================================
// PATH HELPERS
// ============================================================================

/** Build the SVG path string ("M x y L x y …") for an edge's polyline. */
export function heroEdgePath(edge: HeroEdgeSpec): string {
	const [first, ...rest] = edge.waypoints
	const lines = rest.map((p) => `L ${p.x} ${p.y}`).join(" ")
	return `M ${first.x} ${first.y} ${lines}`
}

/** A flanged joint on a pipe run: where it sits and which way the pipe points. */
export interface HeroEdgeJoint {
	x: number
	y: number
	/** Pipe bearing at the joint, in degrees — flanges render perpendicular to it. */
	angleDeg: number
}

/**
 * Flange positions along an edge: both ends plus every bend. At a bend the
 * flange bisects the incoming and outgoing bearings, so it reads as a real
 * mitred spool joint instead of a line crossing the corner at random.
 */
export function heroEdgeJoints(edge: HeroEdgeSpec): HeroEdgeJoint[] {
	const pts = edge.waypoints
	const bearing = (i: number): number => {
		const a = pts[i]
		const b = pts[i + 1]
		return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
	}

	return pts.map((p, i) => {
		if (i === 0) return { x: p.x, y: p.y, angleDeg: bearing(0) }
		if (i === pts.length - 1) return { x: p.x, y: p.y, angleDeg: bearing(pts.length - 2) }
		// Bend: bisect the two bearings via unit vectors, so ±180° wraps safely.
		const incoming = (bearing(i - 1) * Math.PI) / 180
		const outgoing = (bearing(i) * Math.PI) / 180
		const bx = Math.cos(incoming) + Math.cos(outgoing)
		const by = Math.sin(incoming) + Math.sin(outgoing)
		return { x: p.x, y: p.y, angleDeg: (Math.atan2(by, bx) * 180) / Math.PI }
	})
}

/** Total polyline length of an edge (viewBox units) — used for dash sizing. */
export function heroEdgeLength(edge: HeroEdgeSpec): number {
	let length = 0
	for (let i = 1; i < edge.waypoints.length; i++) {
		const a = edge.waypoints[i - 1]
		const b = edge.waypoints[i]
		length += Math.hypot(b.x - a.x, b.y - a.y)
	}
	return length
}

// ============================================================================
// EDGE-GROUP ACTIVITY — map live flows onto the illustrative edges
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
 * Derive per-group activity from live flows. Seed movements run between
 * stations, so activity aggregates around the two custody points:
 * - inlets:     any flow touching Recepción (crude entering/leaving the head station)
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
