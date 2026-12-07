"use client"

/**
 * ContextPanel — selected node detail panel for the control room.
 * SR-005 req 10 (selected node state), SR-014 req 2 (no coarse store subscriptions).
 * Shows tank/station details for the selected node.
 * UI copy: Spanish.
 */

import { useSelectionStore } from "@/ops/store/selectionStore"
import type { PipelineWorld, Tank, Station } from "@/ops/lib/domain"
import { formatPk } from "@/ops/lib/format"
import { CrossNavLinks } from "@/ops/components/shared/CrossNavLinks"
import type { ResolvedEntity } from "@/ops/lib/domain/resolveEntity"
import { EntityType } from "@/ops/store/selectionStore"
import { ConceptInfo } from "@/ops/components/shared/ConceptInfo"

// ============================================================================
// TYPES
// ============================================================================

export interface ContextPanelProps {
	world: PipelineWorld
}

// ============================================================================
// HELPERS
// ============================================================================

const NODE_KIND_LABEL: Record<Station["kind"], string> = {
	SOURCE: "Recepción",
	PUMP_STATION: "Estación de bombeo",
	TERMINAL: "Terminal de entrega",
	TANK: "Patio de tanques",
	REFINERY: "Planta de proceso",
	VESSEL: "Muelle de embarque",
}

function formatM3(value: number): string {
	return value.toLocaleString("es-CL", { maximumFractionDigits: 1 }) + " m³"
}

function formatPercent(value: number): string {
	return value.toFixed(1) + " %"
}

function getLevelColor(ratio: number): string {
	if (ratio >= 0.85) return "var(--ops-warning)"
	return "var(--ops-flow)"
}

// ============================================================================
// TANK DETAIL
// ============================================================================

interface TankDetailProps {
	tank: Tank
	resolvedEntity: ResolvedEntity
}

function TankDetail({ tank, resolvedEntity }: TankDetailProps) {
	const ratio = tank.currentLevelM3 / tank.capacityM3
	const fillPercent = ratio * 100
	const levelColor = getLevelColor(ratio)
	const monoStyle = { fontFamily: "var(--font-geist-mono), monospace" }

	return (
		<div className="flex flex-col gap-3">
			{/* Tank identity */}
			<div>
				<div className="flex items-center gap-1">
					<p
						className="text-muted-foreground text-[12px] font-medium tracking-wide uppercase"
						style={monoStyle}
					>
						Tanque
					</p>
					<ConceptInfo term="tanque" label="Tanque" />
				</div>
				<p className="text-foreground text-sm font-medium" style={monoStyle}>
					{tank.tag}
				</p>
				<p className="text-muted-foreground text-[12px]" style={monoStyle}>
					{tank.product}
				</p>
			</div>

			{/* Fill level bar */}
			<div className="flex flex-col gap-1">
				<div className="flex items-center justify-between">
					<div className="flex items-center gap-1">
						<span
							className="text-muted-foreground text-[12px] tracking-wide uppercase"
							style={monoStyle}
						>
							Nivel
						</span>
						<ConceptInfo term="nivel-tanque" label="Nivel de llenado" />
					</div>
					<span className="text-[13px] tabular-nums" style={{ ...monoStyle, color: levelColor }}>
						{formatPercent(fillPercent)}
					</span>
				</div>
				{/* Progress bar — instrument aesthetic */}
				<div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
					<div
						className="h-full transition-all duration-200"
						style={{ width: `${Math.min(fillPercent, 100)}%`, backgroundColor: levelColor }}
					/>
				</div>
				<div className="flex justify-between">
					<span className="text-muted-foreground text-[11px]" style={monoStyle}>
						{formatM3(tank.currentLevelM3)}
					</span>
					<span className="text-muted-foreground text-[11px]" style={monoStyle}>
						/ {formatM3(tank.capacityM3)}
					</span>
				</div>
			</div>

			{/* Tank metrics */}
			<div className="border-border grid grid-cols-2 gap-2 border-t pt-2">
				<div className="flex flex-col gap-0.5">
					<div className="flex items-center gap-1">
						<span
							className="text-muted-foreground text-[11px] tracking-wide uppercase"
							style={monoStyle}
						>
							Temp.
						</span>
						<ConceptInfo term="temperatura-producto" label="Temperatura" />
					</div>
					<span className="text-foreground/75 text-[13px] tabular-nums" style={monoStyle}>
						{tank.temperatureF.toFixed(1)} °F
					</span>
				</div>
				<div className="flex flex-col gap-0.5">
					<div className="flex items-center gap-1">
						<span
							className="text-muted-foreground text-[11px] tracking-wide uppercase"
							style={monoStyle}
						>
							API
						</span>
						<ConceptInfo term="api-gravity" label="Gravedad API" />
					</div>
					<span className="text-foreground/75 text-[13px] tabular-nums" style={monoStyle}>
						{tank.apiGravity.toFixed(1)} °
					</span>
				</div>
			</div>

			{/* High-level alarm indicator */}
			{ratio >= 0.95 && (
				<div
					className="border-ops-warning bg-ops-warning-bg text-ops-warning rounded-md border px-2 py-1.5 text-[12px] font-medium tracking-wide uppercase"
					style={{ fontFamily: "var(--font-geist-mono), monospace" }}
				>
					⚠ Alarma nivel alto
				</div>
			)}

			{/* F4-3-R1: cross-module navigation — exclude control room (current module) */}
			<CrossNavLinks entity={resolvedEntity} exclude={["controlRoom"]} />
		</div>
	)
}

// ============================================================================
// STATION DETAIL
// ============================================================================

interface StationDetailProps {
	station: Station
	world: PipelineWorld
	resolvedEntity: ResolvedEntity
}

function StationDetail({ station, world, resolvedEntity }: StationDetailProps) {
	const stationTanks = world.tanks.filter((t) => t.stationId === station.id)
	const monoStyle = { fontFamily: "var(--font-geist-mono), monospace" }

	return (
		<div className="flex flex-col gap-3">
			{/* Station identity */}
			<div>
				<div className="flex items-center gap-1">
					<p
						className="text-muted-foreground text-[12px] font-medium tracking-wide uppercase"
						style={monoStyle}
					>
						Estación
					</p>
					<ConceptInfo term="estacion" label="Estación" />
				</div>
				<p className="text-foreground text-sm font-medium" style={monoStyle}>
					{station.name}
				</p>
				<p className="text-muted-foreground text-[12px]" style={monoStyle}>
					PK {formatPk(station.km)} km · {NODE_KIND_LABEL[station.kind]}
				</p>
			</div>

			{/* Station tanks summary */}
			{stationTanks.length > 0 && (
				<div className="border-border flex flex-col gap-1.5 border-t pt-2">
					<p
						className="text-muted-foreground text-[11px] tracking-wide uppercase"
						style={monoStyle}
					>
						Tanques ({stationTanks.length})
					</p>
					{stationTanks.map((tank) => {
						const ratio = tank.currentLevelM3 / tank.capacityM3
						return (
							<div key={tank.id} className="flex items-center justify-between">
								<span className="text-foreground/75 text-[12px]" style={monoStyle}>
									{tank.tag}
								</span>
								<span
									className="text-[12px] tabular-nums"
									style={{ ...monoStyle, color: getLevelColor(ratio) }}
								>
									{formatPercent(ratio * 100)}
								</span>
							</div>
						)
					})}
				</div>
			)}

			{/* F4-3-R1: cross-module navigation — exclude control room (current module) */}
			<CrossNavLinks entity={resolvedEntity} exclude={["controlRoom"]} />
		</div>
	)
}

// ============================================================================
// COMPONENT
// ============================================================================

/**
 * ContextPanel shows details for the selected node (tank or station).
 * Uses fine-grained selection selector — no coarse store subscription.
 * SR-005 req 10, SR-014 req 2.
 */
export function ContextPanel({ world }: ContextPanelProps) {
	// Fine-grained selectors — read only what we need, no coarse subscription
	const selectedEntityId = useSelectionStore((state) => state.selectedEntityId)
	const selectedEntityType = useSelectionStore((state) => state.selectedEntityType)

	const monoStyle = { fontFamily: "var(--font-geist-mono), monospace" }

	// Resolve selected entity
	const selectedTank =
		selectedEntityType === "tank"
			? (world.tanks.find((t) => t.id === selectedEntityId) ?? null)
			: null

	const selectedStation =
		selectedEntityType === "station"
			? (world.stations.find((s) => s.id === selectedEntityId) ?? null)
			: null

	// Build ResolvedEntity for CrossNavLinks — construct from what the panel already knows.
	// TANK: stationId from tank.stationId. STATION: stationId is self (s.id).
	const resolvedEntity: ResolvedEntity | null = selectedTank
		? { id: selectedTank.id, type: EntityType.TANK, stationId: selectedTank.stationId }
		: selectedStation
			? { id: selectedStation.id, type: EntityType.STATION, stationId: selectedStation.id }
			: null

	return (
		<aside className="flex flex-col gap-3 p-4" aria-label="Panel de contexto">
			{/* Panel header */}
			<header>
				<h2
					className="text-muted-foreground text-[12px] font-medium tracking-wide uppercase"
					style={monoStyle}
				>
					Contexto
				</h2>
			</header>

			{/* Content — conditional on selection */}
			<div className="flex-1">
				{!selectedEntityId && (
					<div className="flex h-full items-center justify-center py-8">
						<p
							className="text-muted-foreground text-center text-[12px] tracking-wide uppercase"
							style={monoStyle}
						>
							Seleccione un nodo en el diagrama
						</p>
					</div>
				)}

				{selectedTank && resolvedEntity && (
					<TankDetail tank={selectedTank} resolvedEntity={resolvedEntity} />
				)}

				{selectedStation && !selectedTank && resolvedEntity && (
					<StationDetail station={selectedStation} world={world} resolvedEntity={resolvedEntity} />
				)}

				{selectedEntityId && !selectedTank && !selectedStation && (
					<div className="flex h-full items-center justify-center py-8">
						<p
							className="text-muted-foreground text-center text-[12px] tracking-wide uppercase"
							style={monoStyle}
						>
							Sin detalle disponible para este nodo
						</p>
					</div>
				)}
			</div>
		</aside>
	)
}
