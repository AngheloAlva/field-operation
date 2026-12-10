"use client"

/**
 * Vista de la línea (/linea) — read-only overview of the whole corridor.
 * Composition: header → la progresiva (PK ruler) → KPI readouts →
 * line / stations / work-order panels.
 *
 * - `now` is the demo date (DEMO_TODAY), never the real clock.
 * - Facilities inside a station (parentId) are listed under it, not on the ruler.
 * - No simulation clock here: the control room owns the live view.
 * Route metadata lives in layout.tsx because this page is a client component.
 */

import Link from "next/link"
import { DEMO_TODAY } from "@/lib/seed/random"
import { useWorldData } from "@/ops/hooks/useWorldData"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { ReadoutStat } from "@/ops/components/shared/ReadoutStat"
import { StatusIcon } from "@/ops/components/shared/StatusIcon"
import { PkRuler } from "@/ops/components/ui/PkRuler"
import { formatDate, formatKm, formatPotential } from "@/ops/components/cathodic/labels"
import { WORK_ORDER_STATUS_LABELS } from "@/ops/components/maintenance/labels"
import { MODULE_PATH } from "@/ops/lib/focus/focusUrl"
import { formatPk } from "@/ops/lib/format"
import { equipmentStatusCounts, latestCathodicReading, totalStock } from "@/ops/lib/kpi/overview"
import { NodeStatus, resolveNodeStatus } from "@/ops/lib/domain/nodeStatus"
import { WorkOrderStatus } from "@/ops/lib/domain"
import type { AlertLevel, NodeKind, PipelineWorld, Station } from "@/ops/lib/domain"

const LOCALE = "es-CL"

const KIND_LABELS: Record<NodeKind, string> = {
	SOURCE: "Cabecera · Recepción",
	PUMP_STATION: "Estación de bombeo",
	TERMINAL: "Terminal · Entrega",
	TANK: "Patio de tanques",
	REFINERY: "Refinería",
	VESSEL: "Muelle",
}

const NODE_STATUS_LABELS: Record<NodeStatus, string> = {
	OK: "Normal",
	PERMIT: "Permiso de trabajo vencido",
	LOTO: "Equipo bloqueado",
	ALERT: "Alerta catódica",
}

const NODE_STATUS_LEVEL: Record<NodeStatus, AlertLevel> = {
	OK: "OK",
	PERMIT: "WARNING",
	LOTO: "WARNING",
	ALERT: "CRITICAL",
}

const LEVEL_RANK: Record<AlertLevel, number> = { OK: 0, WARNING: 1, CRITICAL: 2 }

/** Work-order statuses listed in the panel, in display order. */
const WORK_ORDER_ROWS = [
	WorkOrderStatus.IN_PROGRESS,
	WorkOrderStatus.PLANNED,
	WorkOrderStatus.ON_HOLD,
	WorkOrderStatus.COMPLETED,
] as const

function formatM3(value: number): string {
	return `${value.toLocaleString(LOCALE, { maximumFractionDigits: 0 })} m³`
}

function formatPercent(value: number): string {
	return value.toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

interface StationRow {
	station: Station
	status: NodeStatus
	facilities: Station[]
}

function buildStationRows(world: PipelineWorld): StationRow[] {
	const byKm = [...world.stations].sort((a, b) => a.km - b.km)
	return byKm
		.filter((station) => !station.parentId)
		.map((station) => ({
			station,
			status: resolveNodeStatus(world, station.id, DEMO_TODAY),
			facilities: byKm.filter((facility) => facility.parentId === station.id),
		}))
}

function DefinitionRows({ rows }: { rows: { label: string; value: string }[] }) {
	return (
		<dl className="space-y-2">
			{rows.map(({ label, value }) => (
				<div key={label} className="flex items-baseline justify-between gap-4">
					<dt className="text-muted-foreground shrink-0 text-xs">{label}</dt>
					<dd className="truncate font-mono text-sm tabular-nums">{value}</dd>
				</div>
			))}
		</dl>
	)
}

function StationList({ rows }: { rows: StationRow[] }) {
	return (
		<ul className="divide-y">
			{rows.map(({ station, status, facilities }) => (
				<li key={station.id} className="py-2 first:pt-0 last:pb-0">
					<div className="flex items-center justify-between gap-3">
						<span className="flex min-w-0 items-center gap-2">
							<StatusIcon status={NODE_STATUS_LEVEL[status]} size={14} decorative />
							<Link
								href={`${MODULE_PATH.controlRoom}?focus=${station.id}`}
								className="hover:text-primary truncate text-sm font-medium underline-offset-4 hover:underline"
							>
								{station.name}
							</Link>
						</span>
						<span className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums">
							PK {formatPk(station.km)}
						</span>
					</div>
					<p className="text-muted-foreground mt-0.5 pl-4 text-xs">
						{KIND_LABELS[station.kind]}
						{station.tag && <span className="font-mono"> · {station.tag}</span>} ·{" "}
						{NODE_STATUS_LABELS[status]}
					</p>
					{facilities.length > 0 && (
						<ul aria-label={`Instalaciones de ${station.name}`} className="mt-1 space-y-0.5 pl-4">
							{facilities.map((facility) => (
								<li key={facility.id} className="text-muted-foreground text-xs">
									<span aria-hidden>└ </span>
									{facility.name}
								</li>
							))}
						</ul>
					)}
				</li>
			))}
		</ul>
	)
}

export default function LineaPage() {
	const { world } = useWorldData()

	if (!world) {
		return (
			<div className="flex flex-1 items-center justify-center p-6">
				<span className="text-muted-foreground font-mono text-[13px]">
					Cargando datos de la línea…
				</span>
			</div>
		)
	}

	const { pipeline } = world
	const stock = totalStock(world)
	const totalCapacity = world.tanks.reduce((sum, tank) => sum + tank.capacityM3, 0)
	const utilization = totalCapacity > 0 ? (stock / totalCapacity) * 100 : 0

	const equipment = equipmentStatusCounts(world)
	const equipmentTotal = equipment.operational + equipment.nonOperational
	const equipmentStatus: AlertLevel = equipment.nonOperational > 0 ? "WARNING" : "OK"

	const reading = latestCathodicReading(world)

	const countByStatus = (status: string) =>
		world.workOrders.filter((order) => order.status === status).length
	const openOrders =
		countByStatus(WorkOrderStatus.IN_PROGRESS) + countByStatus(WorkOrderStatus.PLANNED)
	// Open orders are an attention signal, never a critical alarm.
	const openOrderStatus: AlertLevel = openOrders > 0 ? "WARNING" : "OK"

	const stationRows = buildStationRows(world)
	const lineLevel = stationRows.reduce<AlertLevel>((worst, row) => {
		const level = NODE_STATUS_LEVEL[row.status]
		return LEVEL_RANK[level] > LEVEL_RANK[worst] ? level : worst
	}, "OK")
	const attentionCount = stationRows.filter((row) => row.status !== NodeStatus.OK).length

	return (
		<div className="flex flex-col gap-4">
			<header className="flex flex-wrap items-center justify-between gap-3 px-1">
				<div>
					<h1 className="text-base font-semibold">Vista de la línea</h1>
					<p className="text-muted-foreground text-xs">
						{pipeline.name} · {pipeline.totalLengthKm} km · ∅ {pipeline.diameterInches}&quot; ·
						datos al {formatDate(DEMO_TODAY)}
					</p>
				</div>
				<span className="inline-flex items-center gap-2 text-xs">
					<StatusIcon status={lineLevel} size={14} decorative />
					<span>
						{attentionCount === 0
							? "Todas las estaciones en operación normal"
							: `${attentionCount} ${attentionCount === 1 ? "estación requiere" : "estaciones requieren"} atención`}
					</span>
				</span>
			</header>

			<section aria-label="Progresiva del ducto">
				<PkRuler
					pipeline={pipeline}
					stations={world.stations.filter((station) => !station.parentId)}
					stationLabelLayout="collision-free"
				/>
			</section>

			<section aria-label="Indicadores clave">
				<InstrumentBezel label="Indicadores">
					<div className="bg-border grid grid-cols-2 gap-px lg:grid-cols-4">
						<div className="bg-card p-4">
							<ReadoutStat
								label="Stock total"
								value={formatM3(stock)}
								secondary={`${world.tanks.length} tanques activos`}
							/>
						</div>
						<div className="bg-card p-4">
							<ReadoutStat
								label="Utilización"
								value={formatPercent(utilization)}
								unit="%"
								secondary={`de ${formatM3(totalCapacity)} de capacidad`}
							/>
						</div>
						<div className="bg-card p-4">
							<ReadoutStat
								label="Equipos operativos"
								value={`${equipment.operational} / ${equipmentTotal}`}
								secondary={
									equipment.nonOperational > 0
										? `${equipment.nonOperational} fuera de servicio`
										: "Todos operativos"
								}
								status={equipmentStatus}
							/>
						</div>
						<div className="bg-card p-4">
							<ReadoutStat
								label="Última lectura catódica"
								value={reading ? formatPotential(reading.potentialV) : "—"}
								secondary={
									reading
										? `PK ${formatKm(reading.km)} · ${formatDate(reading.takenAt)}`
										: undefined
								}
								status={reading?.level}
							/>
						</div>
					</div>
				</InstrumentBezel>
			</section>

			<section aria-label="Estado de la línea" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
				<InstrumentBezel label="Ducto">
					<div className="p-4">
						<DefinitionRows
							rows={[
								{ label: "Nombre", value: pipeline.name },
								{ label: "Longitud", value: `${pipeline.totalLengthKm} km` },
								{ label: "Diámetro", value: `${pipeline.diameterInches}"` },
								{ label: "Estaciones", value: String(stationRows.length) },
								{ label: "Tramos", value: String(pipeline.segments.length) },
							]}
						/>
					</div>
				</InstrumentBezel>

				<InstrumentBezel label="Estaciones" status={lineLevel}>
					<div className="p-4">
						<StationList rows={stationRows} />
					</div>
				</InstrumentBezel>

				<InstrumentBezel label="Órdenes de trabajo" status={openOrderStatus}>
					<div className="p-4">
						<DefinitionRows
							rows={[
								...WORK_ORDER_ROWS.map((status) => ({
									label: WORK_ORDER_STATUS_LABELS[status],
									value: String(countByStatus(status)),
								})),
								{ label: "Activas (en progreso + planificadas)", value: String(openOrders) },
							]}
						/>
						<div className="mt-4 border-t pt-3">
							<Link
								href={MODULE_PATH.maintenance}
								className="bg-background text-foreground/75 hover:border-primary hover:text-foreground inline-flex min-h-11 items-center rounded-md border px-3 py-1.5 text-[12px] font-medium transition-colors"
							>
								Ver en Mantenimiento
							</Link>
						</div>
					</div>
				</InstrumentBezel>
			</section>
		</div>
	)
}
