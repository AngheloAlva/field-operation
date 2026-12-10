/**
 * Isometric figures of the crude movement hero — pure SVG, no state.
 *
 * One figure per node kind, so a head station, a pump station, a terminal,
 * the custody valve, the process plant and the berth never look alike. Every
 * part is a filled solid painted back to front: nearer parts hide farther
 * ones, and no line floats in the air.
 *
 * Line color comes from the `--iso-line` custom property, so a parent `<g>`
 * can re-tint a whole figure (hover, selection) without re-rendering it.
 */

import type { ReactNode } from "react"
import {
	IsoTone,
	isoBox,
	isoCylinder,
	isoPrism,
	polygonPath,
	project,
	wallArc,
	type IsoFace,
} from "@/ops/lib/diagrams/iso"
import { PAD_H, TANK } from "@/ops/lib/diagrams/heroScene"

// ============================================================================
// PAINT
// ============================================================================

const FILL: Record<IsoTone, string> = {
	[IsoTone.TOP]: "var(--iso-top)",
	[IsoTone.LEFT]: "var(--iso-left)",
	[IsoTone.RIGHT]: "var(--iso-right)",
}

const LINE = {
	stroke: "var(--iso-line)",
	strokeWidth: 1,
	strokeLinejoin: "round",
	strokeLinecap: "round",
	vectorEffect: "non-scaling-stroke",
} as const

/** Gradient ids defined once by <IsoDefs> and shared by every round part. */
const WALL_GRADIENT = "iso-wall-shade"

export function IsoDefs() {
	return (
		<defs>
			<linearGradient id={WALL_GRADIENT} x1="0" y1="0" x2="1" y2="0">
				<stop offset="0" stopColor="var(--iso-left)" />
				<stop offset="0.28" stopColor="var(--iso-top)" />
				<stop offset="1" stopColor="var(--iso-right)" />
			</linearGradient>
		</defs>
	)
}

function Solid({ faces, fill }: { faces: IsoFace[]; fill?: Partial<Record<IsoTone, string>> }) {
	return (
		<>
			{faces.map((face, i) => (
				<path key={i} d={face.d} fill={fill?.[face.tone] ?? FILL[face.tone]} {...LINE} />
			))}
		</>
	)
}

/** Upright round part: shaded wall, roof, and optional seams around the wall. */
function Round({
	x,
	y,
	z = 0,
	r,
	h,
	seams = [],
	children,
}: {
	x: number
	y: number
	z?: number
	r: number
	h: number
	seams?: readonly number[]
	children?: ReactNode
}) {
	const cylinder = isoCylinder(x, y, z, r, h)
	return (
		<>
			<path d={cylinder.wall} fill={`url(#${WALL_GRADIENT})`} {...LINE} />
			{seams.map((seamZ) => (
				<path
					key={seamZ}
					d={wallArc(x, y, z + seamZ, r)}
					fill="none"
					{...LINE}
					strokeOpacity={0.4}
				/>
			))}
			<ellipse {...cylinder.top} fill="var(--iso-top)" {...LINE} />
			{children}
		</>
	)
}

/** Rectangle drawn on the face of a box turned to +y (left on screen). */
function onLeftFace(faceY: number, x0: number, x1: number, z0: number, z1: number): string {
	return polygonPath([
		project(x0, faceY, z0),
		project(x1, faceY, z0),
		project(x1, faceY, z1),
		project(x0, faceY, z1),
	])
}

/** Rectangle drawn on the face of a box turned to +x (right on screen). */
function onRightFace(faceX: number, y0: number, y1: number, z0: number, z1: number): string {
	return polygonPath([
		project(faceX, y0, z0),
		project(faceX, y1, z0),
		project(faceX, y1, z1),
		project(faceX, y0, z1),
	])
}

function Opening({ d }: { d: string }) {
	return <path d={d} fill="var(--iso-glass)" {...LINE} strokeOpacity={0.7} />
}

// ============================================================================
// GROUND
// ============================================================================

interface PlateProps {
	x: number
	y: number
	w: number
	d: number
}

const PAD_FILL = {
	[IsoTone.TOP]: "var(--iso-pad)",
	[IsoTone.LEFT]: "var(--iso-pad-side)",
	[IsoTone.RIGHT]: "var(--iso-pad-side)",
} as const

/** Concrete pad: a thin slab whose top is the ground the figures stand on. */
export function IsoPad({ x, y, w, d }: PlateProps) {
	return <Solid faces={isoBox(x, y, -PAD_H, w, d, PAD_H)} fill={PAD_FILL} />
}

/** Water: a flat sheet one pad thickness below the ground, with a few ripples. */
export function IsoWater({ x, y, w, d }: PlateProps) {
	const sheet = polygonPath([
		project(x, y, -PAD_H),
		project(x + w, y, -PAD_H),
		project(x + w, y + d, -PAD_H),
		project(x, y + d, -PAD_H),
	])
	const ripples: Array<[number, number, number]> = [
		[0.14, 0.22, 26],
		[0.52, 0.12, 20],
		[0.3, 0.62, 30],
		[0.72, 0.8, 22],
		[0.8, 0.36, 18],
		[0.1, 0.86, 20],
	]
	return (
		<>
			<path d={sheet} fill="var(--iso-water)" {...LINE} strokeOpacity={0.5} />
			{ripples.map(([u, v, len], i) => {
				const a = project(x + w * u, y + d * v, -PAD_H)
				const b = project(x + w * u + len, y + d * v, -PAD_H)
				return (
					<path
						key={i}
						d={`M${a.x} ${a.y}L${b.x} ${b.y}`}
						fill="none"
						stroke="var(--iso-water-line)"
						strokeWidth={1.25}
						strokeLinecap="round"
					/>
				)
			})}
		</>
	)
}

// ============================================================================
// TANK
// ============================================================================

interface IsoTankProps {
	x: number
	y: number
	/** Fill ratio 0–1. */
	ratio: number
	isAlarm: boolean
}

/** Bearing of the level gauge on the shell, measured from +x toward +y. */
const GAUGE_BEARING = (72 * Math.PI) / 180
const GAUGE_W = 5

/**
 * Storage tank: squat shell with two weld seams, a rimmed roof with its vent,
 * and a level gauge board on the shell. The gauge fills with the live level.
 */
export function IsoTank({ x, y, ratio, isAlarm }: IsoTankProps) {
	const { r, h } = TANK
	const gaugeAt = project(x + r * Math.cos(GAUGE_BEARING), y + r * Math.sin(GAUGE_BEARING), 0)
	const gaugeH = h - 7
	const gaugeTop = gaugeAt.y - h + 4
	const fillH = Math.max(0, Math.min(1, ratio)) * gaugeH
	const roofRim = isoCylinder(x, y, h, r - 4.5, 0).top
	const vent = isoCylinder(x, y, h, 3, 2.5)

	return (
		<Round x={x} y={y} r={r} h={h} seams={[h / 3, (2 * h) / 3]}>
			<ellipse {...roofRim} fill="none" {...LINE} strokeOpacity={0.45} />
			<path d={vent.wall} fill="var(--iso-left)" {...LINE} />
			<ellipse {...vent.top} fill="var(--iso-top)" {...LINE} />

			{/* Level gauge board */}
			<rect
				x={gaugeAt.x - GAUGE_W / 2}
				y={gaugeTop}
				width={GAUGE_W}
				height={gaugeH}
				rx={1.5}
				fill="var(--iso-top)"
				{...LINE}
			/>
			<rect
				x={gaugeAt.x - GAUGE_W / 2}
				y={gaugeTop + gaugeH - fillH}
				width={GAUGE_W}
				height={fillH}
				rx={1.5}
				fill={isAlarm ? "var(--ops-warning)" : "var(--ops-flow)"}
				className="hero-tank-level"
				data-tank-level
			/>
		</Round>
	)
}

// ============================================================================
// BUILDINGS
// ============================================================================

interface AtProps {
	x: number
	y: number
}

/** Roof slab that overhangs the walls it sits on. */
function Roof({ x, y, z, w, d }: { x: number; y: number; z: number; w: number; d: number }) {
	return <Solid faces={isoBox(x - 2, y - 2, z, w + 4, d + 4, 3)} />
}

/**
 * Pump station: a pump house with a roof vent, and the pump itself on its
 * skid in front of the door.
 */
export function IsoPumpStation({ x, y }: AtProps) {
	const hx = x - 18
	const hy = y - 16
	return (
		<>
			<Solid faces={isoBox(hx, hy, 0, 36, 32, 20)} />
			<Opening d={onLeftFace(hy + 32, x + 6, x + 14, 0, 13)} />
			<Opening d={onRightFace(hx + 36, y - 13, y - 5, 9, 15)} />
			<Roof x={hx} y={hy} z={20} w={36} d={32} />
			<Solid faces={isoBox(x - 6, y - 6, 23, 11, 11, 5)} />

			{/* Pump skid: base plate, pump casing, motor */}
			<Solid faces={isoBox(x - 14, y + 22, 0, 22, 11, 2)} />
			<Round x={x - 7} y={y + 27.5} z={2} r={4.5} h={8} />
			<Solid faces={isoBox(x - 1, y + 24, 2, 8, 7, 6)} />
		</>
	)
}

/**
 * Head station: control building with a penthouse and a radio mast — the
 * figure that marks where the line starts.
 */
export function IsoHeadStation({ x, y }: AtProps) {
	const hx = x - 22
	const hy = y - 17
	const mastFoot = project(hx + 8, hy + 8, 37)
	const mastTop = project(hx + 8, hy + 8, 62)
	const yardArm = [project(hx + 3, hy + 8, 54), project(hx + 13, hy + 8, 54)]
	return (
		<>
			<Solid faces={isoBox(hx, hy, 0, 42, 34, 20)} />
			<Opening d={onLeftFace(hy + 34, x + 8, x + 16, 0, 13)} />
			<Opening d={onLeftFace(hy + 34, hx + 6, hx + 20, 8, 14)} />
			<Opening d={onRightFace(hx + 42, y - 13, y - 4, 8, 14)} />
			<Opening d={onRightFace(hx + 42, y + 4, y + 13, 8, 14)} />
			<Roof x={hx} y={hy} z={20} w={42} d={34} />
			<Solid faces={isoBox(hx, hy, 23, 18, 18, 12)} />
			<Opening d={onLeftFace(hy + 18, hx + 3, hx + 15, 28, 32)} />
			<Solid faces={isoBox(hx - 1, hy - 1, 35, 20, 20, 2)} />
			<path
				d={`M${mastFoot.x} ${mastFoot.y}L${mastTop.x} ${mastTop.y}M${yardArm[0].x} ${yardArm[0].y}L${yardArm[1].x} ${yardArm[1].y}`}
				fill="none"
				{...LINE}
				strokeWidth={1.5}
			/>
			<circle cx={mastTop.x} cy={mastTop.y} r={1.75} fill="var(--iso-line)" />
		</>
	)
}

/** Terminal: long two-storey building with a row of windows. */
export function IsoTerminal({ x, y }: AtProps) {
	const hx = x - 24
	const hy = y - 20
	return (
		<>
			<Solid faces={isoBox(hx, hy, 0, 50, 40, 18)} />
			{[2, 14, 26].map((offset) => (
				<Opening key={offset} d={onLeftFace(hy + 40, hx + offset + 3, hx + offset + 11, 7, 13)} />
			))}
			<Opening d={onLeftFace(hy + 40, hx + 40, hx + 47, 0, 12)} />
			<Opening d={onRightFace(hx + 50, hy + 6, hy + 15, 7, 13)} />
			<Opening d={onRightFace(hx + 50, hy + 25, hy + 34, 7, 13)} />
			<Roof x={hx} y={hy} z={18} w={50} d={40} />
			<Solid faces={isoBox(hx, hy, 21, 26, 40, 13)} />
			{[6, 18, 30].map((offset) => (
				<Opening key={offset} d={onRightFace(hx + 26, hy + offset, hy + offset + 7, 25, 30)} />
			))}
			<Opening d={onLeftFace(hy + 40, hx + 4, hx + 22, 25, 30)} />
			<Solid faces={isoBox(hx - 1, hy - 1, 34, 28, 42, 2)} />
		</>
	)
}

// ============================================================================
// CUSTODY VALVE
// ============================================================================

/** Gate valve on the trunk: body between two flanges, stem and handwheel. */
export function IsoValve({ x, y }: AtProps) {
	const wheel = isoCylinder(x, y, 20, 8, 0).top
	const stemFoot = project(x, y, 10)
	const hub = project(x, y, 20)
	return (
		<>
			<Solid faces={isoBox(x - 10, y - 6.5, 0, 3, 13, 10)} />
			<Solid faces={isoBox(x - 7, y - 5, 0, 14, 10, 9)} />
			<Solid faces={isoBox(x + 7, y - 6.5, 0, 3, 13, 10)} />
			<path
				d={`M${stemFoot.x} ${stemFoot.y}L${hub.x} ${hub.y}`}
				fill="none"
				{...LINE}
				strokeWidth={2}
			/>
			<ellipse {...wheel} fill="none" {...LINE} strokeWidth={2} />
			<path
				d={`M${wheel.cx - wheel.rx} ${wheel.cy}L${wheel.cx + wheel.rx} ${wheel.cy}M${wheel.cx} ${wheel.cy - wheel.ry}L${wheel.cx} ${wheel.cy + wheel.ry}`}
				fill="none"
				{...LINE}
			/>
		</>
	)
}

// ============================================================================
// INLET
// ============================================================================

/** Shipper inlet: a metering skid with its meter run on top. */
export function IsoInlet({ x, y }: AtProps) {
	return (
		<>
			<Solid faces={isoBox(x - 8, y - 7, 0, 16, 14, 7)} />
			<Round x={x} y={y} z={7} r={3.5} h={5} />
		</>
	)
}

// ============================================================================
// PROCESS PLANT
// ============================================================================

/** Process plant: stack, two columns with platforms, and the unit building. */
export function IsoPlant({ x, y }: AtProps) {
	return (
		<>
			<Round x={x - 26} y={y - 22} r={3.5} h={70} seams={[52, 60]} />
			<Round x={x - 8} y={y - 18} r={9} h={50} seams={[16, 32]} />
			<Round x={x + 14} y={y - 20} r={7} h={36} seams={[14, 26]} />
			<Solid faces={isoBox(x - 26, y - 2, 0, 46, 24, 13)} />
			<Opening d={onLeftFace(y + 22, x - 20, x - 12, 0, 10)} />
			<Opening d={onLeftFace(y + 22, x - 4, x + 14, 5, 10)} />
			<Roof x={x - 26} y={y - 2} z={13} w={46} d={24} />
		</>
	)
}

// ============================================================================
// BERTH
// ============================================================================

interface IsoPierProps {
	x: number
	y: number
	w: number
	d: number
}

/** Pier: deck from the shore to the berth head, with the loading arm at its end. */
export function IsoPier({ x, y, w, d }: IsoPierProps) {
	const armFoot = project(x + w - 9, y + d / 2, 12)
	const armElbow = project(x + w - 2, y + d / 2, 22)
	const armTip = project(x + w + 14, y + d / 2, 13)
	return (
		<>
			<Solid faces={isoBox(x, y, -PAD_H, w, d, PAD_H)} fill={PAD_FILL} />
			<Solid faces={isoBox(x + w - 14, y + d / 2 - 5, 0, 10, 10, 12)} />
			<path
				d={`M${armFoot.x} ${armFoot.y}L${armElbow.x} ${armElbow.y}L${armTip.x} ${armTip.y}`}
				fill="none"
				{...LINE}
				strokeWidth={2}
			/>
			<circle cx={armElbow.x} cy={armElbow.y} r={1.75} fill="var(--iso-line)" />
		</>
	)
}

interface IsoVesselProps {
	x: number
	y: number
	beam: number
	length: number
}

/** Tanker alongside: hull with a pointed bow, cargo hatches and the bridge aft. */
export function IsoVessel({ x, y, beam, length }: IsoVesselProps) {
	const stern = y + length
	const hull = [
		{ x: x + beam / 2, y },
		{ x: x + beam, y: y + 28 },
		{ x: x + beam, y: stern },
		{ x, y: stern },
		{ x, y: y + 28 },
	]
	const deck = 8
	const hatches = [36, 62, 88].map((offset) =>
		polygonPath([
			project(x + 8, y + offset, deck),
			project(x + beam - 8, y + offset, deck),
			project(x + beam - 8, y + offset + 18, deck),
			project(x + 8, y + offset + 18, deck),
		])
	)
	return (
		<>
			<Solid faces={isoPrism(hull, -PAD_H, deck + PAD_H)} />
			{hatches.map((d, i) => (
				<path key={i} d={d} fill="var(--iso-left)" {...LINE} strokeOpacity={0.6} />
			))}
			<Solid faces={isoBox(x + 5, stern - 34, deck, beam - 10, 26, 11)} />
			<Opening d={onLeftFace(stern - 8, x + 8, x + beam - 8, deck + 5, deck + 9)} />
			<Solid faces={isoBox(x + 7, stern - 32, deck + 11, beam - 14, 12, 6)} />
			<Round x={x + beam / 2} y={stern - 14} z={deck + 11} r={3.5} h={9} />
		</>
	)
}
