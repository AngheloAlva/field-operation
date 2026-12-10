"use client"

/**
 * CrudeMovementDiagram — the control room hero.
 *
 * An isometric drawing of the line (lib/diagrams/heroScene.ts) fed with the
 * current state of the dataset:
 *   1. Tank level gauges and pipe flow follow the ops store.
 *   2. Custody boundary on the ground — Recepción 15 °C / Entrega 60 °F.
 *   3. Custody-difference chip at the boundary (lib/volumetrics/custody).
 *   4. Every station, tank and the custody valve is a button → selectEntity
 *      (+ ?focus= via useFocusSync on the page).
 *   5. Per-node status via resolveNodeStatus, shown as an icon + label under
 *      the station name. A normal node shows nothing: silence means normal.
 *
 * The drawing is SVG and scales with the panel; the labels are HTML on top of
 * it and keep the type scale of the rest of the app at any width.
 */

import { memo, useCallback, useMemo, useState, type CSSProperties, type ReactNode } from "react"
import Link from "next/link"
import type { PipelineWorld, Station, Tank } from "@/ops/lib/domain"
import { CUSTODY_MANIFOLD_TAG } from "@/ops/lib/data/canonical"
import { formatPk } from "@/ops/lib/format"
import { resolveNodeStatus, NodeStatus } from "@/ops/lib/domain/nodeStatus"
import { computeCustodyDiff, custodyToleranceBand } from "@/ops/lib/volumetrics/custody"
import { MODULE_PATH } from "@/ops/lib/focus/focusUrl"
import { CUSTODY_DIFF_ANCHOR } from "@/ops/components/control-room/CustodyDiffPanel"
import { useSimulationStore, selectTankLevel, useActiveFlows } from "@/ops/store/simulationStore"
import { useSelectionStore, EntityType } from "@/ops/store/selectionStore"
import { useCaptureStore } from "@/ops/store/captureStore"
import { cn } from "@/ops/lib/cn"
import { flowRateToAnimDur } from "@/ops/lib/diagrams/layout"
import { depthOf, pipePath, polygonPath, project } from "@/ops/lib/diagrams/iso"
import {
	HERO_BOUNDARY,
	HERO_NODES,
	HERO_PADS,
	HERO_PIER,
	HERO_PIPES,
	HERO_TANKS,
	HERO_TANK_LINES,
	HERO_VESSEL,
	HERO_VIEW,
	HERO_WATER,
	HeroNodeKind,
	LabelPlacement,
	PIPE_Z,
	TANK,
	computeEdgeGroupActivity,
	type HeroFlowTags,
	type HeroNode,
	type HeroPipe,
	type HeroTank,
} from "@/ops/lib/diagrams/heroScene"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { ScrollHint } from "@/ops/components/shared/ScrollHint"
import { shortStationName } from "@/ops/components/shared/stationName"
import { StatusIcon, StatusKind, STATUS_SPEC } from "@/ops/components/shared/StatusIcon"
import { TANK_HIGH_LEVEL_ALARM } from "@/ops/lib/simulation/types"
import {
	IsoDefs,
	IsoHeadStation,
	IsoInlet,
	IsoPad,
	IsoPier,
	IsoPlant,
	IsoPumpStation,
	IsoTank,
	IsoTerminal,
	IsoValve,
	IsoVessel,
	IsoWater,
} from "./HeroIsoFigures"

// ============================================================================
// CONSTANTS
// ============================================================================

/** Rendered width cap — the drawing stops growing on ultra-wide panels. */
const VIEW_MAX_W = 1500
/** Below this width the diagram scrolls sideways instead of crowding labels. */
const VIEW_MIN_W = 1120

/** Node status → how it is shown. OK shows nothing: silence means normal. */
const NODE_STATUS: Record<NodeStatus, { kind: StatusKind; label: string } | null> = {
	[NodeStatus.OK]: null,
	[NodeStatus.PERMIT]: { kind: StatusKind.PERMIT, label: "Permiso" },
	[NodeStatus.LOTO]: { kind: StatusKind.LOCKED, label: "Bloqueado" },
	[NodeStatus.ALERT]: { kind: StatusKind.CATHODIC, label: "Alerta" },
}

const STATUS_LABEL_ES: Record<NodeStatus, string> = {
	[NodeStatus.OK]: "normal",
	[NodeStatus.PERMIT]: "con permiso de trabajo",
	[NodeStatus.LOTO]: "bloqueado (LOTO)",
	[NodeStatus.ALERT]: "en alerta",
}

const M3_FORMAT = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 })
const PCT_FORMAT = new Intl.NumberFormat("es-CL", {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2,
})

/** Place an HTML label on a world point of the drawing. */
function at(x: number, y: number, z = 0): CSSProperties {
	const p = project(x, y, z)
	return {
		left: `${((p.x - HERO_VIEW.x) / HERO_VIEW.width) * 100}%`,
		top: `${((p.y - HERO_VIEW.y) / HERO_VIEW.height) * 100}%`,
	}
}

const PLACEMENT_CLASS: Record<LabelPlacement, string> = {
	[LabelPlacement.BELOW]: "-translate-x-1/2 translate-y-1.5 items-center text-center",
	[LabelPlacement.ABOVE]: "-translate-x-1/2 -translate-y-full items-center text-center",
	[LabelPlacement.LEFT]: "-translate-x-full -translate-y-1/2 items-end text-right",
}

/** Line color of a figure: teal when selected, darker when hovered. */
function lineStyle(isSelected: boolean, isHovered: boolean): CSSProperties | undefined {
	if (isSelected) return { "--iso-line": "var(--primary)" } as CSSProperties
	if (isHovered) return { "--iso-line": "var(--ops-ink-secondary)" } as CSSProperties
	return undefined
}

// ============================================================================
// PIPES
// ============================================================================

/** Screen distance between two flow dashes. */
const DASH_PITCH = 26
/**
 * Screen distance a dash travels per second of the flow-rate tempo
 * (flowRateToAnimDur, 1–6 s). Low on purpose: the crude should drift, so the
 * eye reads direction without the pipes pulling attention from the numbers.
 */
const FLOW_PACE = 45

interface PipeProps {
	pipe: HeroPipe
	isActive: boolean
	flowRateM3h: number
}

/** Pipe casing — drawn for every pipe before any core, so shared runs stay clean. */
function PipeCasing({ d }: { d: string }) {
	return (
		<path
			d={d}
			fill="none"
			stroke="var(--iso-pipe)"
			strokeWidth={5.5}
			strokeLinecap="round"
			strokeLinejoin="round"
		/>
	)
}

/**
 * Pipe core: a pale bore when the pipe is still; when crude is moving, teal
 * dashes travel along it at a pace set by the flow rate.
 */
const PipeCore = memo(function PipeCore({ pipe, isActive, flowRateM3h }: PipeProps) {
	const { d, length } = pipePath(pipe.route, PIPE_Z)
	if (!isActive) {
		return (
			<path
				d={d}
				fill="none"
				stroke="var(--iso-pipe-core)"
				strokeWidth={2}
				strokeLinecap="round"
				strokeLinejoin="round"
				data-edge-id={pipe.id}
			/>
		)
	}
	// pathLength normalises the dash pattern to 100 so it tiles without a seam.
	const dashes = Math.max(2, Math.round(length / DASH_PITCH))
	const period = 100 / dashes
	const seconds = flowRateToAnimDur(flowRateM3h) * (length / FLOW_PACE)
	return (
		<g data-edge-id={pipe.id} data-hero-flow>
			<path
				d={d}
				fill="none"
				stroke="color-mix(in oklab, var(--ops-flow) 22%, white)"
				strokeWidth={3}
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			<path
				d={d}
				pathLength={100}
				fill="none"
				stroke="var(--ops-flow)"
				strokeWidth={3}
				strokeLinecap="round"
				strokeDasharray={`${period * 0.4} ${period * 0.6}`}
				className="hero-flow-motion"
				style={{ animation: `flow-dash ${seconds.toFixed(1)}s linear infinite` }}
			/>
		</g>
	)
})

// ============================================================================
// LABELS — HTML on top of the drawing
// ============================================================================

interface NodeLabelProps {
	node: HeroNode
	station: Station
	status: NodeStatus
	isSelected: boolean
	onSelect: (stationId: string) => void
	onHover: (id: string | null) => void
}

/** Station label: name over one line with the kilometre point and, only when not normal, its state. */
const NodeLabel = memo(function NodeLabel({
	node,
	station,
	status,
	isSelected,
	onSelect,
	onHover,
}: NodeLabelProps) {
	const shown = NODE_STATUS[status]
	const onTrunk = node.kind !== HeroNodeKind.PLANT && node.kind !== HeroNodeKind.BERTH
	return (
		<button
			type="button"
			onClick={() => onSelect(station.id)}
			onPointerEnter={() => onHover(station.id)}
			onPointerLeave={() => onHover(null)}
			onFocus={() => onHover(station.id)}
			onBlur={() => onHover(null)}
			aria-label={`${station.name} — estado ${STATUS_LABEL_ES[status]}`}
			aria-pressed={isSelected}
			data-status={status}
			data-node-tag={node.tag}
			className={cn(
				"focus-visible:ring-ring absolute flex flex-col rounded-md px-1.5 py-1 leading-tight whitespace-nowrap outline-none focus-visible:ring-2",
				PLACEMENT_CLASS[node.labelPlacement]
			)}
			style={at(...node.labelAt)}
		>
			<span
				className={cn("text-[13px] font-semibold", isSelected ? "text-primary" : "text-foreground")}
			>
				{shortStationName(station.name)}
			</span>
			{(onTrunk || shown) && (
				<span className="flex items-center gap-1.5 text-[11px]">
					{onTrunk && (
						<span className="text-muted-foreground font-mono tabular-nums">
							PK {formatPk(station.km)}
						</span>
					)}
					{shown && (
						<span
							className={cn(
								"inline-flex items-center gap-1 font-medium",
								STATUS_SPEC[shown.kind].color
							)}
						>
							<StatusIcon status={shown.kind} size={12} decorative />
							{shown.label}
						</span>
					)}
				</span>
			)}
		</button>
	)
})

interface TankLabelProps {
	tank: Tank
	spec: HeroTank
	isSelected: boolean
	onSelect: (tankId: string) => void
	onHover: (id: string | null) => void
	highlightSequence?: number
}

/** Tank label: tag and live level, hanging off the upper left of the roof. */
const TankLabel = memo(function TankLabel({
	tank,
	spec,
	isSelected,
	onSelect,
	onHover,
	highlightSequence,
}: TankLabelProps) {
	// Fine-grained per-tank subscription — only this label re-renders on a new level.
	const level = useSimulationStore(selectTankLevel(tank.id))
	const ratio = tank.capacityM3 > 0 ? Math.max(0, Math.min(1, level / tank.capacityM3)) : 0
	const isAlarm = ratio >= TANK_HIGH_LEVEL_ALARM
	const percent = (ratio * 100).toFixed(0)
	// The label hangs off the far rim of the roof, on the side free of neighbours.
	const onLeft = spec.labelSide === "left"
	const side = onLeft ? -1 : 1

	return (
		<button
			type="button"
			onClick={() => onSelect(tank.id)}
			onPointerEnter={() => onHover(tank.id)}
			onPointerLeave={() => onHover(null)}
			onFocus={() => onHover(tank.id)}
			onBlur={() => onHover(null)}
			aria-label={`Tanque ${tank.tag} — ${percent} por ciento${
				isAlarm ? " — alarma de nivel alto" : ""
			}`}
			aria-pressed={isSelected}
			data-tank-id={tank.id}
			className={cn(
				"focus-visible:ring-ring absolute flex -translate-y-full flex-col rounded-md px-1.5 py-1 leading-tight whitespace-nowrap outline-none focus-visible:ring-2",
				onLeft ? "-translate-x-full items-end text-right" : "items-start text-left"
			)}
			style={at(spec.x + side * TANK.r * 0.55, spec.y - side * TANK.r * 0.55, TANK.h + 6)}
		>
			{highlightSequence !== undefined && (
				<span
					key={highlightSequence}
					aria-hidden="true"
					className="capture-propagation-highlight pointer-events-none absolute inset-0 rounded-md"
				/>
			)}
			<span className="flex items-baseline gap-1.5">
				<span
					className={cn(
						"font-mono text-[11px] font-medium",
						isSelected ? "text-primary" : "text-muted-foreground"
					)}
				>
					{tank.tag}
				</span>
				<span
					className={cn(
						"text-[13px] font-semibold tabular-nums",
						isAlarm ? "text-ops-warning" : "text-foreground"
					)}
				>
					{percent}%
				</span>
			</span>
			<span className="text-muted-foreground font-mono text-[11px] tabular-nums">
				{M3_FORMAT.format(level)} m³
			</span>
		</button>
	)
})

/** Live level for a tank figure — kept apart so only the gauge re-renders. */
function LiveTank({ tank, spec }: { tank: Tank; spec: HeroTank }) {
	const level = useSimulationStore(selectTankLevel(tank.id))
	const ratio = tank.capacityM3 > 0 ? Math.max(0, Math.min(1, level / tank.capacityM3)) : 0
	return (
		<IsoTank x={spec.x} y={spec.y} ratio={ratio} isAlarm={ratio >= TANK_HIGH_LEVEL_ALARM} />
	)
}

// ============================================================================
// CUSTODY CHIP — Recepción ↔ Entrega difference at the boundary
// ============================================================================

interface CustodyChipData {
	month: string
	diffM3: number
	diffPct: number
}

const CUSTODY_TONE = {
	ok: { kind: StatusKind.OK, label: "Normal · ≤ ±0,5 %" },
	warning: { kind: StatusKind.WARNING, label: "Advertencia · ≤ ±1 %" },
	critical: { kind: StatusKind.CRITICAL, label: "Crítico · > ±1 %" },
} as const

function CustodyChip({
	data,
	highlightSequence,
}: {
	data: CustodyChipData
	highlightSequence?: number
}) {
	const tone = CUSTODY_TONE[custodyToleranceBand(data.diffPct)]
	const color = STATUS_SPEC[tone.kind].color

	// The chip lands on the custody-difference panel (CustodyDiffPanel) further
	// down the control room page.
	const href = `${MODULE_PATH.controlRoom}#${CUSTODY_DIFF_ANCHOR}`

	return (
		<Link
			href={href}
			className={cn(
				"bg-card hover:border-foreground/30 focus-visible:ring-ring absolute flex -translate-x-1/2 -translate-y-full flex-col gap-0.5 rounded-lg border px-3 py-2 whitespace-nowrap outline-none focus-visible:ring-2",
				highlightSequence !== undefined && "capture-propagation-highlight"
			)}
			style={at(HERO_BOUNDARY.to.x, HERO_BOUNDARY.to.y, 34)}
		>
			<span className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
				Diferencia de custodia
			</span>
			<span className={cn("flex items-center gap-1.5 text-[15px] font-semibold tabular-nums", color)}>
				<StatusIcon status={tone.kind} size={15} decorative />
				{M3_FORMAT.format(data.diffM3)} m³ · {PCT_FORMAT.format(data.diffPct)}%
			</span>
			<span className="text-muted-foreground text-[11px]">
				{tone.label} · <span className="font-mono tabular-nums">{data.month}</span>
			</span>
			<span className="text-muted-foreground text-[11px]">Resultado simulado · GSV 60 °F</span>
		</Link>
	)
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

interface CrudeMovementDiagramProps {
	world: PipelineWorld
}

/** One figure in the painter's queue. */
interface Drawable {
	key: string
	depth: number
	node: ReactNode
}

/**
 * CrudeMovementDiagram renders the fixed scene (heroScene) fed by the ops
 * stores. Self-contained: subscribes to levels, flows and selection directly,
 * so the page only has to mount it with the world.
 */
export function CrudeMovementDiagram({ world }: CrudeMovementDiagramProps) {
	const activeFlows = useActiveFlows()
	const selectEntity = useSelectionStore((s) => s.selectEntity)
	const selectedEntityId = useSelectionStore((s) => s.selectedEntityId)
	const propagation = useCaptureStore((state) => state.lastPropagation)
	const [hoveredId, setHoveredId] = useState<string | null>(null)

	// Reference day of the dataset (YYYY-MM-DD).
	const dataDay = useSimulationStore((s) => new Date(s.simulatedTime).toISOString().slice(0, 10))

	// ── Canonical lookups ────────────────────────────────────────────────────
	const stationByTag = useMemo(() => {
		const map = new Map<string, Station>()
		for (const station of world.stations) {
			if (station.tag) map.set(station.tag, station)
		}
		return map
	}, [world.stations])

	const tagByStationId = useMemo(() => {
		const map = new Map<string, string>()
		for (const [tag, station] of stationByTag) map.set(station.id, tag)
		return map
	}, [stationByTag])

	const tankByTag = useMemo(() => {
		const map = new Map<string, Tank>()
		for (const tank of world.tanks) map.set(tank.tag, tank)
		return map
	}, [world.tanks])

	const valveEquipment = useMemo(
		() => world.equipment.find((e) => e.tag === CUSTODY_MANIFOLD_TAG) ?? null,
		[world.equipment]
	)

	// ── Per-node status ──────────────────────────────────────────────────────
	const statusByTag = useMemo(() => {
		const map = new Map<string, NodeStatus>()
		for (const node of HERO_NODES) {
			const station = stationByTag.get(node.tag)
			if (station) map.set(node.tag, resolveNodeStatus(world, station.id, dataDay))
		}
		return map
	}, [world, stationByTag, dataDay])

	// ── Pipe activity ────────────────────────────────────────────────────────
	const groupActivity = useMemo(() => {
		const flowTags: HeroFlowTags[] = activeFlows.map((f) => ({
			fromTag: tagByStationId.get(f.fromNodeId) ?? null,
			toTag: tagByStationId.get(f.toNodeId) ?? null,
			flowRateM3h: f.flowRateM3h,
		}))
		return computeEdgeGroupActivity(flowTags)
	}, [activeFlows, tagByStationId])

	// ── Custody-difference chip ──────────────────────────────────────────────
	const custody = useMemo<CustodyChipData | null>(() => {
		const records = world.custodyDifferences
		if (records.length === 0) return null

		const dataMonth = dataDay.slice(0, 7)
		let pool = records.filter((r) => r.period.slice(0, 7) === dataMonth)
		let month = dataMonth
		if (pool.length === 0) {
			// Fallback: latest month available in the dataset
			month = records.reduce((max, r) => {
				const m = r.period.slice(0, 7)
				return m > max ? m : max
			}, "")
			pool = records.filter((r) => r.period.slice(0, 7) === month)
		}

		const originVolM3 = pool.reduce((sum, r) => sum + r.originVolM3, 0)
		const destVolM3 = pool.reduce((sum, r) => sum + r.destVolM3, 0)
		const { diffM3, diffPct } = computeCustodyDiff(originVolM3, destVolM3)
		return { month, diffM3, diffPct }
	}, [world.custodyDifferences, dataDay])

	// ── Handlers ─────────────────────────────────────────────────────────────
	const selectStation = useCallback(
		(stationId: string) => selectEntity(stationId, EntityType.STATION),
		[selectEntity]
	)
	const selectTank = useCallback(
		(tankId: string) => selectEntity(tankId, EntityType.TANK),
		[selectEntity]
	)
	const selectEquipment = useCallback(
		(equipmentId: string) => selectEntity(equipmentId, EntityType.EQUIPMENT),
		[selectEntity]
	)

	/** Wrap a figure so the drawing itself is clickable, like its label. */
	const interactive = (id: string | null, onSelect: (id: string) => void, figure: ReactNode) =>
		id === null ? (
			figure
		) : (
			<g
				onClick={() => onSelect(id)}
				onPointerEnter={() => setHoveredId(id)}
				onPointerLeave={() => setHoveredId(null)}
				style={{ cursor: "pointer", ...lineStyle(selectedEntityId === id, hoveredId === id) }}
			>
				{figure}
			</g>
		)

	// ── Painter's queue: every figure, back to front ─────────────────────────
	const drawables: Drawable[] = []

	for (const node of HERO_NODES) {
		const depth = depthOf(node.x, node.y)
		if (node.kind === HeroNodeKind.INLET) {
			drawables.push({ key: node.tag, depth, node: <IsoInlet x={node.x} y={node.y} /> })
			continue
		}
		if (node.kind === HeroNodeKind.VALVE) {
			drawables.push({
				key: node.tag,
				depth,
				node: interactive(
					valveEquipment?.id ?? null,
					selectEquipment,
					<IsoValve x={node.x} y={node.y} />
				),
			})
			continue
		}
		const station = stationByTag.get(node.tag)
		if (!station) continue
		const pos = { x: node.x, y: node.y }
		if (node.kind === HeroNodeKind.BERTH) {
			drawables.push({
				key: node.tag,
				depth,
				node: interactive(
					station.id,
					selectStation,
					<>
						<IsoPier {...HERO_PIER} />
						<IsoVessel {...HERO_VESSEL} />
					</>
				),
			})
			continue
		}
		const figure =
			node.kind === HeroNodeKind.HEAD ? (
				<IsoHeadStation {...pos} />
			) : node.kind === HeroNodeKind.TERMINAL ? (
				<IsoTerminal {...pos} />
			) : node.kind === HeroNodeKind.PLANT ? (
				<IsoPlant {...pos} />
			) : (
				<IsoPumpStation {...pos} />
			)
		drawables.push({ key: node.tag, depth, node: interactive(station.id, selectStation, figure) })
	}

	for (const spec of HERO_TANKS) {
		const tank = tankByTag.get(spec.tag)
		if (!tank) continue
		drawables.push({
			key: spec.tag,
			depth: depthOf(spec.x, spec.y),
			node: interactive(tank.id, selectTank, <LiveTank tank={tank} spec={spec} />),
		})
	}

	drawables.sort((a, b) => a.depth - b.depth)

	const boundaryPath = polygonPath(
		[
			project(HERO_BOUNDARY.from.x, HERO_BOUNDARY.from.y),
			project(HERO_BOUNDARY.to.x, HERO_BOUNDARY.to.y),
		],
		false
	)

	return (
		<InstrumentBezel
			label="Movimiento de crudo"
			sublabel={`${activeFlows.length} flujos activos`}
		>
			<div role="region" aria-label="Diagrama de movimiento de crudo">
				<ScrollHint />
				<div className="overflow-x-auto">
					<div
						className="relative mx-auto w-full"
						style={{
							aspectRatio: `${HERO_VIEW.width} / ${HERO_VIEW.height}`,
							maxWidth: `${VIEW_MAX_W}px`,
							minWidth: `${VIEW_MIN_W}px`,
						}}
					>
						<svg
							viewBox={`${HERO_VIEW.x} ${HERO_VIEW.y} ${HERO_VIEW.width} ${HERO_VIEW.height}`}
							preserveAspectRatio="xMidYMid meet"
							className="absolute inset-0 block h-full w-full"
							aria-hidden="true"
						>
							<IsoDefs />

							{/* Ground: water, then the pads the figures stand on */}
							<IsoWater {...HERO_WATER} />
							{HERO_PADS.map((pad) => (
								<IsoPad key={pad.id} {...pad} />
							))}

							{/* Custody boundary — a line across the ground at the valve */}
							<path
								d={boundaryPath}
								fill="none"
								stroke="var(--ops-ink-muted)"
								strokeWidth={1.25}
								strokeDasharray="6 5"
								strokeLinecap="round"
							/>

							{/* Pipes: every casing first, then the cores that carry the flow */}
							{HERO_TANK_LINES.map((route, i) => (
								<PipeCasing key={i} d={pipePath(route, PIPE_Z).d} />
							))}
							{HERO_PIPES.map((pipe) => (
								<PipeCasing key={pipe.id} d={pipePath(pipe.route, PIPE_Z).d} />
							))}
							{HERO_TANK_LINES.map((route, i) => (
								<path
									key={i}
									d={pipePath(route, PIPE_Z).d}
									fill="none"
									stroke="var(--iso-pipe-core)"
									strokeWidth={2}
									strokeLinecap="round"
								/>
							))}
							{HERO_PIPES.map((pipe) => {
								const activity = groupActivity[pipe.group]
								return (
									<PipeCore
										key={pipe.id}
										pipe={pipe}
										isActive={activity.active}
										flowRateM3h={activity.flowRateM3h || 500}
									/>
								)
							})}

							{/* Figures, back to front */}
							{drawables.map((drawable) => (
								<g key={drawable.key}>{drawable.node}</g>
							))}
						</svg>

						{/* Custody regimes, either side of the boundary */}
						<span
							className="text-foreground/70 absolute -translate-x-full -translate-y-full pr-3 text-[12px] font-medium whitespace-nowrap"
							style={at(HERO_BOUNDARY.to.x, HERO_BOUNDARY.to.y, 6)}
						>
							Recepción · 15 °C
						</span>
						<span
							className="text-foreground/70 absolute -translate-y-full pl-3 text-[12px] font-medium whitespace-nowrap"
							style={at(HERO_BOUNDARY.to.x, HERO_BOUNDARY.to.y, 6)}
						>
							Entrega · 60 °F
						</span>

						{custody && (
							<CustodyChip
								key={propagation?.highlightCustody ? propagation.sequence : 0}
								data={custody}
								highlightSequence={propagation?.highlightCustody ? propagation.sequence : undefined}
							/>
						)}

						{/* Labels */}
						{HERO_NODES.map((node) => {
							if (node.kind === HeroNodeKind.INLET) {
								const shipper = world.shippers[node.shipperIndex ?? -1]
								if (!shipper) return null
								return (
									<span
										key={node.tag}
										data-inlet-tag={node.tag}
										className={cn(
											"text-foreground/80 absolute flex text-[12px] whitespace-nowrap",
											PLACEMENT_CLASS[node.labelPlacement]
										)}
										style={at(...node.labelAt)}
									>
										{shipper.name}
									</span>
								)
							}
							if (node.kind === HeroNodeKind.VALVE) {
								const equipmentId = valveEquipment?.id ?? null
								const className = cn(
									"absolute flex flex-col rounded-md px-1.5 py-1 leading-tight whitespace-nowrap",
									PLACEMENT_CLASS[node.labelPlacement]
								)
								const content = (
									<>
										<span
											className={cn(
												"font-mono text-[11px] font-medium",
												selectedEntityId === equipmentId && equipmentId !== null
													? "text-primary"
													: "text-foreground/80"
											)}
										>
											{CUSTODY_MANIFOLD_TAG}
										</span>
										<span className="text-muted-foreground text-[11px]">Válvula de custodia</span>
									</>
								)
								return equipmentId === null ? (
									<span key={node.tag} className={className} style={at(...node.labelAt)}>
										{content}
									</span>
								) : (
									<button
										key={node.tag}
										type="button"
										onClick={() => selectEquipment(equipmentId)}
										onPointerEnter={() => setHoveredId(equipmentId)}
										onPointerLeave={() => setHoveredId(null)}
										onFocus={() => setHoveredId(equipmentId)}
										onBlur={() => setHoveredId(null)}
										aria-label={`Válvula de custodia ${CUSTODY_MANIFOLD_TAG}`}
										aria-pressed={selectedEntityId === equipmentId}
										className={cn(
											className,
											"focus-visible:ring-ring outline-none focus-visible:ring-2"
										)}
										style={at(...node.labelAt)}
									>
										{content}
									</button>
								)
							}
							const station = stationByTag.get(node.tag)
							if (!station) return null
							return (
								<NodeLabel
									key={node.tag}
									node={node}
									station={station}
									status={statusByTag.get(node.tag) ?? NodeStatus.OK}
									isSelected={selectedEntityId === station.id}
									onSelect={selectStation}
									onHover={setHoveredId}
								/>
							)
						})}

						{HERO_TANKS.map((spec) => {
							const tank = tankByTag.get(spec.tag)
							if (!tank) return null
							const touched = propagation?.tankIds.includes(tank.id)
							return (
								<TankLabel
									key={`${spec.tag}-${touched ? propagation?.sequence : 0}`}
									tank={tank}
									spec={spec}
									isSelected={selectedEntityId === tank.id}
									onSelect={selectTank}
									onHover={setHoveredId}
									highlightSequence={touched ? propagation?.sequence : undefined}
								/>
							)
						})}
					</div>
				</div>
			</div>
		</InstrumentBezel>
	)
}
