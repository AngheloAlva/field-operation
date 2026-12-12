"use client"

/**
 * Detalle de equipo — /equipos/[id].
 *
 * Hub view of one equipment, composed from the maintenance, station-flow and
 * cathodic-integrity selectors keyed on the equipment's station, plus the
 * latest patrol rounds that passed that station (patrol half, through the
 * place bridge in src/integration).
 *
 * - `now` is the demo date (DEMO_TODAY), never the real clock.
 * - Every hook runs before any conditional return (world may be null on the
 *   first render; notFound() throws for ids that are not equipment).
 * - Route metadata and static params live in layout.tsx (client page).
 */

import { useMemo } from "react"
import { notFound, useParams } from "next/navigation"
import { DEMO_TODAY } from "@/lib/seed/random"
import { useAppStore } from "@/lib/store"
import { PATRULLAJE_HABILITADO } from "@/lib/features"
import { latestRoundsAtStation } from "@/integration/rounds"
import { topLevelStations } from "@/integration/places"
import { useWorldData } from "@/ops/hooks/useWorldData"
import { resolveEntity } from "@/ops/lib/domain/resolveEntity"
import { EntityType } from "@/ops/store/selectionStore"
import {
	deriveEquipmentHoursOutlook,
	deriveMaintenanceBoardRows,
	filterMaintenanceBoardRows,
} from "@/ops/lib/maintenance/selectors"
import { useMaintenanceStore } from "@/ops/store/maintenanceStore"
import { CaptureRecordKind, useCaptureStore, type PumpRunRecord } from "@/ops/store/captureStore"
import { getEffectiveRecords } from "@/ops/lib/capture/ledger"
import { formatDateTime, formatHours } from "@/ops/components/capture/formKit"
import { shiftLabelOf } from "@/ops/lib/capture/shift"
import { CATHODIC_OK, CATHODIC_WARN } from "@/ops/lib/domain"
import { TankGauge } from "@/ops/components/control-room/TankGauge"
import { Sparkline } from "@/ops/components/cathodic/Sparkline"
import { formatDate, formatKm, formatPotential, levelLabel } from "@/ops/components/cathodic/labels"
import {
	FREQUENCY_LABELS,
	PRIORITY_LABELS,
	TASK_STATUS_LABELS,
	WORK_ORDER_STATUS_LABELS,
	CRITICALITY_LABELS,
	labelOf,
} from "@/ops/components/maintenance/labels"
import { EQUIPMENT_TYPE_SINGULAR_LABELS } from "@/ops/components/equipment/labels"
import {
	selectStationIntegrity,
	worstTaskAlertLevel,
} from "@/ops/components/equipment/stationIntegrity"
import { LatestRounds } from "@/ops/components/equipment/LatestRounds"
import { ConceptHintBadge } from "@/ops/components/shared/ConceptHintBadge"
import { ConceptInfo } from "@/ops/components/shared/ConceptInfo"
import { CrossNavLinks } from "@/ops/components/shared/CrossNavLinks"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { ReadoutStat } from "@/ops/components/shared/ReadoutStat"
import { shortStationName } from "@/ops/components/shared/stationName"
import { StatusBadge, type StatusBadgeVariant } from "@/ops/components/ui/StatusBadge"
import { cn } from "@/ops/lib/cn"

/** Patrol "now": the same demo noon the patrol store stamps its new records with. */
const PATROL_NOW = `${DEMO_TODAY}T12:00:00.000Z`

const TASK_BADGE: Record<string, StatusBadgeVariant> = {
	OVERDUE: "overdue",
	UPCOMING: "upcoming",
	OK: "ok",
}

const LEVEL_TEXT_CLASS: Record<string, string> = {
	OK: "text-ops-ok",
	WARNING: "text-ops-warning",
	CRITICAL: "text-ops-critical",
}

/** Uppercase micro-label with an optional glossary hint next to it. */
function FieldLabel({ children, term }: { children: string; term?: string }) {
	return (
		<span className="text-muted-foreground flex items-center gap-1.5 text-[13px] leading-none font-medium tracking-wide uppercase">
			{children}
			{term && <ConceptInfo term={term} label={children} />}
		</span>
	)
}

function EquipmentPageBody() {
	const { id } = useParams<{ id: string }>()
	const { world } = useWorldData()

	const overrides = useMaintenanceStore((s) => s.overrides)
	const captureRecords = useCaptureStore((s) => s.records)

	const executions = useAppStore((s) => s.executions)
	const checkIns = useAppStore((s) => s.checkIns)
	const routeStops = useAppStore((s) => s.routeStops)
	const checkpoints = useAppStore((s) => s.checkpoints)
	const personnel = useAppStore((s) => s.personnel)

	const resolved = world ? resolveEntity(world, id) : null
	const shouldNotFound =
		world !== null && (!resolved || resolved.type !== EntityType.EQUIPMENT || !resolved.stationId)
	const stationId =
		resolved?.type === EntityType.EQUIPMENT && resolved.stationId ? resolved.stationId : ""

	const boardRows = useMemo(
		() =>
			world
				? filterMaintenanceBoardRows(deriveMaintenanceBoardRows(world, DEMO_TODAY, overrides), {
						selectionId: id,
						selectionLevel: "equipment",
					})
				: [],
		[world, id, overrides]
	)
	const workOrders = useMemo(
		() => (world ? world.workOrders.filter((wo) => wo.equipmentId === id) : []),
		[world, id]
	)
	const hoursOutlook = useMemo(
		() => (world ? deriveEquipmentHoursOutlook(world, id, DEMO_TODAY) : null),
		[world, id]
	)
	const lastPumpRun = useMemo(() => {
		const runs = getEffectiveRecords(captureRecords).filter(
			(r): r is PumpRunRecord =>
				r.kind === CaptureRecordKind.PUMP_RUN && r.values.equipmentId === id
		)
		return runs.length > 0 ? runs[runs.length - 1] : null
	}, [captureRecords, id])

	const stationTanks = useMemo(
		() => (world ? world.tanks.filter((t) => t.stationId === stationId) : []),
		[world, stationId]
	)
	const integrity = useMemo(
		() => selectStationIntegrity(world?.cathodicReadings ?? [], stationId),
		[world, stationId]
	)
	const maintenanceStatus = useMemo(
		() => worstTaskAlertLevel(boardRows.map((r) => r.taskStatus)),
		[boardRows]
	)

	// Patrol rounds are keyed on the corridor station: equipment inside a
	// facility (Terminal Costa) belongs to its parent station.
	const corridorStation = useMemo(() => {
		if (!world) return null
		const station = world.stations.find((s) => s.id === stationId)
		if (!station) return null
		const parent = station.parentId ? world.stations.find((s) => s.id === station.parentId) : null
		return parent ?? station
	}, [world, stationId])
	const rounds = useMemo(
		() =>
			world && corridorStation
				? latestRoundsAtStation({
						station: corridorStation,
						stations: topLevelStations(world.stations),
						executions,
						checkIns,
						routeStops,
						checkpoints,
						now: PATROL_NOW,
					})
				: [],
		[world, corridorStation, executions, checkIns, routeStops, checkpoints]
	)
	const people = useMemo(() => new Map(personnel.map((p) => [p.id, p.name])), [personnel])

	if (!world) {
		return (
			<div className="flex flex-1 items-center justify-center p-6">
				<span className="text-muted-foreground font-mono text-[13px]">
					Cargando datos del equipo…
				</span>
			</div>
		)
	}

	if (shouldNotFound) notFound()

	const equipment = world.equipment.find((e) => e.id === id)!
	const station = world.stations.find((s) => s.id === stationId)
	const stationName = station?.name ?? stationId
	const { kpis, rows: integrityRows, series, firstPointKey } = integrity

	return (
		<div className="gap-page flex min-w-0 flex-col">
			<header className="flex flex-wrap items-center justify-between gap-3 px-1">
				<div className="min-w-0">
					<h1 className="text-base font-semibold break-words">
						{equipment.tag} — {equipment.name}
					</h1>
					<p className="text-muted-foreground text-xs">
						Equipo de {stationName} · datos al {formatDate(DEMO_TODAY)}
					</p>
				</div>
				<ConceptHintBadge />
			</header>

			<InstrumentBezel label="Identificación" sublabel="Datos del equipo">
				<div className="grid grid-cols-2 gap-x-4 gap-y-4 p-4 sm:grid-cols-4">
					<div className="flex min-w-0 flex-col gap-1">
						<FieldLabel term="tag">Código</FieldLabel>
						<ReadoutStat value={equipment.tag} />
					</div>
					<div className="flex min-w-0 flex-col gap-1">
						<FieldLabel term="tipo-equipo">Tipo</FieldLabel>
						<ReadoutStat value={labelOf(EQUIPMENT_TYPE_SINGULAR_LABELS, equipment.type)} />
					</div>
					<div className="flex min-w-0 flex-col gap-1">
						<FieldLabel term="criticidad">Criticidad</FieldLabel>
						<ReadoutStat value={labelOf(CRITICALITY_LABELS, equipment.criticality)} />
					</div>
					<div className="flex min-w-0 flex-col gap-1">
						<FieldLabel term="estacion">Estación</FieldLabel>
						<ReadoutStat value={stationName} />
					</div>
				</div>
				<div className="px-4 pb-4">
					<CrossNavLinks entity={resolved} exclude={["equipment"]} />
				</div>
			</InstrumentBezel>

			<InstrumentBezel
				label="Mantenimiento"
				sublabel={`${boardRows.length} tarea(s) · ${workOrders.length} OT`}
				status={maintenanceStatus}
			>
				<div className="flex flex-col gap-4 p-4">
					{hoursOutlook && (
						<div className="flex flex-col gap-1 rounded-lg border p-3">
							<FieldLabel term="frecuencia-mantenimiento">Horas de operación</FieldLabel>
							<p className="font-mono text-sm font-medium tabular-nums">
								{formatHours(hoursOutlook.operatingHours)} acumuladas
							</p>
							{hoursOutlook.tasks.map((task) => (
								<p
									key={`${task.planId}:${task.taskId}`}
									className="text-muted-foreground font-mono text-xs tabular-nums"
								>
									{task.remainingHours >= 0
										? `Quedan ${formatHours(task.remainingHours)}`
										: `Vencida por ${formatHours(-task.remainingHours)}`}{" "}
									para «{task.taskName}» (a las {formatHours(task.nextDueAtHours)})
								</p>
							))}
							{lastPumpRun && (
								<p className="text-muted-foreground font-mono text-[13px]">
									Última captura: +{formatHours(lastPumpRun.values.hoursRun)} ·{" "}
									{shiftLabelOf(world, lastPumpRun.captureMeta.rosterId)} ·{" "}
									{formatDateTime(lastPumpRun.captureMeta.enteredAt)} ({lastPumpRun.id})
								</p>
							)}
						</div>
					)}

					{boardRows.length === 0 ? (
						<p className="text-muted-foreground py-2 text-center text-[13px]">
							Sin tareas de mantenimiento para este equipo
						</p>
					) : (
						<ul className="divide-y rounded-lg border">
							{boardRows.map((row) => (
								<li
									key={`${row.planId}:${row.taskId}`}
									className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3 py-2"
								>
									<span className="min-w-0 text-[13px]">{row.taskName}</span>
									<span className="flex flex-wrap items-center gap-x-3 gap-y-1">
										<StatusBadge
											variant={TASK_BADGE[row.taskStatus] ?? "ok"}
											label={labelOf(TASK_STATUS_LABELS, row.taskStatus)}
										/>
										<span className="text-muted-foreground font-mono text-xs tabular-nums">
											{row.nextDueDate ? formatDate(row.nextDueDate) : "—"}
										</span>
										<span className="text-muted-foreground text-xs">
											{labelOf(FREQUENCY_LABELS, row.frequency)}
										</span>
									</span>
								</li>
							))}
						</ul>
					)}

					{workOrders.length === 0 ? (
						<p className="text-muted-foreground text-xs">Sin órdenes de trabajo para este equipo</p>
					) : (
						<div className="flex flex-col gap-2">
							<FieldLabel term="orden-trabajo">{`Órdenes de trabajo (${workOrders.length})`}</FieldLabel>
							<ul className="divide-y rounded-lg border">
								{workOrders.map((wo) => (
									<li
										key={wo.id}
										className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-[13px]"
									>
										<span className="min-w-0">
											<span className="text-muted-foreground font-mono text-xs tabular-nums">
												{wo.otNumber}
											</span>{" "}
											{wo.description}
										</span>
										<span className="text-muted-foreground text-xs">
											{labelOf(WORK_ORDER_STATUS_LABELS, wo.status)} ·{" "}
											{labelOf(PRIORITY_LABELS, wo.priority)}
										</span>
									</li>
								))}
							</ul>
						</div>
					)}
				</div>
			</InstrumentBezel>

			{PATRULLAJE_HABILITADO && (
				<LatestRounds
					stationName={shortStationName((corridorStation ?? station)?.name ?? stationName)}
					rounds={rounds}
					people={people}
				/>
			)}

			<InstrumentBezel
				label="Flujo de la estación"
				sublabel={`${stationName} · ${stationTanks.length} tanque(s)`}
			>
				<div className="flex flex-col gap-3 p-4">
					<div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
						<span className="tracking-wide uppercase">Conceptos</span>
						<span className="flex items-center gap-1">
							Tanque <ConceptInfo term="tanque" label="Tanque" />
						</span>
						<span className="flex items-center gap-1">
							Nivel <ConceptInfo term="nivel-tanque" label="Nivel de llenado" />
						</span>
						<span className="flex items-center gap-1">
							Temperatura <ConceptInfo term="temperatura-producto" label="Temperatura" />
						</span>
						<span className="flex items-center gap-1">
							Gravedad API <ConceptInfo term="api-gravity" label="Gravedad API" />
						</span>
					</div>
					{stationTanks.length === 0 ? (
						<p className="text-muted-foreground py-4 text-center text-[13px]">
							Sin tanques en {stationName}
						</p>
					) : (
						<div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
							{stationTanks.map((tank) => (
								<TankGauge
									key={tank.id}
									tankId={tank.id}
									level={tank.currentLevelM3 ?? 0}
									capacity={tank.capacityM3}
									label={tank.tag}
									temperatureF={tank.temperatureF}
									apiGravity={tank.apiGravity}
								/>
							))}
						</div>
					)}
				</div>
			</InstrumentBezel>

			<InstrumentBezel
				label="Integridad de la estación"
				sublabel={stationName}
				status={integrity.hasReadings ? integrity.status : undefined}
			>
				<div className="p-4">
					{!integrity.hasReadings ? (
						<div className="flex flex-col items-center gap-2 py-6 text-center">
							<p className="text-[13px] font-medium">Sin lecturas catódicas para esta estación</p>
							<p className="text-muted-foreground max-w-xs text-xs">
								{stationName} no tiene lecturas de protección catódica en los datos actuales.
							</p>
						</div>
					) : (
						<div className="flex flex-col gap-4">
							<div className="grid grid-cols-1 gap-4 rounded-lg border p-4 sm:grid-cols-3">
								<div className="flex flex-col gap-1">
									<FieldLabel term="nivel-protegido">Protegidos</FieldLabel>
									<ReadoutStat
										value={kpis.ok}
										secondary={`Potencial ≤ ${formatPotential(CATHODIC_OK, 2)}`}
										status={kpis.ok > 0 ? "OK" : undefined}
									/>
								</div>
								<div className="flex flex-col gap-1">
									<FieldLabel term="nivel-marginal">Marginales</FieldLabel>
									<ReadoutStat
										value={kpis.warning}
										secondary="En advertencia"
										status={kpis.warning > 0 ? "WARNING" : undefined}
									/>
								</div>
								<div className="flex flex-col gap-1">
									<FieldLabel term="nivel-sin-proteccion">Sin protección</FieldLabel>
									<ReadoutStat
										value={kpis.critical}
										secondary={`Potencial > ${formatPotential(CATHODIC_WARN, 2)}`}
										status={kpis.critical > 0 ? "CRITICAL" : undefined}
									/>
								</div>
							</div>

							<p className="text-muted-foreground font-mono text-xs">
								{integrityRows.length} punto(s) catódico(s) distintos en {stationName}
							</p>

							{series.length > 1 && firstPointKey && (
								<div className="flex flex-col gap-2 rounded-lg border p-3">
									<p className="text-muted-foreground text-[13px] tracking-wide uppercase">
										PK {formatKm(integrityRows[0].km)} · historial de potencial
									</p>
									<Sparkline
										series={series}
										width={240}
										height={56}
										label={`Historial de potencial del punto PK ${formatKm(integrityRows[0].km)}`}
									/>
								</div>
							)}

							<ul className="divide-y rounded-lg border">
								{integrityRows.map((row) => (
									<li
										key={row.pointKey}
										className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 font-mono text-xs tabular-nums"
									>
										<span>PK {formatKm(row.km)}</span>
										<span className="flex items-center gap-3">
											<span className={cn("font-medium", LEVEL_TEXT_CLASS[row.level])}>
												{formatPotential(row.latestPotentialV)}
											</span>
											<span className="text-muted-foreground font-sans text-[13px]">
												{levelLabel(row.level, row.latestPotentialV)}
											</span>
										</span>
									</li>
								))}
							</ul>
						</div>
					)}
				</div>
			</InstrumentBezel>
		</div>
	)
}

export default function EquipmentPage() {
	return <EquipmentPageBody />
}
