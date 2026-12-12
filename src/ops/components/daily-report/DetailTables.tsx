/**
 * The tabular blocks of the report: works done, people on site, consumables
 * and observations.
 */

import Link from "next/link"

import { formatDay } from "@/lib/labels"
import {
	MAINTENANCE_TYPE_LABELS,
	WORK_ORDER_STATUS_LABELS,
	labelOf,
} from "@/ops/components/maintenance/labels"
import { StatusBadge, type StatusBadgeVariant } from "@/ops/components/ui/StatusBadge"
import { formatDuration, formatNumber, formatTime } from "@/ops/lib/daily-report/format"
import type {
	ReportMaterial,
	ReportObservation,
	ReportVisit,
	ReportWork,
} from "@/ops/lib/daily-report/types"
import { ReportBlock, TABLE } from "./parts"

/** Link to a work order in Mantenimiento, opened on its row. */
export function workOrderHref(otNumber: string): string {
	return `/mantenimiento?tab=ordenes&ot=${encodeURIComponent(otNumber)}`
}

const STATUS_VARIANT: Record<string, StatusBadgeVariant> = {
	PLANNED: "planned",
	IN_PROGRESS: "in_progress",
	ON_HOLD: "on_hold",
	COMPLETED: "completed",
	CANCELLED: "cancelled",
}

interface WorksTableProps {
	works: readonly ReportWork[]
	/** Current status per work order id, when Mantenimiento changed it in this session. */
	statusOverrides?: Record<string, string>
	openWorkOrders: number
}

export function WorksTable({ works, statusOverrides = {}, openWorkOrders }: WorksTableProps) {
	return (
		<ReportBlock
			id="bloque-trabajos"
			label="Trabajos ejecutados"
			sublabel={`${works.length} en el día · ${openWorkOrders} órdenes abiertas`}
		>
			<table className={TABLE.table}>
				<thead className={TABLE.head}>
					<tr>
						<th scope="col" className={TABLE.th}>
							N.º de OT
						</th>
						<th scope="col" className={TABLE.th}>
							Área
						</th>
						<th scope="col" className={TABLE.th}>
							Empresa
						</th>
						<th scope="col" className={TABLE.th}>
							Descripción
						</th>
						<th scope="col" className={TABLE.th}>
							Estado
						</th>
					</tr>
				</thead>
				<tbody className={TABLE.body}>
					{works.map((work) => {
						const status = statusOverrides[work.workOrderId] ?? work.status
						return (
							<tr key={work.workOrderId} className={TABLE.row}>
								<td data-label="N.º de OT" className={TABLE.cell}>
									<Link
										href={workOrderHref(work.otNumber)}
										className="text-primary font-mono text-[13px] font-medium whitespace-nowrap underline-offset-4 hover:underline"
									>
										{work.otNumber}
									</Link>
								</td>
								<td data-label="Área" className={`${TABLE.cell} whitespace-nowrap`}>
									{work.area}
								</td>
								<td data-label="Empresa" className={TABLE.cell}>
									{work.company}
								</td>
								<td data-label="Descripción" className={TABLE.cell}>
									<span className="max-md:block">{work.description}</span>
									<span className="text-muted-foreground block text-xs">
										{labelOf(MAINTENANCE_TYPE_LABELS, work.type)}
										{work.note ? ` · ${work.note}` : ""}
									</span>
								</td>
								<td data-label="Estado" className={TABLE.cell}>
									<StatusBadge
										variant={STATUS_VARIANT[status] ?? "planned"}
										label={labelOf(WORK_ORDER_STATUS_LABELS, status)}
										className="whitespace-nowrap"
									/>
								</td>
							</tr>
						)
					})}
				</tbody>
			</table>
		</ReportBlock>
	)
}

interface VisitsTableProps {
	visits: readonly ReportVisit[]
	externalPeople: number
}

export function VisitsTable({ visits, externalPeople }: VisitsTableProps) {
	return (
		<ReportBlock
			id="bloque-personal"
			label="Personal en planta"
			sublabel={`${visits.length} ${visits.length === 1 ? "ingreso" : "ingresos"}`}
		>
			<p className="border-b px-4 py-3 text-sm">
				<span className="text-2xl font-semibold tabular-nums">{externalPeople}</span>{" "}
				<span className="text-muted-foreground">
					{externalPeople === 1
						? "persona externa ingresó en el día"
						: "personas externas ingresaron en el día"}
				</span>
			</p>
			{visits.length > 0 && (
				<table className={TABLE.table}>
					<thead className={TABLE.head}>
						<tr>
							<th scope="col" className={TABLE.th}>
								Empresa o persona
							</th>
							<th scope="col" className={TABLE.th}>
								Motivo
							</th>
							<th scope="col" className={TABLE.th}>
								Personas
							</th>
							<th scope="col" className={TABLE.th}>
								Ingreso
							</th>
							<th scope="col" className={TABLE.th}>
								Retiro
							</th>
							<th scope="col" className={TABLE.th}>
								Permanencia
							</th>
						</tr>
					</thead>
					<tbody className={TABLE.body}>
						{visits.map((visit) => (
							<tr key={visit.id} className={TABLE.row}>
								<td data-label="Empresa o persona" className={`${TABLE.cell} font-medium`}>
									{visit.who}
								</td>
								<td data-label="Motivo" className={TABLE.cell}>
									{visit.reason}
								</td>
								<td data-label="Personas" className={`${TABLE.cell} tabular-nums`}>
									{visit.people}
								</td>
								<td data-label="Ingreso" className={`${TABLE.cell} font-mono tabular-nums`}>
									{formatTime(visit.inAt)}
								</td>
								<td data-label="Retiro" className={`${TABLE.cell} font-mono tabular-nums`}>
									{visit.outAt ? (
										formatTime(visit.outAt)
									) : (
										<span className="text-primary font-sans font-medium">En planta al cierre</span>
									)}
								</td>
								<td data-label="Permanencia" className={`${TABLE.cell} tabular-nums`}>
									{formatDuration(visit.stayMin)}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</ReportBlock>
	)
}

export function MaterialsTable({ materials }: { materials: readonly ReportMaterial[] }) {
	return (
		<ReportBlock id="bloque-materiales" label="Materiales de consumo">
			<table className={TABLE.table}>
				<thead className={TABLE.head}>
					<tr>
						<th scope="col" className={TABLE.th}>
							Ítem
						</th>
						<th scope="col" className={`${TABLE.th} md:text-right`}>
							Consumo del día
						</th>
						<th scope="col" className={`${TABLE.th} md:text-right`}>
							Stock restante
						</th>
					</tr>
				</thead>
				<tbody className={TABLE.body}>
					{materials.map((material) => (
						<tr key={material.item} className={TABLE.row}>
							<td data-label="Ítem" className={`${TABLE.cell} font-medium`}>
								{material.item}
							</td>
							<td
								data-label="Consumo del día"
								className={`${TABLE.cell} tabular-nums md:text-right`}
							>
								{formatNumber(material.consumed)} {material.unit}
							</td>
							<td
								data-label="Stock restante"
								className={`${TABLE.cell} tabular-nums md:text-right`}
							>
								<span className={material.low ? "text-ops-warning font-medium" : undefined}>
									{formatNumber(material.remaining)} {material.unit}
								</span>
								{material.low && <span className="text-ops-warning text-xs"> · stock bajo</span>}
								{material.received > 0 && (
									<span className="text-muted-foreground block text-xs">
										Ingresaron {formatNumber(material.received)} {material.unit}
									</span>
								)}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</ReportBlock>
	)
}

function observationAge(observation: ReportObservation): string {
	if (!observation.open)
		return `Cerrada el ${formatDay(observation.closedOn ?? observation.raisedOn)}`
	if (observation.raisedToday) return "Levantada en este informe"
	return observation.daysOpen === 1 ? "1 día abierta" : `${observation.daysOpen} días abierta`
}

export function ObservationsList({ observations }: { observations: readonly ReportObservation[] }) {
	const open = observations.filter((o) => o.open).length
	return (
		<ReportBlock
			id="bloque-observaciones"
			label="Observaciones"
			sublabel={open === 1 ? "1 abierta" : `${open} abiertas`}
		>
			{observations.length === 0 ? (
				<p className="text-muted-foreground px-4 py-4 text-sm">Sin observaciones vigentes</p>
			) : (
				<ul className="divide-y">
					{observations.map((observation) => (
						<li key={observation.id} className="flex flex-col gap-1.5 px-4 py-3">
							<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
								<StatusBadge
									variant={observation.open ? "warning" : "completed"}
									label={observation.open ? "Abierta" : "Cerrada"}
								/>
								<span className="font-mono text-[13px] font-medium">{observation.id}</span>
								<span className="text-muted-foreground text-xs">{observation.area}</span>
							</div>
							<p className="text-sm">{observation.text}</p>
							<p className="text-muted-foreground text-xs tabular-nums">
								Levantada el {formatDay(observation.raisedOn)} · {observationAge(observation)}
							</p>
						</li>
					))}
				</ul>
			)}
		</ReportBlock>
	)
}
