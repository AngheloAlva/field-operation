"use client"

/**
 * FlowDiagram — SVG control room flow diagram.
 * SR-005: data-derived layout (station.km → x), edges from movement patterns,
 *          pipe CSS stroke-dashoffset animation, SVG animateMotion dots, active-flows-only animation.
 * SR-014: per-tank selectTankLevel selectors — NO coarse tankLevels subscription.
 *
 * Structure:
 *   Part 1 — Pipe SVG (stations + directional two-lane pipes, no tank foreignObjects).
 *   Part 2 — Station-grouped tank card section (HTML, below the SVG).
 */

import { shortStationName } from "@/ops/components/shared/stationName"
import { useMemo, memo, useCallback } from "react"
import type { PipelineWorld, Tank, Station } from "@/ops/lib/domain"
import { useSimulationStore, selectTankLevel, useActiveFlows } from "@/ops/store/simulationStore"
import { useSelectionStore, EntityType } from "@/ops/store/selectionStore"
import {
	buildEdges,
	buildStationLabelLanes,
	buildStationLayout,
	DIAGRAM_FONT_MONO,
	DIAGRAM_FONT_PX,
	DIAGRAM_LABEL_INLINE_GAP,
	DIAGRAM_MIN_WIDTH,
	flowRateToAnimDur,
} from "@/ops/lib/diagrams/layout"
import { useElementWidth } from "@/ops/hooks/useElementWidth"
import type { NodePosition } from "@/ops/lib/diagrams/layout"
import { formatPk } from "@/ops/lib/format"
import { TankGauge } from "./TankGauge"
import { cn } from "@/ops/lib/cn"
import type { StationLabelLane } from "@/ops/lib/diagrams/layout"
import { ScrollHint } from "@/ops/components/shared/ScrollHint"

// ============================================================================
// CONSTANTS
// ============================================================================

/** Width used until the panel is measured (server render, jsdom). */
const FALLBACK_WIDTH = 760
const PADDING = 40
const LABEL_Y_TOP = 18
const LABEL_LANE_HEIGHT = 16
const LABEL_TO_TRACK_GAP = 16
const SVG_BOTTOM_SPACE = 40

// Directional lane offsets from baseline — downstream above, upstream below.
const DOWNSTREAM_OFFSET = -7
const UPSTREAM_OFFSET = 7

// ============================================================================
// TYPES
// ============================================================================

interface FlowDiagramProps {
	world: PipelineWorld
}

// ============================================================================
// STATION NODE
// ============================================================================

interface StationNodeProps {
	station: Station
	placement: StationLabelLane
	stationY: number
	isSelected: boolean
	onClick: (stationId: string) => void
}

const StationNode = memo(function StationNode({
	station,
	placement,
	stationY,
	isSelected,
	onClick,
}: StationNodeProps) {
	const stationDetail = `${station.name} · pk ${formatPk(station.km)}`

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
			className="outline-none focus-visible:[&_circle]:stroke-2"
			aria-label={stationDetail}
		>
			<title>{stationDetail}</title>
			<line
				x1={placement.x}
				y1={stationY - 8}
				x2={placement.x}
				y2={LABEL_Y_TOP + placement.lane * LABEL_LANE_HEIGHT + 4}
				stroke="var(--ops-border-mid)"
				strokeWidth="0.75"
			/>
			<circle
				cx={placement.x}
				cy={stationY}
				r={8}
				fill={isSelected ? "var(--ops-warning)" : "var(--ops-surface-raised)"}
				stroke={isSelected ? "var(--ops-warning)" : "var(--ops-border-strong)"}
				strokeWidth="1.5"
			/>
			<text
				x={placement.x}
				y={LABEL_Y_TOP + placement.lane * LABEL_LANE_HEIGHT}
				textAnchor={placement.textAnchor}
				fontSize={DIAGRAM_FONT_PX.name}
				fontWeight={500}
				fill="var(--ops-ink-secondary)"
				fontFamily={DIAGRAM_FONT_MONO}
			>
				{shortStationName(station.name)}
				<tspan
					dx={DIAGRAM_LABEL_INLINE_GAP}
					fontSize={DIAGRAM_FONT_PX.caption}
					fontWeight={400}
					fill="var(--ops-ink-tertiary)"
				>
					· PK {formatPk(station.km)}
				</tspan>
			</text>
		</g>
	)
})

// ============================================================================
// PIPE EDGE — directional, two-lane (downstream / upstream)
// ============================================================================

interface PipeEdgeProps {
	x1: number
	x2: number
	trackY: number
	/** true = downstream (x2 > x1, higher km); false = upstream (x2 < x1). */
	isDownstream: boolean
	isActive: boolean
	edgeId: string
	flowRateM3h?: number
}

const PipeEdge = memo(function PipeEdge({
	x1,
	x2,
	trackY,
	isDownstream,
	isActive,
	edgeId,
	flowRateM3h = 500,
}: PipeEdgeProps) {
	const laneOffset = isDownstream ? DOWNSTREAM_OFFSET : UPSTREAM_OFFSET
	const y = trackY + laneOffset
	// Straight horizontal path for the parallel lanes
	const pathD = `M ${x1} ${y} L ${x2} ${y}`
	const pathLen = Math.abs(x2 - x1)
	const animDur = flowRateToAnimDur(flowRateM3h)

	// Arrowhead direction: downstream → right, upstream → left
	const arrowX = isDownstream ? x2 - 1 : x2 + 1
	const arrowSize = 5
	// Triangle pointing right (downstream) or left (upstream)
	const arrowPoints = isDownstream
		? `${arrowX},${y - arrowSize / 2} ${arrowX + arrowSize},${y} ${arrowX},${y + arrowSize / 2}`
		: `${arrowX},${y - arrowSize / 2} ${arrowX - arrowSize},${y} ${arrowX},${y + arrowSize / 2}`

	// Active edge flow color: downstream = teal, upstream = neutral ink
	const flowColor = isDownstream ? "var(--ops-flow)" : "var(--ops-ink-tertiary)"

	const dashLen = pathLen * 0.15
	const gapLen = pathLen * 0.85

	return (
		<g>
			{/* Lane pipe track (thinner than main baseline) */}
			<path d={pathD} fill="none" stroke="var(--ops-border-mid)" strokeWidth="1.5" />

			{/* Active flow overlay */}
			{isActive && (
				<>
					<path
						id={`pipe-path-${edgeId}`}
						d={pathD}
						fill="none"
						stroke={flowColor}
						strokeWidth="2"
						strokeDasharray={`${dashLen} ${gapLen}`}
						className="hero-flow-motion"
						style={{
							animation: `flow-dash ${animDur}s linear infinite`,
						}}
					/>
					{/* Directional arrowhead at destination end */}
					<polygon points={arrowPoints} fill={flowColor} opacity="0.85" />
					{/* Animated dot along the path */}
					<circle r="3" fill={flowColor} opacity="0.8">
						<animateMotion
							className="hero-flow-smil"
							dur={`${animDur}s`}
							repeatCount="indefinite"
							path={pathD}
						/>
					</circle>
				</>
			)}
		</g>
	)
})

// ============================================================================
// TANK CARD — HTML card component, subscribes to its own level
// SR-014: one selector per tank, no coarse subscription.
// ============================================================================

interface TankCardProps {
	tank: Tank
	isActive: boolean
	isSelected: boolean
	onClick: (tankId: string) => void
}

const TankCard = memo(function TankCard({ tank, isActive, isSelected, onClick }: TankCardProps) {
	// Per-tank fine-grained selector — SR-014 key constraint
	const level = useSimulationStore(selectTankLevel(tank.id))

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
			style={{
				outline: isSelected ? "1px solid var(--ops-warning)" : "none",
				opacity: isActive ? 1 : 0.55,
				transition: "opacity 0.3s",
				cursor: "pointer",
			}}
			aria-label={`Tanque ${tank.tag}`}
		>
			<TankGauge
				tankId={tank.id}
				level={level}
				capacity={tank.capacityM3}
				label={tank.tag}
				temperatureF={tank.temperatureF}
				apiGravity={tank.apiGravity}
			/>
		</div>
	)
})

// ============================================================================
// MAIN COMPONENT
// ============================================================================

/**
 * FlowDiagram renders the control room's live pipeline topology in two parts:
 *
 * Part 1 — Pipe SVG (stations + directional two-lane pipe edges).
 *   - Downstream flows routed above baseline (teal).
 *   - Upstream flows routed below baseline (neutral).
 *   - No tank foreignObjects in SVG.
 *
 * Part 2 — Station-grouped tank cards (HTML below the SVG).
 *   - Stations sorted by km ascending; each station column contains its tanks.
 *   - Each TankCard subscribes per-tank (SR-014).
 *
 * Clicking station/tank updates selectionStore.
 */

export function FlowDiagram({ world }: FlowDiagramProps) {
	const activeFlows = useActiveFlows()
	const [panelRef, panelWidth] = useElementWidth<HTMLDivElement>(FALLBACK_WIDTH)
	const viewW = Math.max(panelWidth, DIAGRAM_MIN_WIDTH)
	const selectEntity = useSelectionStore((state) => state.selectEntity)
	const selectedEntityId = useSelectionStore((state) => state.selectedEntityId)

	// Stations on the KP axis. Facilities inside a station (Terminal Costa's tank
	// yard, plant and berth) share its km and are not drawn as separate stations.
	const axisStations = useMemo(
		() => world.stations.filter((station) => !station.parentId),
		[world.stations]
	)

	// Build station x positions from km values — SR-005 req 2
	const stationLayout = useMemo(
		() => buildStationLayout(axisStations, viewW, PADDING),
		[axisStations, viewW]
	)

	// Map stationId → x
	const stationXMap = useMemo(() => {
		const map: Record<string, number> = {}
		for (const entry of stationLayout) map[entry.stationId] = entry.x
		// Facilities sit at their parent's position.
		for (const station of world.stations) {
			if (station.parentId && map[station.parentId] !== undefined) {
				map[station.id] = map[station.parentId]
			}
		}
		return map
	}, [stationLayout, world.stations])

	const stationLabelPlacements = useMemo(
		() =>
			buildStationLabelLanes(axisStations, (station) => stationXMap[station.id] ?? 0, {
				left: PADDING,
				right: viewW - PADDING,
			}),
		[axisStations, stationXMap, viewW]
	)
	const stationLabelById = new Map(
		stationLabelPlacements.map((placement) => [placement.stationId, placement])
	)
	const stationLaneCount = Math.max(
		1,
		...stationLabelPlacements.map((placement) => placement.lane + 1)
	)
	const pipeTrackY = LABEL_Y_TOP + stationLaneCount * LABEL_LANE_HEIGHT + LABEL_TO_TRACK_GAP
	const viewHeight = pipeTrackY + SVG_BOTTOM_SPACE

	// Map stationId → km (for directional classification)
	const stationKmById = useMemo(() => {
		const map: Record<string, number> = {}
		for (const s of world.stations) map[s.id] = s.km
		return map
	}, [world.stations])

	// Tanks grouped by station
	const tanksByStation = useMemo(() => {
		const parentOf = new Map(world.stations.map((st) => [st.id, st.parentId ?? st.id]))
		const map: Record<string, Tank[]> = {}
		for (const tank of world.tanks) {
			const groupId = parentOf.get(tank.stationId) ?? tank.stationId
			if (!map[groupId]) map[groupId] = []
			map[groupId].push(tank)
		}
		return map
	}, [world.tanks, world.stations])

	// Station node positions (for buildEdges)
	const nodePositions = useMemo(() => {
		const positions: Record<string, NodePosition> = {}
		for (const station of world.stations) {
			if (stationXMap[station.id] === undefined) continue
			positions[station.id] = { x: stationXMap[station.id], y: pipeTrackY }
		}
		return positions
	}, [world.stations, stationXMap, pipeTrackY])

	// Active flow node IDs — for tank/station opacity control
	const activeNodeIds = useMemo(() => {
		const ids = new Set<string>()
		for (const f of activeFlows) {
			ids.add(f.fromNodeId)
			ids.add(f.toNodeId)
		}
		return ids
	}, [activeFlows])

	// Unique edges from movements — station-level only (pipe topology)
	const allEdges = useMemo(() => {
		const allFlowLike = world.movements.map((m) => ({
			fromNodeId: m.fromNodeId,
			toNodeId: m.toNodeId,
			flowRateM3h: 500,
		}))
		// Movements between a station and its own facility collapse to a point.
		return buildEdges(allFlowLike, nodePositions).filter((edge) => edge.x1 !== edge.x2)
	}, [world.movements, nodePositions])

	// Active edge keys for animation check
	const activeEdgeKeys = useMemo(() => {
		const keys = new Set<string>()
		for (const f of activeFlows) keys.add(`${f.fromNodeId}→${f.toNodeId}`)
		return keys
	}, [activeFlows])

	// Stations sorted by km ascending — for Part 2 column order
	const sortedStations = useMemo(
		() => [...axisStations].sort((a, b) => a.km - b.km),
		[axisStations]
	)

	const handleTankClick = useCallback(
		(tankId: string) => {
			selectEntity(tankId, EntityType.TANK)
		},
		[selectEntity]
	)

	const handleStationClick = useCallback(
		(stationId: string) => {
			selectEntity(stationId, EntityType.STATION)
		},
		[selectEntity]
	)

	return (
		<div
			className="bg-card w-full overflow-hidden rounded-lg border"
			role="region"
			aria-label="Diagrama de flujo del oleoducto"
		>
			{/* Panel header */}
			<div className="flex items-center justify-between border-b px-4 py-2">
				<span
					className="text-muted-foreground text-[13px] font-medium tracking-wide uppercase"
					style={{ fontFamily: "var(--font-geist-mono), monospace" }}
				>
					Diagrama de flujo
				</span>
				<span
					className="text-muted-foreground text-[13px]"
					style={{ fontFamily: "var(--font-geist-mono), monospace" }}
				>
					{activeFlows.length} flujos activos
				</span>
			</div>

			{/* ── PART 1: Pipe SVG — stations + directional two-lane pipes ── */}
			{/* Drawn 1:1 with the panel width (11/12 px text stays 11/12 px); scrolls sideways below the minimum. */}
			<ScrollHint />
			<div ref={panelRef} className="overflow-x-auto">
				<svg
					width={viewW}
					height={viewHeight}
					viewBox={`0 0 ${viewW} ${viewHeight}`}
					className="block"
					role="group"
					aria-labelledby="flow-diagram-svg-title"
				>
					<title id="flow-diagram-svg-title">Diagrama de flujo del oleoducto</title>
					{/* Static pipe baseline (center track) */}
					<line
						x1={PADDING}
						y1={pipeTrackY}
						x2={viewW - PADDING}
						y2={pipeTrackY}
						stroke="var(--ops-border-mid)"
						strokeWidth="2.5"
					/>

					{/* Pipe edges — directional lanes */}
					{allEdges.map((edge) => {
						const edgeKey = `${edge.fromNodeId}→${edge.toNodeId}`
						const isActive = activeEdgeKeys.has(edgeKey)
						const fromKm = stationKmById[edge.fromNodeId] ?? 0
						const toKm = stationKmById[edge.toNodeId] ?? 0
						const isDownstream = toKm >= fromKm
						return (
							<PipeEdge
								key={edgeKey}
								x1={edge.x1}
								x2={edge.x2}
								trackY={pipeTrackY}
								isDownstream={isDownstream}
								isActive={isActive}
								edgeId={edgeKey.replace(/[^a-zA-Z0-9]/g, "-")}
							/>
						)
					})}

					{/* Station nodes */}
					{axisStations.map((station) => {
						const placement = stationLabelById.get(station.id)
						if (!placement) return null
						return (
							<StationNode
								key={station.id}
								station={station}
								placement={placement}
								stationY={pipeTrackY}
								isSelected={selectedEntityId === station.id}
								onClick={handleStationClick}
							/>
						)
					})}
				</svg>
			</div>

			{/* ── PART 2: Station-grouped tank cards (HTML) ── */}
			<div className="grid grid-cols-1 gap-3 px-4 pt-3 pb-4 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-6">
				{sortedStations.map((station) => {
					const tanks = tanksByStation[station.id] ?? []
					if (tanks.length === 0) return null
					const stationIsActive = activeNodeIds.has(station.id)
					// A station with many tanks takes two columns, so its group is not
					// a tall strip next to short neighbours with empty space under them.
					const wide = tanks.length > 3
					return (
						<div
							key={station.id}
							className={cn("flex min-w-0 flex-col gap-2", wide && "sm:col-span-2")}
						>
							{/* Station group header */}
							<div
								className="text-muted-foreground border-b pb-1 text-[13px] uppercase"
								style={{ fontFamily: "var(--font-geist-mono), monospace" }}
							>
								{shortStationName(station.name)}
								<span className="text-muted-foreground"> · PK {formatPk(station.km)}</span>
							</div>
							{/* Tank cards */}
							<div className={cn("grid gap-2", wide && "sm:grid-cols-2")}>
								{tanks.map((tank) => (
									<TankCard
										key={tank.id}
										tank={tank}
										isActive={stationIsActive}
										isSelected={selectedEntityId === tank.id}
										onClick={handleTankClick}
									/>
								))}
							</div>
						</div>
					)
				})}
			</div>
		</div>
	)
}
