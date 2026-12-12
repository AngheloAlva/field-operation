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
import { StatusIcon, StatusKind, STATUS_SPEC } from "@/ops/components/shared/StatusIcon"
import { cn } from "@/ops/lib/cn"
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

/** Icon and color of a node state — the same pairs the control room hero uses. */
const NODE_STATUS_KIND: Record<NodeStatus, StatusKind> = {
	[NodeStatus.OK]: StatusKind.OK,
	[NodeStatus.PERMIT]: StatusKind.PERMIT,
	[NodeStatus.LOTO]: StatusKind.LOCKED,
	[NodeStatus.ALERT]: StatusKind.CATHODIC,
}

const WORK_ORDER_KIND: Record<(typeof WORK_ORDER_ROWS)[number], StatusKind> = {
	[WorkOrderStatus.IN_PROGRESS]: StatusKind.IN_PROGRESS,
	[WorkOrderStatus.PLANNED]: StatusKind.PLANNED,
	[WorkOrderStatus.ON_HOLD]: StatusKind.ON_HOLD,
	[WorkOrderStatus.COMPLETED]: StatusKind.OK,
}

function StationList({ rows }: { rows: StationRow[] }) {
	return (
		<ul className="divide-y">
			{rows.map(({ station, status, facilities }) => {
				const kind = NODE_STATUS_KIND[status]
				return (
					<li
						key={station.id}
						className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 px-4 py-2.5 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto]"
					>
						<span className="text-muted-foreground hidden font-mono text-xs tabular-nums sm:block">
							PK {formatPk(station.km)}
						</span>
						<div className="min-w-0">
							<Link
								href={`${MODULE_PATH.controlRoom}?focus=${station.id}`}
								className="hover:text-primary flex min-h-9 items-center truncate text-sm font-medium underline-offset-4 hover:underline"
							>
								{station.name}
							</Link>
							<p className="text-muted-foreground truncate text-xs">
								<span className="sm:hidden">PK {formatPk(station.km)} · </span>
								{KIND_LABELS[station.kind]}
								{station.tag && <span className="font-mono"> · {station.tag}</span>}
							</p>
							{facilities.length > 0 && (
								<ul
									aria-label={`Instalaciones de ${station.name}`}
									className="text-muted-foreground mt-1 flex flex-wrap gap-x-1.5 gap-y-1 text-xs"
								>
									{facilities.map((facility) => (
										<li key={facility.id} className="bg-muted rounded-md px-1.5 py-0.5">
											{facility.name}
										</li>
									))}
								</ul>
							)}
						</div>
						<span
							className={cn(
								"inline-flex items-center gap-1.5 justify-self-end text-xs font-medium whitespace-nowrap",
								STATUS_SPEC[kind].color
							)}
						>
							<StatusIcon status={kind} size={14} decorative />
							{NODE_STATUS_LABELS[status]}
						</span>
					</li>
				)
			})}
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

	const stationRows = buildStationRows(world)
	const lineLevel = stationRows.reduce<AlertLevel>((worst, row) => {
		const level = NODE_STATUS_LEVEL[row.status]
		return LEVEL_RANK[level] > LEVEL_RANK[worst] ? level : worst
	}, "OK")
	const attentionCount = stationRows.filter((row) => row.status !== NodeStatus.OK).length

	return (
		<div className="gap-page flex flex-col">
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

			{/* Each card is as tall as its own content (items-start): no card is
          stretched to match a taller neighbour and left half empty. */}
			<section
				aria-label="Estado de la línea"
				className="gap-y-page grid grid-cols-1 items-start gap-x-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
			>
				<InstrumentBezel
					label="Estaciones"
					sublabel={`${stationRows.length} estaciones · ${pipeline.segments.length} tramos`}
				>
					<StationList rows={stationRows} />
				</InstrumentBezel>

				<InstrumentBezel label="Órdenes de trabajo">
					<div className="p-4">
						<p className="flex items-baseline gap-2">
							<span className="text-2xl font-semibold tabular-nums">{openOrders}</span>
							<span className="text-muted-foreground text-xs">
								Activas (en progreso + planificadas)
							</span>
						</p>
						<dl className="mt-3 divide-y border-y">
							{WORK_ORDER_ROWS.map((status) => (
								<div key={status} className="flex items-center justify-between gap-4 py-2">
									<dt className="flex items-center gap-2 text-sm">
										<StatusIcon status={WORK_ORDER_KIND[status]} size={14} decorative />
										{WORK_ORDER_STATUS_LABELS[status]}
									</dt>
									<dd className="text-sm font-medium tabular-nums">{countByStatus(status)}</dd>
								</div>
							))}
						</dl>
						<Link
							href={MODULE_PATH.maintenance}
							className="bg-background text-foreground/75 hover:border-primary hover:text-foreground mt-3 inline-flex min-h-11 items-center rounded-md border px-3 py-1.5 text-[13px] font-medium transition-colors"
						>
							Ver en Mantenimiento
						</Link>
					</div>
				</InstrumentBezel>
			</section>
		</div>
	)
}
