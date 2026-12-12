"use client"

/**
 * SelectionDock — the detail of whatever was clicked, docked to the bottom of
 * the viewport.
 *
 * Every clickable thing in the control room (hero stations, tanks, the
 * custody valve, the per-km schematic) writes to selectionStore. The answer to
 * that click has to be visible wherever the visitor is on the page, so the
 * detail sticks to the bottom edge instead of living in a card far below the
 * drawing. Nothing selected → nothing rendered.
 *
 * Non-modal on purpose: the drawing stays clickable, so picking another node
 * just swaps the detail. Close with the button or Escape.
 */

import { useEffect, type ReactNode } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon } from "@hugeicons/core-free-icons"
import type { Equipment, PipelineWorld, Station, Tank } from "@/ops/lib/domain"
import { CUSTODY_MANIFOLD_TAG } from "@/ops/lib/data/canonical"
import { resolveNodeStatus, NodeStatus } from "@/ops/lib/domain/nodeStatus"
import type { ResolvedEntity } from "@/ops/lib/domain/resolveEntity"
import { formatPk } from "@/ops/lib/format"
import { TANK_HIGH_LEVEL_ALARM } from "@/ops/lib/simulation/types"
import { useSelectionStore, EntityType } from "@/ops/store/selectionStore"
import { useSimulationStore, selectTankLevel } from "@/ops/store/simulationStore"
import { CrossNavLinks } from "@/ops/components/shared/CrossNavLinks"
import { StatusIcon, StatusKind, STATUS_SPEC } from "@/ops/components/shared/StatusIcon"
import { cn } from "@/ops/lib/cn"
import { useTourStore } from "@/components/tour/tour-store"

// ============================================================================
// FORMAT
// ============================================================================

const NODE_KIND_LABEL: Record<Station["kind"], string> = {
	SOURCE: "Estación cabecera · Recepción",
	PUMP_STATION: "Estación de bombeo",
	TERMINAL: "Terminal · Entrega",
	TANK: "Patio de tanques",
	REFINERY: "Planta de proceso",
	VESSEL: "Muelle de embarque",
}

const NODE_STATUS: Record<NodeStatus, { kind: StatusKind; label: string }> = {
	[NodeStatus.OK]: { kind: StatusKind.OK, label: "Operación normal" },
	[NodeStatus.PERMIT]: { kind: StatusKind.PERMIT, label: "Permiso de trabajo vencido" },
	[NodeStatus.LOTO]: { kind: StatusKind.LOCKED, label: "Equipo bloqueado" },
	[NodeStatus.ALERT]: { kind: StatusKind.CATHODIC, label: "Alerta de protección catódica" },
}

const M3 = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 })
const ONE_DECIMAL = new Intl.NumberFormat("es-CL", {
	minimumFractionDigits: 1,
	maximumFractionDigits: 1,
})

// ============================================================================
// BUILDING BLOCKS
// ============================================================================

/** One cell of the dock: a caption over its content. */
function Cell({
	label,
	className,
	children,
}: {
	label: string
	className?: string
	children: ReactNode
}) {
	return (
		<div className={cn("flex min-w-0 flex-col gap-1 px-4 py-3", className)}>
			<span className="text-muted-foreground text-[13px] font-medium tracking-wide uppercase">
				{label}
			</span>
			{children}
		</div>
	)
}

function StatusLine({ kind, label }: { kind: StatusKind; label: string }) {
	return (
		<span
			className={cn("inline-flex items-center gap-1.5 text-sm font-medium", STATUS_SPEC[kind].color)}
		>
			<StatusIcon status={kind} size={14} decorative />
			{label}
		</span>
	)
}

/** Level bar: teal while normal, amber from the high-level alarm up. */
function LevelBar({ ratio, className }: { ratio: number; className?: string }) {
	return (
		<span className={cn("bg-foreground/10 block h-1.5 overflow-hidden rounded-full", className)}>
			<span
				className={cn(
					"block h-full rounded-full",
					ratio >= TANK_HIGH_LEVEL_ALARM ? "bg-ops-warning" : "bg-primary"
				)}
				style={{ width: `${Math.min(Math.max(ratio, 0), 1) * 100}%` }}
			/>
		</span>
	)
}

function useTankRatio(tank: Tank): { level: number; ratio: number } {
	const level = useSimulationStore(selectTankLevel(tank.id))
	const ratio = tank.capacityM3 > 0 ? Math.max(0, Math.min(1, level / tank.capacityM3)) : 0
	return { level, ratio }
}

// ============================================================================
// DETAILS
// ============================================================================

function TankDetail({ tank, station }: { tank: Tank; station: Station | undefined }) {
	const { level, ratio } = useTankRatio(tank)
	const isAlarm = ratio >= TANK_HIGH_LEVEL_ALARM
	return (
		<>
			<Cell label="Tanque" className="@2xl:max-w-sm @2xl:shrink-0">
				<span className="text-foreground truncate text-base leading-tight font-semibold">
					{tank.tag}
				</span>
				<span className="text-muted-foreground truncate text-xs">
					{tank.product}
					{station ? ` · ${station.name}` : ""}
				</span>
			</Cell>
			<Cell label="Nivel" className="@2xl:w-64">
				<span className="flex items-baseline gap-2">
					<span
						className={cn(
							"text-2xl leading-none font-semibold tabular-nums",
							isAlarm ? "text-ops-warning" : "text-foreground"
						)}
					>
						{(ratio * 100).toFixed(0)}%
					</span>
					<span className="text-muted-foreground font-mono text-xs tabular-nums">
						{M3.format(level)} de {M3.format(tank.capacityM3)} m³
					</span>
				</span>
				<LevelBar ratio={ratio} className="mt-1" />
				{isAlarm && <StatusLine kind={StatusKind.WARNING} label="Alarma de nivel alto" />}
			</Cell>
			<Cell label="Temperatura">
				<span className="text-foreground text-sm font-medium tabular-nums">
					{ONE_DECIMAL.format(tank.temperatureF)} °F
				</span>
			</Cell>
			<Cell label="Gravedad API">
				<span className="text-foreground text-sm font-medium tabular-nums">
					{ONE_DECIMAL.format(tank.apiGravity)} °API
				</span>
			</Cell>
		</>
	)
}

/** `tagWidthCh` is the longest tag of the list, so every bar starts at the same x. */
function StationTankRow({ tank, tagWidthCh }: { tank: Tank; tagWidthCh: number }) {
	const { ratio } = useTankRatio(tank)
	return (
		<span className="flex items-center gap-3">
			<span
				className="text-foreground/80 shrink-0 font-mono text-xs whitespace-nowrap"
				style={{ minWidth: `${tagWidthCh}ch` }}
			>
				{tank.tag}
			</span>
			<LevelBar ratio={ratio} className="w-24" />
			<span className="text-foreground w-9 text-right text-xs font-medium tabular-nums">
				{(ratio * 100).toFixed(0)}%
			</span>
		</span>
	)
}

function StationDetail({
	station,
	world,
	dataDay,
}: {
	station: Station
	world: PipelineWorld
	dataDay: string
}) {
	const tanks = world.tanks.filter((tank) => tank.stationId === station.id)
	const status = NODE_STATUS[resolveNodeStatus(world, station.id, dataDay)]
	// Facilities inside the terminal have no kilometre point of their own.
	const onTrunk = !station.parentId
	const tagWidthCh = Math.max(0, ...tanks.map((tank) => tank.tag.length))
	return (
		<>
			<Cell label={NODE_KIND_LABEL[station.kind]} className="@2xl:max-w-sm @2xl:shrink-0">
				<span className="text-foreground truncate text-base leading-tight font-semibold">
					{station.name}
				</span>
				<span className="text-muted-foreground font-mono text-xs tabular-nums">
					{onTrunk ? `PK ${formatPk(station.km)}` : "Dentro de Terminal Costa"}
					{station.tag ? ` · ${station.tag}` : ""}
				</span>
			</Cell>
			<Cell label="Estado">
				<StatusLine kind={status.kind} label={status.label} />
			</Cell>
			{tanks.length > 0 && (
				<Cell label={`Tanques (${tanks.length})`}>
					{/* Up to three rows per column: a station with six tanks grows sideways, not down. */}
					<span
						className="grid grid-flow-col gap-x-8 gap-y-1.5"
						style={{ gridTemplateRows: `repeat(${Math.min(tanks.length, 3)}, auto)` }}
					>
						{tanks.map((tank) => (
							<StationTankRow key={tank.id} tank={tank} tagWidthCh={tagWidthCh} />
						))}
					</span>
				</Cell>
			)}
		</>
	)
}

function EquipmentDetail({
	equipment,
	station,
}: {
	equipment: Equipment
	station: Station | undefined
}) {
	const isCustodyValve = equipment.tag === CUSTODY_MANIFOLD_TAG
	return (
		<>
			<Cell label={isCustodyValve ? "Válvula de custodia" : "Equipo"} className="@2xl:max-w-sm @2xl:shrink-0">
				<span className="text-foreground truncate text-base leading-tight font-semibold">
					{equipment.name}
				</span>
				<span className="text-muted-foreground font-mono text-xs">
					{equipment.tag}
					{station ? ` · ${station.name}` : ""}
				</span>
			</Cell>
			<Cell label="Estado">
				<StatusLine
					kind={equipment.isOperational ? StatusKind.OK : StatusKind.LOCKED}
					label={equipment.isOperational ? "Operativo" : "Fuera de servicio"}
				/>
			</Cell>
			{isCustodyValve && (
				<Cell label="Custodia" className="max-w-xs">
					<span className="text-foreground/80 text-xs leading-snug">
						Aquí el crudo pasa de Recepción (15 °C) a Entrega (60 °F).
					</span>
				</Cell>
			)}
		</>
	)
}

// ============================================================================
// COMPONENT
// ============================================================================

export function SelectionDock({ world }: { world: PipelineWorld }) {
	const selectedEntityId = useSelectionStore((state) => state.selectedEntityId)
	const selectedEntityType = useSelectionStore((state) => state.selectedEntityType)
	const clearSelection = useSelectionStore((state) => state.clearSelection)
	const dataDay = useSimulationStore((s) => new Date(s.simulatedTime).toISOString().slice(0, 10))
	// The guided tour card floats in the bottom-right corner; make room for it.
	const tourOpen = useTourStore((state) => state.open)

	useEffect(() => {
		if (!selectedEntityId) return
		function onKeyDown(event: KeyboardEvent) {
			// A dialog or popover that already handled Escape keeps it.
			if (event.key === "Escape" && !event.defaultPrevented) clearSelection()
		}
		window.addEventListener("keydown", onKeyDown)
		return () => window.removeEventListener("keydown", onKeyDown)
	}, [selectedEntityId, clearSelection])

	if (!selectedEntityId) return null

	const stationById = (id: string) => world.stations.find((station) => station.id === id)
	const tank =
		selectedEntityType === EntityType.TANK
			? world.tanks.find((t) => t.id === selectedEntityId)
			: undefined
	const station =
		selectedEntityType === EntityType.STATION ? stationById(selectedEntityId) : undefined
	const equipment =
		selectedEntityType === EntityType.EQUIPMENT
			? world.equipment.find((e) => e.id === selectedEntityId)
			: undefined

	const entity: ResolvedEntity | null = tank
		? { id: tank.id, type: EntityType.TANK, stationId: tank.stationId }
		: station
			? { id: station.id, type: EntityType.STATION, stationId: station.id }
			: equipment
				? { id: equipment.id, type: EntityType.EQUIPMENT, stationId: equipment.stationId }
				: null

	return (
		<aside
			aria-label="Detalle de la selección"
			aria-live="polite"
			// Container queries, not viewport ones: the dock gets narrower when the
			// tour card is open, and its layout has to follow its own width.
			className={cn(
				"pointer-events-none @container sticky bottom-3 z-30",
				tourOpen && "sm:mr-[380px]"
			)}
		>
			<div
				// Re-keyed per selection so each new detail eases in.
				key={selectedEntityId}
				// Tinted surface, teal edge and a deep shadow: the page behind is white
				// cards on white, so a white dock would pass unnoticed.
				className="bg-ops-dock border-primary/45 divide-primary/15 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 pointer-events-auto flex max-h-[60vh] flex-col overflow-y-auto rounded-xl border-[1.5px] shadow-[0_16px_40px_-12px_rgb(0_0_0/0.35),0_2px_6px_rgb(0_0_0/0.08)] motion-safe:duration-200 @5xl:flex-row @5xl:items-stretch"
			>
				<div className="divide-primary/15 flex min-w-0 flex-1 flex-col divide-y @2xl:flex-row @2xl:divide-x @2xl:divide-y-0">
					{tank && <TankDetail tank={tank} station={stationById(tank.stationId)} />}
					{station && <StationDetail station={station} world={world} dataDay={dataDay} />}
					{equipment && (
						<EquipmentDetail equipment={equipment} station={stationById(equipment.stationId)} />
					)}
					{!entity && (
						<Cell label="Detalle">
							<span className="text-muted-foreground text-sm">
								Este elemento no tiene más detalle en la demo.
							</span>
						</Cell>
					)}
				</div>

				<div className="border-primary/15 flex items-center gap-2 border-t px-3 py-2 @5xl:border-t-0 @5xl:border-l">
					{/* CrossNavLinks ships its own divider for stacked panels; the dock lays it inline. */}
					<div className="[&>nav]:mt-0 [&>nav]:border-0 [&>nav]:pt-0">
						<CrossNavLinks entity={entity} exclude={["controlRoom"]} />
					</div>
					<button
						type="button"
						onClick={clearSelection}
						aria-label="Cerrar detalle"
						className="text-muted-foreground hover:bg-foreground/10 hover:text-foreground focus-visible:ring-ring ml-auto flex size-9 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2"
					>
						<HugeiconsIcon icon={Cancel01Icon} size={16} strokeWidth={2} />
					</button>
				</div>
			</div>
		</aside>
	)
}
