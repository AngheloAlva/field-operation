/**
 * seed/corridor.ts — fictional operator and trace (PROJECT.md §8.1, verbatim).
 *
 * The whole geography lives in this parameterized file. No screen, query or
 * computation knows a site name; swapping corridors means replacing this file.
 *
 * The geographic anchor and bearing below are INVENTED: they produce a
 * plausible mountain-to-coast polyline inside Chile (Andes of the Región de
 * O'Higgins down to the coast of the Región del Maule) but identify no real
 * pipeline.
 */
import { interpolateElevation } from "@/lib/domain/profile"

export const OPERATOR = {
	name: "Ducto Andino S.A.", // ficticio
	line: "Línea Troncal Cordillera–Costa",
	contractor: "Patrullaje Sur Ltda.", // ficticio
}

export type CorridorKind = "HEAD_STATION" | "VALVE" | "CROSSING" | "STATION" | "TERMINAL"

export interface CorridorPoint {
	kp: number
	name: string
	elevation: number
	kind: CorridorKind
}

export const CORRIDOR: CorridorPoint[] = [
	{ kp: 0, name: "Paso Alto", elevation: 2100, kind: "HEAD_STATION" },
	{ kp: 18, name: "Quebrada Honda", elevation: 1480, kind: "VALVE" },
	{ kp: 34, name: "Portezuelo", elevation: 760, kind: "VALVE" },
	{ kp: 52, name: "Alto del Río", elevation: 480, kind: "CROSSING" },
	{ kp: 78, name: "Vega Central", elevation: 310, kind: "VALVE" },
	{ kp: 104, name: "Llano Grande", elevation: 140, kind: "STATION" },
	{ kp: 131, name: "Río Claro", elevation: 95, kind: "CROSSING" },
	{ kp: 158, name: "Cuesta Baja", elevation: 70, kind: "VALVE" },
	{ kp: 182, name: "Puente Nuevo", elevation: 30, kind: "CROSSING" },
	{ kp: 204, name: "Terminal Costa", elevation: 12, kind: "TERMINAL" },
]

// El tramo sin cobertura es un dato del corredor, no una excepción del código.
export const NO_SIGNAL_RANGE = { fromKp: 0, toKp: 34 }

/**
 * Fictional geographic anchor of KP 0 (the head station in the Andes). Not a
 * real place. Chosen so the whole trace stays on the Chilean side: KP 0 sits
 * west of the border range, KP 204 ends just inland of the Maule coast.
 */
export const CORRIDOR_ANCHOR = { lat: -34.56, lng: -70.42 }

/** Base heading of the descent, degrees clockwise from north (west-southwest). */
export const CORRIDOR_BASE_BEARING_DEG = 246

const EARTH_RADIUS_M = 6_371_000
const toRad = (deg: number): number => (deg * Math.PI) / 180
const toDeg = (rad: number): number => (rad * 180) / Math.PI

/**
 * Heading of the trace at a given KP. The two slow sine terms bend the
 * polyline so it reads as a road following terrain, not a ruler line.
 */
export function corridorBearingAtKp(kp: number): number {
	return CORRIDOR_BASE_BEARING_DEG + 16 * Math.sin(kp / 17) + 8 * Math.sin(kp / 41 + 1.7)
}

function destination(
	from: { lat: number; lng: number },
	bearingDeg: number,
	distanceM: number
): { lat: number; lng: number } {
	const delta = distanceM / EARTH_RADIUS_M
	const theta = toRad(bearingDeg)
	const phi1 = toRad(from.lat)
	const lambda1 = toRad(from.lng)
	const phi2 = Math.asin(
		Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta)
	)
	const lambda2 =
		lambda1 +
		Math.atan2(
			Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
			Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2)
		)
	return { lat: toDeg(phi2), lng: toDeg(lambda2) }
}

/**
 * Interpolates a KP into lat/lng by walking the polyline from the anchor in
 * 1 km steps along the varying bearing. Pure and deterministic.
 */
export function kpToLatLng(kp: number): { lat: number; lng: number } {
	let position = { ...CORRIDOR_ANCHOR }
	let walked = 0
	while (walked < kp) {
		const stepKm = Math.min(1, kp - walked)
		position = destination(position, corridorBearingAtKp(walked), stepKm * 1000)
		walked += stepKm
	}
	return position
}

/** Piecewise-linear elevation profile over the corridor milestones. */
export function elevationAtKp(kp: number): number {
	return interpolateElevation(CORRIDOR, kp)
}

export function isInNoSignalRange(kp: number): boolean {
	return kp >= NO_SIGNAL_RANGE.fromKp && kp <= NO_SIGNAL_RANGE.toKp
}
