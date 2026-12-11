"use client"

/**
 * CrudeSchematicDiagram — the technical view of the control room hero.
 *
 * Flat process-flow drawing of the same line the isometric view
 * (CrudeMovementDiagram) shows, fed by the same stores:
 *   1. Tank levels and pipe activity from simulationStore.
 *   2. Explicit custody jump — Recepción 15 °C left / Entrega 60 °F right.
 *   3. Custody-difference chip at the boundary (lib/volumetrics/custody).
 *   4. Clickable nodes → selectEntity (+ ?focus= via useFocusSync on the page).
 *   5. Per-node status via resolveNodeStatus (ok / permit / lockout / alert).
 *   6. Facilities inside Terminal Costa drawn inside a frame, not on the KP axis.
 *
 * Layout is pure data in lib/diagrams/heroLayout.ts.
 */

import { shortStationName } from "@/ops/components/shared/stationName"
import { useMemo, memo, useCallback } from "react"
import type { ReactNode } from "react"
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
import { FLOW_PACE, flowRateToAnimDur } from "@/ops/lib/diagrams/layout"
import {
	HERO_VIEW,
	HERO_NODES,
	HERO_EDGES,
	HERO_TANK_SLOTS,
	HERO_BOUNDARY,
	HERO_TERMINAL_FRAME,
	HeroNodeRole,
	HeroGlyph,
	heroEdgePath,
	heroEdgeLength,
	heroEdgeJoints,
	computeEdgeGroupActivity,
} from "@/ops/lib/diagrams/heroLayout"
import type {
	HeroNodeSpec,
	HeroEdgeSpec,
	HeroTankSlot,
	HeroFlowTags,
} from "@/ops/lib/diagrams/heroLayout"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { ScrollHint } from "@/ops/components/shared/ScrollHint"
import { TANK_HIGH_LEVEL_ALARM } from "@/ops/lib/simulation/types"
import { HeroTankCylinder } from "./HeroTankCylinder"
import { HeroNodeGlyph, HERO_GLYPH_METRICS } from "./HeroNodeGlyph"
import { ValueSourceBadge, ValueSourceKind } from "@/ops/components/capture/ValueSourceBadge"

// ============================================================================
// CONSTANTS
// ============================================================================

const VIEW_W = HERO_VIEW.width
const VIEW_H = HERO_VIEW.height
/** Rendered width cap — avoids letterboxing on ultra-wide panels. */
const VIEW_MAX_W = 1480
/**
 * Minimum rendered width. Below it the diagram scrolls sideways so the 13 px
 * SVG labels stay at 11 px or more on a phone.
 */
const VIEW_MIN_W = 1100

const MONO_STYLE = { fontFamily: "var(--font-geist-mono), monospace" } as const

/**
 * Status → semantic-token mapping:
 * OK / PERMIT / LOTO / ALERT → none / amber / red / teal.
 */
const STATUS_STYLE: Record<NodeStatus, { ring: string | null; label: string | null }> = {
	[NodeStatus.OK]: { ring: null, label: null },
	[NodeStatus.PERMIT]: { ring: "var(--ops-warning)", label: "PERMISO" },
	[NodeStatus.LOTO]: { ring: "var(--ops-critical)", label: "BLOQUEADO" },
	[NodeStatus.ALERT]: { ring: "var(--ops-flow)", label: "ALERTA" },
}

const M3_FORMAT = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 })
const PCT_FORMAT = new Intl.NumberFormat("es-CL", {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2,
})

/** Convert a viewBox coordinate to a CSS percentage of the container. */
function pctX(x: number): string {
	return `${(x / VIEW_W) * 100}%`
}
function pctY(y: number): string {
	return `${(y / VIEW_H) * 100}%`
}

// ============================================================================
// HERO EDGE — animated polyline (PipeEdge pattern over waypoints)
// ============================================================================

interface HeroEdgeProps {
	edge: HeroEdgeSpec
	isActive: boolean
	flowRateM3h: number
}

/**
 * Pipe body is built from concentric strokes on one path: a grey casing, a
 * lighter bore, and a thin off-centre specular line. Stacked, they read as a
 * shaded tube at any bearing — which a stroke gradient cannot do, since SVG
 * gradients are fixed in user space and ignore the path's direction.
 */
const PIPE_CASING_W = 11
const PIPE_BORE_W = 8.5
const PIPE_SHEEN_W = 2.25
/** Flange plate — perpendicular to the pipe bearing at each joint. */
const FLANGE_LEN = 15
/** Distance between two flow dashes along a pipe. */
const DASH_PITCH = 90
/** Share of each pitch the dash fills. */
const DASH_FILL = 0.4

const HeroEdge = memo(function HeroEdge({ edge, isActive, flowRateM3h }: HeroEdgeProps) {
	const pathD = heroEdgePath(edge)
	const pathLen = heroEdgeLength(edge)
	const joints = heroEdgeJoints(edge)
	// Same pace as the isometric view: duration grows with the pipe length.
	const animDur = Number((flowRateToAnimDur(flowRateM3h) * (pathLen / FLOW_PACE)).toFixed(1))
	// pathLength normalises the dash pattern to 100 so it tiles without a seam.
	const period = 100 / Math.max(1, Math.round(pathLen / DASH_PITCH))
	const dashLen = period * DASH_FILL
	const gapLen = period - dashLen

	return (
		<g data-edge-id={edge.id} data-hero-flow={isActive || undefined}>
			{/* Pipe casing — the outer wall */}
			<path
				d={pathD}
				fill="none"
				stroke="var(--ops-border-strong)"
				strokeWidth={PIPE_CASING_W}
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			{/* Bore — the tube interior */}
			<path
				d={pathD}
				fill="none"
				stroke="var(--ops-surface-overlay)"
				strokeWidth={PIPE_BORE_W}
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			{/* Specular sheen — the highlight that turns a line into a cylinder */}
			<path
				d={pathD}
				fill="none"
				stroke="rgb(255 255 255 / 0.7)"
				strokeWidth={PIPE_SHEEN_W}
				strokeLinecap="round"
				strokeLinejoin="round"
			/>

			{/* Active flow — crude travelling through the bore, not painted over it */}
			{isActive && (
				<path
					d={pathD}
					fill="none"
					stroke="var(--ops-flow)"
					strokeWidth={PIPE_BORE_W - 1.5}
					strokeLinecap="round"
					pathLength={100}
					strokeDasharray={`${dashLen} ${gapLen}`}
					className="hero-flow-motion"
					style={{ animation: `flow-dash ${animDur}s linear infinite` }}
				/>
			)}

			{/* Flanged joints — bolted plates at both ends and every bend */}
			{joints.map((j, i) => (
				<line
					key={i}
					x1={j.x}
					y1={j.y - FLANGE_LEN / 2}
					x2={j.x}
					y2={j.y + FLANGE_LEN / 2}
					transform={`rotate(${j.angleDeg.toFixed(2)} ${j.x} ${j.y})`}
					stroke="var(--ops-border-strong)"
					strokeWidth="2.5"
					strokeLinecap="round"
				/>
			))}
		</g>
	)
})

// ============================================================================
// HERO STATION NODE — clickable, status-ringed
// ============================================================================

/** Wrap a station name into at most two lines of `maxChars` characters. */
function wrapName(name: string, maxChars: number): string[] {
	if (name.length <= maxChars) return [name]
	const words = name.split(" ")
	const lines: string[] = []
	let current = ""
	for (const word of words) {
		if (current && `${current} ${word}`.length > maxChars) {
			lines.push(current)
			current = word
		} else {
			current = current ? `${current} ${word}` : word
		}
	}
	if (current) lines.push(current)
	return lines
}

/** Display lines for a station label: pump stations drop their generic prefix. */
function stationLabelLines(station: Station, role: HeroNodeRole): string[] {
	if (role === HeroNodeRole.PUMP) {
		return [shortStationName(station.name)]
	}
	return wrapName(shortStationName(station.name), 18)
}

const LABEL_LINE_H = 17

interface HeroStationNodeProps {
	spec: HeroNodeSpec
	station: Station
	status: NodeStatus
	isSelected: boolean
	onClick: (stationId: string) => void
}

const HeroStationNode = memo(function HeroStationNode({
	spec,
	station,
	status,
	isSelected,
	onClick,
}: HeroStationNodeProps) {
	const { x, y, role, glyph } = spec
	const { ringR, halfH } = HERO_GLYPH_METRICS[glyph]
	const { ring, label: statusLabel } = STATUS_STYLE[status]
	const lines = stationLabelLines(station, role)
	const isFacility = role === HeroNodeRole.FACILITY
	const isStorage = role === HeroNodeRole.STORAGE

	// Stations on the trunk are labelled below the figure (name, then KP);
	// facilities are labelled above it so the berth/plant stay clear of the pipe.
	const firstLineY = isFacility
		? y - halfH - 12 - (lines.length - 1) * LABEL_LINE_H
		: y + halfH + 26
	const lastLineY = firstLineY + (lines.length - 1) * LABEL_LINE_H
	const kpY = lastLineY + LABEL_LINE_H
	const statusY = isFacility ? y + halfH + 18 : kpY + LABEL_LINE_H + 2

	function handleKeyDown(e: React.KeyboardEvent<SVGGElement>) {
		if (e.key === "Enter" || e.key === " ") {
			e.preventDefault()
			onClick(station.id)
		}
	}

	return (
		<g
			role="button"
			tabIndex={0}
			onClick={() => onClick(station.id)}
			onKeyDown={handleKeyDown}
			style={{ cursor: "pointer" }}
			aria-label={`${station.name} — estado ${STATUS_LABEL_ES[status]}`}
			data-status={status}
		>
			{/* Status ring — non-OK nodes only */}
			{ring && (
				<circle
					cx={x}
					cy={y}
					r={ringR}
					fill="none"
					stroke={ring}
					strokeWidth="2.5"
					data-status-ring
					data-hero-status-ring
					className="hero-status-ring animate-[pulse-border_1.5s_ease-in-out_infinite]"
				/>
			)}

			{/* The figure itself — one per node kind (HeroGlyph) */}
			<g transform={`translate(${x} ${y})`}>
				<HeroNodeGlyph glyph={glyph} isSelected={isSelected} />
			</g>

			{/* Station name — one tspan per line */}
			<text
				x={x}
				y={firstLineY}
				textAnchor="middle"
				fontSize={isStorage ? 15 : 14}
				fontWeight={isStorage ? 600 : 500}
				fill={isStorage ? "var(--ops-ink-primary)" : "var(--ops-ink-secondary)"}
				style={MONO_STYLE}
			>
				{lines.map((line, i) => (
					<tspan key={line} x={x} dy={i === 0 ? 0 : LABEL_LINE_H}>
						{line}
					</tspan>
				))}
			</text>

			{/* Kilometre point — only stations on the KP axis have one */}
			{!isFacility && (
				<text
					x={x}
					y={kpY}
					textAnchor="middle"
					fontSize={13}
					fill="var(--ops-ink-tertiary)"
					style={MONO_STYLE}
				>
					PK {formatPk(station.km)}
				</text>
			)}

			{/* Status chip text — non-OK only */}
			{statusLabel && ring && (
				<text
					x={x}
					y={statusY}
					textAnchor="middle"
					fontSize={13}
					fontWeight={600}
					fill={ring}
					letterSpacing="0.1em"
					style={MONO_STYLE}
				>
					{statusLabel}
				</text>
			)}
		</g>
	)
})

// ============================================================================
// HERO INLET NODE — a shipper entering the line (not a station, not clickable)
// ============================================================================

interface HeroInletNodeProps {
	spec: HeroNodeSpec
	name: string
}

const HeroInletNode = memo(function HeroInletNode({ spec, name }: HeroInletNodeProps) {
	const { x, y, glyph } = spec
	const { halfH } = HERO_GLYPH_METRICS[glyph]
	return (
		<g data-inlet-tag={spec.tag}>
			<g transform={`translate(${x} ${y})`}>
				<HeroNodeGlyph glyph={glyph} isSelected={false} />
			</g>
			<text
				x={24}
				y={y - halfH - 10}
				textAnchor="start"
				fontSize={13}
				fill="var(--ops-ink-secondary)"
				style={MONO_STYLE}
			>
				{name}
			</text>
		</g>
	)
})

const STATUS_LABEL_ES: Record<NodeStatus, string> = {
	[NodeStatus.OK]: "normal",
	[NodeStatus.PERMIT]: "con permiso de trabajo",
	[NodeStatus.LOTO]: "bloqueado (LOTO)",
	[NodeStatus.ALERT]: "en alerta",
}

// ============================================================================
// HERO MANIFOLD — custody valve glyph on the boundary
// ============================================================================

interface HeroManifoldProps {
	x: number
	y: number
	equipmentId: string | null
	isSelected: boolean
	onClick: (equipmentId: string) => void
}

const HeroManifold = memo(function HeroManifold({
	x,
	y,
	equipmentId,
	isSelected,
	onClick,
}: HeroManifoldProps) {
	const interactive = equipmentId !== null

	return (
		<g
			{...(interactive
				? {
						"role": "button",
						"tabIndex": 0,
						"onClick": () => onClick(equipmentId),
						"onKeyDown": (e: React.KeyboardEvent<SVGGElement>) => {
							if (e.key === "Enter" || e.key === " ") {
								e.preventDefault()
								onClick(equipmentId)
							}
						},
						"style": { cursor: "pointer" },
						"aria-label": `Válvula de custodia ${CUSTODY_MANIFOLD_TAG}`,
					}
				: {})}
		>
			<g transform={`translate(${x} ${y})`}>
				<HeroNodeGlyph glyph={HeroGlyph.MANIFOLD} isSelected={isSelected} />
			</g>
			<text
				x={x}
				y={y - 36}
				textAnchor="middle"
				fontSize={13}
				fill="var(--ops-ink-tertiary)"
				style={MONO_STYLE}
			>
				{CUSTODY_MANIFOLD_TAG}
			</text>
		</g>
	)
})

// ============================================================================
// HERO TANK CARD — HTML overlay slot, per-tank live level (SR-014 pattern)
// ============================================================================

interface HeroTankCardProps {
	tank: Tank
	slot: HeroTankSlot
	isSelected: boolean
	onClick: (tankId: string) => void
	highlightSequence?: number
}

const HeroTankCard = memo(function HeroTankCard({
	tank,
	slot,
	isSelected,
	onClick,
	highlightSequence,
}: HeroTankCardProps) {
	// Fine-grained per-tank subscription — the tank breathes with the sim loop.
	const level = useSimulationStore(selectTankLevel(tank.id))

	const ratio = tank.capacityM3 > 0 ? Math.max(0, Math.min(1, level / tank.capacityM3)) : 0
	const isAlarm = ratio >= TANK_HIGH_LEVEL_ALARM

	return (
		<div
			role="button"
			tabIndex={0}
			onClick={() => onClick(tank.id)}
			onKeyDown={(e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault()
					onClick(tank.id)
				}
			}}
			data-tank-id={tank.id}
			className="hero-tank-motion absolute flex flex-col items-center gap-1"
			style={{
				left: pctX(slot.x),
				top: pctY(slot.y),
				width: pctX(slot.w),
				cursor: "pointer",
			}}
			aria-label={`Tanque ${tank.tag} — ${(ratio * 100).toFixed(0)} por ciento${
				isAlarm ? " — alarma de nivel alto" : ""
			}`}
		>
			{highlightSequence !== undefined && (
				<span
					key={highlightSequence}
					aria-hidden="true"
					className="capture-propagation-highlight pointer-events-none absolute -inset-2"
				/>
			)}
			{/* Tag above the roof, as on the source diagram */}
			<span
				className="text-[13px] font-semibold tracking-wide uppercase"
				style={{
					...MONO_STYLE,
					color: isSelected ? "var(--ops-warning)" : "var(--ops-ink-primary)",
				}}
			>
				{tank.tag}
			</span>

			<span className="flex items-center gap-2">
				<HeroTankCylinder
					ratio={ratio}
					isAlarm={isAlarm}
					className={isSelected ? "opacity-100" : undefined}
				/>

				{/* Readout floats beside the shell — no card frame competing with the glyph */}
				<span className="flex flex-col gap-0.5">
					<span className="flex items-center gap-1">
						<span
							className="text-[16px] leading-none font-medium tabular-nums"
							style={{
								...MONO_STYLE,
								color: isAlarm ? "var(--ops-warning)" : "var(--ops-ink-primary)",
							}}
						>
							{(ratio * 100).toFixed(0)}%
						</span>
						<ValueSourceBadge kind={ValueSourceKind.CALCULATED} compact />
					</span>
					<span
						className="text-foreground/75 text-[12px] font-medium tabular-nums"
						style={MONO_STYLE}
					>
						{M3_FORMAT.format(level)} m³
					</span>
					<span
						className="text-muted-foreground flex items-center gap-1 text-[11px] whitespace-nowrap tabular-nums"
						style={MONO_STYLE}
					>
						{tank.temperatureF.toFixed(0)}°F · {tank.apiGravity.toFixed(0)}°API
						{/* The slot only holds this badge once the panel is 1420 px wide. */}
						<span className="hidden @[1420px]:inline-flex">
							<ValueSourceBadge kind={ValueSourceKind.ENTERED} compact />
						</span>
					</span>
				</span>
			</span>

			{/* Selection is carried by an underline rule — a box would re-add the frame */}
			{isSelected && (
				<span className="h-px w-2/3" style={{ backgroundColor: "var(--ops-warning)" }} />
			)}
		</div>
	)
})

// ============================================================================
// CUSTODY CHIP — Recepción ↔ Entrega difference at the boundary
// ============================================================================

interface CustodyChipData {
	month: string
	diffM3: number
	diffPct: number
}

interface CustodyChipProps {
	data: CustodyChipData
	highlightSequence?: number
}

function CustodyChip({ data, highlightSequence }: CustodyChipProps) {
	const toneByBand = {
		ok: { color: "var(--ops-ok)", bg: "var(--ops-ok-bg)", label: "Normal · ≤ ±0,5 %" },
		warning: {
			color: "var(--ops-warning)",
			bg: "var(--ops-warning-bg)",
			label: "Advertencia · ≤ ±1 %",
		},
		critical: {
			color: "var(--ops-critical)",
			bg: "var(--ops-critical-bg)",
			label: "Crítico · > ±1 %",
		},
	} as const
	const tone = toneByBand[custodyToleranceBand(data.diffPct)]

	// The chip lands on the custody-difference panel (CustodyDiffPanel)
	// mounted in the control room analytics deck.
	const href = `${MODULE_PATH.controlRoom}#${CUSTODY_DIFF_ANCHOR}`

	return (
		<Link
			href={href}
			className={cn(
				"bg-card hover:border-primary absolute flex flex-col items-center gap-0.5 rounded-lg border px-4 py-2 text-center transition-colors",
				highlightSequence !== undefined && "capture-propagation-highlight"
			)}
			style={{
				left: pctX(HERO_BOUNDARY.chip.x),
				top: pctY(HERO_BOUNDARY.chip.y),
				transform: "translate(-50%, -50%)",
				borderColor: tone.color,
				// Tint over the opaque card, so the boundary line stops at the chip.
				backgroundImage: `linear-gradient(${tone.bg}, ${tone.bg})`,
			}}
		>
			<span
				className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase"
				style={MONO_STYLE}
			>
				Diferencia de custodia
			</span>
			<span className="text-muted-foreground text-[11px]" style={MONO_STYLE}>
				Recepción ↔ Entrega
			</span>
			<span
				className="text-[11px] font-medium tracking-wide uppercase"
				style={{ ...MONO_STYLE, color: tone.color }}
			>
				{tone.label}
			</span>
			<span
				className="text-[17px] leading-none font-semibold tabular-nums"
				style={{ ...MONO_STYLE, color: tone.color }}
			>
				{M3_FORMAT.format(data.diffM3)} m³ · {PCT_FORMAT.format(data.diffPct)}%
			</span>
			<span className="text-muted-foreground text-[11px] tabular-nums" style={MONO_STYLE}>
				{data.month} · GSV 60 °F
			</span>
			<span className="border-primary/30 bg-primary/10 text-primary mt-0.5 rounded border px-1.5 py-0.5 text-[11px] font-medium">
				Resultado simulado
			</span>
		</Link>
	)
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

interface CrudeSchematicDiagramProps {
	world: PipelineWorld
	/** Controls shown in the panel header (the view switch). */
	headerActions?: ReactNode
}

/**
 * CrudeSchematicDiagram renders the fixed canonical topology (heroLayout) fed
 * by live store data. Self-contained: subscribes to simulationStore (levels,
 * flows, reference day) and selectionStore (selection) directly.
 */
export function CrudeSchematicDiagram({ world, headerActions }: CrudeSchematicDiagramProps) {
	const activeFlows = useActiveFlows()
	const selectEntity = useSelectionStore((s) => s.selectEntity)
	const selectedEntityId = useSelectionStore((s) => s.selectedEntityId)
	const propagation = useCaptureStore((state) => state.lastPropagation)

	// Simulated day (YYYY-MM-DD) — string selector re-renders only on day change.
	const simDay = useSimulationStore((s) => new Date(s.simulatedTime).toISOString().slice(0, 10))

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

	const manifoldEquipment = useMemo(
		() => world.equipment.find((e) => e.tag === CUSTODY_MANIFOLD_TAG) ?? null,
		[world.equipment]
	)

	// ── Per-node status (MV-5) ───────────────────────────────────────────────
	const statusByTag = useMemo(() => {
		const map = new Map<string, NodeStatus>()
		for (const node of HERO_NODES) {
			const station = stationByTag.get(node.tag)
			if (station) map.set(node.tag, resolveNodeStatus(world, station.id, simDay))
		}
		return map
	}, [world, stationByTag, simDay])

	// ── Live edge activity ───────────────────────────────────────────────────
	const groupActivity = useMemo(() => {
		const flowTags: HeroFlowTags[] = activeFlows.map((f) => ({
			fromTag: tagByStationId.get(f.fromNodeId) ?? null,
			toTag: tagByStationId.get(f.toNodeId) ?? null,
			flowRateM3h: f.flowRateM3h,
		}))
		return computeEdgeGroupActivity(flowTags)
	}, [activeFlows, tagByStationId])

	// ── Custody-difference chip (MV-1 data) ──────────────────────────────────
	const custody = useMemo<CustodyChipData | null>(() => {
		const records = world.custodyDifferences
		if (records.length === 0) return null

		const simMonth = simDay.slice(0, 7)
		let pool = records.filter((r) => r.period.slice(0, 7) === simMonth)
		let month = simMonth
		if (pool.length === 0) {
			// Fallback: latest month available in the seed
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
	}, [world.custodyDifferences, simDay])

	// ── Handlers ─────────────────────────────────────────────────────────────
	const handleStationClick = useCallback(
		(stationId: string) => selectEntity(stationId, EntityType.STATION),
		[selectEntity]
	)
	const handleTankClick = useCallback(
		(tankId: string) => selectEntity(tankId, EntityType.TANK),
		[selectEntity]
	)
	const handleManifoldClick = useCallback(
		(equipmentId: string) => selectEntity(equipmentId, EntityType.EQUIPMENT),
		[selectEntity]
	)

	// ── Farm connectors (tank group → farm node) ─────────────────────────────
	const farmConnectors = useMemo(() => {
		const connectors: Array<{ tag: string; x: number; fromY: number; toY: number }> = []
		for (const node of HERO_NODES) {
			if (node.role !== HeroNodeRole.STORAGE) continue
			const slots = HERO_TANK_SLOTS.filter((s) => s.stationTag === node.tag)
			if (slots.length === 0) continue
			const bottom = Math.max(...slots.map((s) => s.y + s.h))
			connectors.push({ tag: node.tag, x: node.x, fromY: bottom + 2, toY: node.y - 18 })
		}
		return connectors
	}, [])

	return (
		<InstrumentBezel
			label="Movimiento de crudo"
			sublabel={`${activeFlows.length} flujos activos`}
			actions={headerActions}
		>
			<div role="region" aria-label="Diagrama técnico de movimiento de crudo">
				{/* Diagram body: fixed viewBox + aspect-ratio + max-width */}
				<ScrollHint />
				<div className="overflow-x-auto">
					<div
						className="@container relative mx-auto w-full"
						style={{
							aspectRatio: `${VIEW_W} / ${VIEW_H}`,
							maxWidth: `${VIEW_MAX_W}px`,
							minWidth: `${VIEW_MIN_W}px`,
						}}
					>
						<svg
							viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
							preserveAspectRatio="xMidYMid meet"
							className="absolute inset-0 block h-full w-full"
						>
							{/* Terminal Costa frame — the tank yard, plant and berth live inside it */}
							<rect
								x={HERO_TERMINAL_FRAME.x}
								y={HERO_TERMINAL_FRAME.y}
								width={HERO_TERMINAL_FRAME.w}
								height={HERO_TERMINAL_FRAME.h}
								rx={14}
								fill="var(--ops-surface-overlay)"
								fillOpacity={0.45}
								stroke="var(--ops-border-strong)"
								strokeWidth="1.25"
								strokeDasharray="5 5"
							/>
							<text
								x={HERO_TERMINAL_FRAME.x + HERO_TERMINAL_FRAME.w - 14}
								y={HERO_TERMINAL_FRAME.y + 20}
								textAnchor="end"
								fontSize={13}
								fill="var(--ops-ink-tertiary)"
								style={MONO_STYLE}
							>
								Instalaciones de Terminal Costa
							</text>

							{/* Custody boundary — Recepción 15 °C left / Entrega 60 °F right */}
							<line
								x1={HERO_BOUNDARY.x}
								y1={HERO_BOUNDARY.topY}
								x2={HERO_BOUNDARY.x}
								y2={HERO_BOUNDARY.bottomY}
								stroke="var(--ops-border-strong)"
								strokeWidth="1.5"
								strokeDasharray="8 6"
							/>
							<text
								x={HERO_BOUNDARY.x - 12}
								y={54}
								textAnchor="end"
								fontSize={15}
								fontWeight={600}
								fill="var(--ops-ink-secondary)"
								style={MONO_STYLE}
							>
								Recepción · 15 °C
							</text>
							<text
								x={HERO_BOUNDARY.x + 12}
								y={54}
								textAnchor="start"
								fontSize={15}
								fontWeight={600}
								fill="var(--ops-ink-secondary)"
								style={MONO_STYLE}
							>
								Entrega · 60 °F
							</text>

							{/* Farm connectors — tank group down to its station node */}
							{farmConnectors.map((c) => (
								<line
									key={c.tag}
									x1={c.x}
									y1={c.fromY}
									x2={c.x}
									y2={c.toY}
									stroke="var(--ops-border-mid)"
									strokeWidth="1.5"
									strokeDasharray="3 4"
								/>
							))}

							{/* Edges — live activity per group */}
							{HERO_EDGES.map((edge) => {
								const activity = groupActivity[edge.group]
								return (
									<HeroEdge
										key={edge.id}
										edge={edge}
										isActive={activity.active}
										flowRateM3h={activity.flowRateM3h || 500}
									/>
								)
							})}

							{/* Nodes */}
							{HERO_NODES.map((node) => {
								if (node.role === HeroNodeRole.MANIFOLD) {
									return (
										<HeroManifold
											key={node.tag}
											x={node.x}
											y={node.y}
											equipmentId={manifoldEquipment?.id ?? null}
											isSelected={selectedEntityId === manifoldEquipment?.id}
											onClick={handleManifoldClick}
										/>
									)
								}
								if (node.role === HeroNodeRole.SOURCE) {
									const shipper = world.shippers[node.shipperIndex ?? -1]
									if (!shipper) return null
									return <HeroInletNode key={node.tag} spec={node} name={shipper.name} />
								}
								const station = stationByTag.get(node.tag)
								if (!station) return null
								return (
									<HeroStationNode
										key={node.tag}
										spec={node}
										station={station}
										status={statusByTag.get(node.tag) ?? NodeStatus.OK}
										isSelected={selectedEntityId === station.id}
										onClick={handleStationClick}
									/>
								)
							})}
						</svg>

						{/* HTML overlay — live tank cards on their layout slots */}
						{HERO_TANK_SLOTS.map((slot) => {
							const tank = tankByTag.get(slot.tag)
							if (!tank) return null
							return (
								<HeroTankCard
									key={`${slot.tag}-${propagation?.tankIds.includes(tank.id) ? propagation.sequence : 0}`}
									tank={tank}
									slot={slot}
									isSelected={selectedEntityId === tank.id}
									onClick={handleTankClick}
									highlightSequence={
										propagation?.tankIds.includes(tank.id) ? propagation.sequence : undefined
									}
								/>
							)
						})}

						{/* HTML overlay — custody-difference chip on the boundary */}
						{custody && (
							<CustodyChip
								key={propagation?.highlightCustody ? propagation.sequence : 0}
								data={custody}
								highlightSequence={propagation?.highlightCustody ? propagation.sequence : undefined}
							/>
						)}
					</div>
				</div>
			</div>
		</InstrumentBezel>
	)
}
