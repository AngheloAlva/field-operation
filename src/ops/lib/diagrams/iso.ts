/**
 * Isometric drawing helpers — pure geometry, no React.
 *
 * World space: x and y lie on the ground, z points up. The camera looks from
 * the +x/+y corner, so on screen +x runs down-right, +y runs down-left and z
 * runs straight up. Every helper returns SVG path data already projected.
 *
 * Faces carry a tone instead of a color: the top is the lightest, the face
 * turned to +y (left on screen) is the mid tone and the face turned to +x
 * (right on screen) is the darkest. Light comes from the upper left.
 */

const COS = Math.cos(Math.PI / 6)
const SIN = 0.5

export interface IsoPoint {
	x: number
	y: number
}

export interface GroundPoint {
	x: number
	y: number
}

export const IsoTone = { TOP: "top", LEFT: "left", RIGHT: "right" } as const
export type IsoTone = (typeof IsoTone)[keyof typeof IsoTone]

export interface IsoFace {
	d: string
	tone: IsoTone
}

/** Project a world point to screen space. */
export function project(x: number, y: number, z = 0): IsoPoint {
	return { x: (x - y) * COS, y: (x + y) * SIN - z }
}

/** Depth key for the painter's order: larger is closer to the camera. */
export function depthOf(x: number, y: number): number {
	return x + y
}

function n(value: number): string {
	return (Math.round(value * 100) / 100).toString()
}

/** Closed (or open) SVG path through projected points. */
export function polygonPath(points: readonly IsoPoint[], close = true): string {
	const [first, ...rest] = points
	const body = rest.map((p) => `L${n(p.x)} ${n(p.y)}`).join("")
	return `M${n(first.x)} ${n(first.y)}${body}${close ? "Z" : ""}`
}

/** Axis-aligned box from its min corner: the three faces the camera sees. */
export function isoBox(
	x: number,
	y: number,
	z: number,
	w: number,
	d: number,
	h: number
): IsoFace[] {
	const top = z + h
	return [
		{
			tone: IsoTone.LEFT,
			d: polygonPath([
				project(x, y + d, z),
				project(x + w, y + d, z),
				project(x + w, y + d, top),
				project(x, y + d, top),
			]),
		},
		{
			tone: IsoTone.RIGHT,
			d: polygonPath([
				project(x + w, y + d, z),
				project(x + w, y, z),
				project(x + w, y, top),
				project(x + w, y + d, top),
			]),
		},
		{
			tone: IsoTone.TOP,
			d: polygonPath([
				project(x, y, top),
				project(x + w, y, top),
				project(x + w, y + d, top),
				project(x, y + d, top),
			]),
		},
	]
}

/**
 * Prism over a convex ground polygon. Only the side faces turned toward the
 * camera are returned, back to front, followed by the top.
 */
export function isoPrism(footprint: readonly GroundPoint[], z: number, h: number): IsoFace[] {
	const count = footprint.length
	const cx = footprint.reduce((sum, p) => sum + p.x, 0) / count
	const cy = footprint.reduce((sum, p) => sum + p.y, 0) / count
	const sides: Array<IsoFace & { depth: number }> = []

	for (let i = 0; i < count; i++) {
		const a = footprint[i]
		const b = footprint[(i + 1) % count]
		// Outward normal: perpendicular to the edge, pointing away from the centroid.
		let nx = b.y - a.y
		let ny = a.x - b.x
		const mx = (a.x + b.x) / 2
		const my = (a.y + b.y) / 2
		if (nx * (mx - cx) + ny * (my - cy) < 0) {
			nx = -nx
			ny = -ny
		}
		if (nx + ny <= 0) continue
		sides.push({
			tone: ny >= nx ? IsoTone.LEFT : IsoTone.RIGHT,
			depth: depthOf(mx, my),
			d: polygonPath([
				project(a.x, a.y, z),
				project(b.x, b.y, z),
				project(b.x, b.y, z + h),
				project(a.x, a.y, z + h),
			]),
		})
	}

	sides.sort((p, q) => p.depth - q.depth)
	return [
		...sides.map(({ d, tone }) => ({ d, tone })),
		{ tone: IsoTone.TOP, d: polygonPath(footprint.map((p) => project(p.x, p.y, z + h))) },
	]
}

/** Screen radii of a ground circle of world radius `r`. */
export function ellipseRadii(r: number): { rx: number; ry: number } {
	return { rx: r * Math.SQRT2 * COS, ry: r * Math.SQRT2 * SIN }
}

export interface IsoCylinder {
	/** Visible wall: front arc of the base up to the front arc of the roof. */
	wall: string
	/** Roof ellipse. */
	top: { cx: number; cy: number; rx: number; ry: number }
	/** Base centre on screen, for anything that hangs off the wall. */
	base: IsoPoint
}

/** Upright cylinder standing on `z`. */
export function isoCylinder(cx: number, cy: number, z: number, r: number, h: number): IsoCylinder {
	const base = project(cx, cy, z)
	const roof = project(cx, cy, z + h)
	const { rx, ry } = ellipseRadii(r)
	const wall =
		`M${n(base.x - rx)} ${n(base.y)}` +
		`A${n(rx)} ${n(ry)} 0 0 0 ${n(base.x + rx)} ${n(base.y)}` +
		`L${n(roof.x + rx)} ${n(roof.y)}` +
		`A${n(rx)} ${n(ry)} 0 0 1 ${n(roof.x - rx)} ${n(roof.y)}Z`
	return { wall, top: { cx: roof.x, cy: roof.y, rx, ry }, base }
}

/**
 * Front half of the ellipse a cylinder wall draws at height `z` — a weld seam
 * or a liquid line. It starts and ends on the wall outline.
 */
export function wallArc(cx: number, cy: number, z: number, r: number): string {
	const c = project(cx, cy, z)
	const { rx, ry } = ellipseRadii(r)
	return `M${n(c.x - rx)} ${n(c.y)}A${n(rx)} ${n(ry)} 0 0 0 ${n(c.x + rx)} ${n(c.y)}`
}

/**
 * Pipe run along the ground at height `z`, with rounded elbows. Returns the
 * path and its screen length (used to pace the flow animation).
 */
export function pipePath(
	route: readonly GroundPoint[],
	z: number,
	elbow = 7
): { d: string; length: number } {
	const pts = route.map((p) => project(p.x, p.y, z))
	let d = `M${n(pts[0].x)} ${n(pts[0].y)}`
	let length = 0

	for (let i = 1; i < pts.length; i++) {
		const prev = pts[i - 1]
		const here = pts[i]
		const seg = Math.hypot(here.x - prev.x, here.y - prev.y)
		length += seg
		const next = pts[i + 1]
		if (!next) {
			d += `L${n(here.x)} ${n(here.y)}`
			continue
		}
		const out = Math.hypot(next.x - here.x, next.y - here.y)
		const cut = Math.min(elbow, seg / 2, out / 2)
		const before = {
			x: here.x - ((here.x - prev.x) / seg) * cut,
			y: here.y - ((here.y - prev.y) / seg) * cut,
		}
		const after = {
			x: here.x + ((next.x - here.x) / out) * cut,
			y: here.y + ((next.y - here.y) / out) * cut,
		}
		d += `L${n(before.x)} ${n(before.y)}Q${n(here.x)} ${n(here.y)} ${n(after.x)} ${n(after.y)}`
	}

	return { d, length }
}

export interface IsoBounds {
	minX: number
	minY: number
	maxX: number
	maxY: number
}

/** Screen bounding box of world points given as [x, y, z]. */
export function boundsOf(points: ReadonlyArray<readonly [number, number, number]>): IsoBounds {
	const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
	for (const [x, y, z] of points) {
		const p = project(x, y, z)
		bounds.minX = Math.min(bounds.minX, p.x)
		bounds.minY = Math.min(bounds.minY, p.y)
		bounds.maxX = Math.max(bounds.maxX, p.x)
		bounds.maxY = Math.max(bounds.maxY, p.y)
	}
	return bounds
}
