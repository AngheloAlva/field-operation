"use client"

/**
 * WorkOrderList — work orders with session overrides, transitions and progress.
 *
 * - Effective status = override first, then seed.
 * - Progress is clamped to 0 for PLANNED / CANCELLED and 100 for COMPLETED.
 * - Status filter chips (multi-select).
 * - Transition buttons follow the legal work-order state machine; they call
 *   maintenanceStore.transitionWorkOrder (the store validates legality).
 * - Sorted: open first (PLANNED/IN_PROGRESS/ON_HOLD), then COMPLETED, then
 *   CANCELLED; within each group by priority (URGENT > HIGH > MEDIUM > LOW).
 */

import Link from "next/link"
import { useCallback, useEffect, useMemo, useState } from "react"
import type { PipelineWorld, WorkOrder } from "@/ops/lib/domain"
import { WorkOrderStatus, WorkOrderPriority, MaintenanceType } from "@/ops/lib/domain"
import { useMaintenanceStore } from "@/ops/store/maintenanceStore"
import { StatusBadge } from "@/ops/components/ui/StatusBadge"
import type { StatusBadgeVariant } from "@/ops/components/ui/StatusBadge"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { ConceptInfo } from "@/ops/components/shared/ConceptInfo"
import { cn } from "@/ops/lib/cn"
import { PATRULLAJE_HABILITADO } from "@/lib/features"
import {
	MAINTENANCE_TYPE_LABELS,
	PRIORITY_LABELS,
	WORK_ORDER_STATUS_LABELS,
	labelOf,
} from "./labels"

const STATUS_CHIPS: Array<{ status: string; variant: StatusBadgeVariant }> = [
	{ status: WorkOrderStatus.PLANNED, variant: "planned" },
	{ status: WorkOrderStatus.IN_PROGRESS, variant: "in_progress" },
	{ status: WorkOrderStatus.ON_HOLD, variant: "on_hold" },
	{ status: WorkOrderStatus.COMPLETED, variant: "completed" },
	{ status: WorkOrderStatus.CANCELLED, variant: "cancelled" },
]

interface TransitionDef {
	to: string
	label: string
}

const TRANSITION_BUTTONS: Record<string, TransitionDef[]> = {
	[WorkOrderStatus.PLANNED]: [
		{ to: WorkOrderStatus.IN_PROGRESS, label: "Iniciar" },
		{ to: WorkOrderStatus.CANCELLED, label: "Cancelar" },
	],
	[WorkOrderStatus.IN_PROGRESS]: [
		{ to: WorkOrderStatus.COMPLETED, label: "Completar" },
		{ to: WorkOrderStatus.ON_HOLD, label: "Poner en espera" },
		{ to: WorkOrderStatus.CANCELLED, label: "Cancelar" },
	],
	[WorkOrderStatus.ON_HOLD]: [{ to: WorkOrderStatus.IN_PROGRESS, label: "Reanudar" }],
	[WorkOrderStatus.COMPLETED]: [],
	[WorkOrderStatus.CANCELLED]: [],
}

function statusToVariant(status: string): StatusBadgeVariant {
	return STATUS_CHIPS.find((chip) => chip.status === status)?.variant ?? "ok"
}

const PRIORITY_ORDER: Record<string, number> = { URGENT: 4, HIGH: 3, MEDIUM: 2, LOW: 1 }

function priorityToVariant(priority: string): StatusBadgeVariant {
	switch (priority) {
		case WorkOrderPriority.URGENT:
			return "overdue"
		case WorkOrderPriority.HIGH:
			return "upcoming"
		case WorkOrderPriority.MEDIUM:
			return "warning"
		default:
			return "ok"
	}
}

const TYPE_TERM_IDS: Record<string, string> = {
	[MaintenanceType.PREVENTIVE]: "mantenimiento-preventivo",
	[MaintenanceType.CORRECTIVE]: "mantenimiento-correctivo",
	[MaintenanceType.PREDICTIVE]: "mantenimiento-predictivo",
}

const STATUS_GROUP: Record<string, number> = {
	[WorkOrderStatus.PLANNED]: 0,
	[WorkOrderStatus.IN_PROGRESS]: 0,
	[WorkOrderStatus.ON_HOLD]: 0,
	[WorkOrderStatus.COMPLETED]: 1,
	[WorkOrderStatus.CANCELLED]: 2,
}

function sortWorkOrders(wos: WorkOrder[], effective: Record<string, string>): WorkOrder[] {
	return [...wos].sort((a, b) => {
		const groupDiff =
			(STATUS_GROUP[effective[a.id] ?? a.status] ?? 3) -
			(STATUS_GROUP[effective[b.id] ?? b.status] ?? 3)
		if (groupDiff !== 0) return groupDiff
		return (PRIORITY_ORDER[b.priority] ?? 0) - (PRIORITY_ORDER[a.priority] ?? 0)
	})
}

interface WorkOrderListProps {
	world: PipelineWorld
	/** OT number to bring into view and mark, e.g. when arriving from the daily report. */
	highlightOt?: string | null
}

export function WorkOrderList({ world, highlightOt = null }: WorkOrderListProps) {
	const overrides = useMaintenanceStore((s) => s.overrides)
	const transitionWorkOrder = useMaintenanceStore((s) => s.transitionWorkOrder)

	const [activeFilters, setActiveFilters] = useState<string[]>([])

	useEffect(() => {
		if (!highlightOt) return
		document.getElementById(`ot-${highlightOt}`)?.scrollIntoView?.({ block: "center" })
	}, [highlightOt])

	function toggleFilter(status: string) {
		setActiveFilters((prev) =>
			prev.includes(status) ? prev.filter((s) => s !== status) : [...prev, status]
		)
	}

	const effectiveStatuses = useMemo(() => {
		const map: Record<string, string> = {}
		for (const wo of world.workOrders) {
			map[wo.id] = overrides.workOrderStatuses[wo.id] ?? wo.status
		}
		return map
	}, [world.workOrders, overrides.workOrderStatuses])

	const sortedWorkOrders = useMemo(
		() => sortWorkOrders(world.workOrders, effectiveStatuses),
		[world.workOrders, effectiveStatuses]
	)

	const filteredWorkOrders = useMemo(() => {
		if (activeFilters.length === 0) return sortedWorkOrders
		return sortedWorkOrders.filter((wo) =>
			activeFilters.includes(effectiveStatuses[wo.id] ?? wo.status)
		)
	}, [sortedWorkOrders, activeFilters, effectiveStatuses])

	const handleTransition = useCallback(
		(wo: WorkOrder, toStatus: string) => {
			transitionWorkOrder(world.workOrders, wo.id, toStatus as WorkOrder["status"])
		},
		[transitionWorkOrder, world.workOrders]
	)

	return (
		<InstrumentBezel
			label="Órdenes de trabajo"
			sublabel={`${filteredWorkOrders.length} ${filteredWorkOrders.length === 1 ? "orden" : "órdenes"}`}
		>
			<div className="flex flex-col">
				<div className="flex flex-wrap gap-2 border-b px-4 py-3">
					{STATUS_CHIPS.map(({ status, variant }) => (
						<button
							key={status}
							type="button"
							onClick={() => toggleFilter(status)}
							aria-pressed={activeFilters.includes(status)}
							className={cn(
								"focus-visible:ring-primary inline-flex min-h-11 items-center rounded-full transition-opacity focus-visible:ring-2 focus-visible:outline-none sm:min-h-9",
								activeFilters.includes(status) ? "opacity-100" : "opacity-50"
							)}
						>
							<StatusBadge variant={variant} label={labelOf(WORK_ORDER_STATUS_LABELS, status)} />
						</button>
					))}
					{activeFilters.length > 0 && (
						<button
							type="button"
							onClick={() => setActiveFilters([])}
							className="text-muted-foreground hover:text-foreground min-h-11 px-2 text-[13px] font-medium tracking-wide uppercase sm:min-h-9"
						>
							Todos
						</button>
					)}
				</div>

				<ul className="divide-y">
					{filteredWorkOrders.length === 0 && (
						<li className="text-muted-foreground px-4 py-8 text-center text-sm">
							Sin órdenes de trabajo para los filtros seleccionados
						</li>
					)}
					{filteredWorkOrders.map((wo) => {
						const effectiveStatus = effectiveStatuses[wo.id] ?? wo.status
						const transitions = TRANSITION_BUTTONS[effectiveStatus] ?? []

						const displayProgress =
							effectiveStatus === WorkOrderStatus.PLANNED ||
							effectiveStatus === WorkOrderStatus.CANCELLED
								? 0
								: effectiveStatus === WorkOrderStatus.COMPLETED
									? 100
									: wo.progress

						return (
							<li
								key={wo.id}
								id={`ot-${wo.otNumber}`}
								aria-current={wo.otNumber === highlightOt ? "true" : undefined}
								className={cn(
									"hover:bg-muted/40 flex scroll-mt-20 flex-col gap-3 px-4 py-4",
									wo.otNumber === highlightOt && "bg-primary/5 ring-primary/40 ring-1 ring-inset"
								)}
							>
								<div className="flex flex-wrap items-start justify-between gap-2">
									<div className="flex min-w-0 flex-col gap-1">
										<span className="text-muted-foreground font-mono text-[13px] font-medium tracking-wide tabular-nums">
											{wo.otNumber}
										</span>
										<span className="text-foreground text-[15px] leading-snug font-medium">
											{wo.description}
										</span>
										<span className="flex items-center gap-1">
											<span className="text-muted-foreground text-[13px]">
												{labelOf(MAINTENANCE_TYPE_LABELS, wo.type)}
											</span>
											{TYPE_TERM_IDS[wo.type] && (
												<ConceptInfo
													term={TYPE_TERM_IDS[wo.type]}
													label={labelOf(MAINTENANCE_TYPE_LABELS, wo.type)}
												/>
											)}
										</span>
										{PATRULLAJE_HABILITADO && wo.origin && (
											<span className="text-muted-foreground text-[13px]">
												Origen: hallazgo de ronda{" "}
												<Link
													href={`/ejecuciones/${wo.origin.executionId}`}
													className="hover:text-foreground underline underline-offset-4"
												>
													{wo.origin.executionId}
												</Link>{" "}
												·{" "}
												<Link
													href="/solicitudes"
													className="hover:text-foreground font-mono underline underline-offset-4"
												>
													{wo.origin.workRequestCode}
												</Link>
											</span>
										)}
									</div>
									<div className="flex flex-wrap items-center gap-2">
										<StatusBadge
											variant={statusToVariant(effectiveStatus)}
											label={labelOf(WORK_ORDER_STATUS_LABELS, effectiveStatus)}
										/>
										<StatusBadge
											variant={priorityToVariant(wo.priority)}
											label={`Prioridad ${labelOf(PRIORITY_LABELS, wo.priority).toLowerCase()}`}
										/>
									</div>
								</div>

								<div className="flex items-center gap-3">
									<div className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full">
										<div
											className={cn(
												"h-full motion-safe:transition-all motion-safe:duration-300",
												displayProgress >= 100
													? "bg-ops-ok"
													: displayProgress > 0
														? "bg-primary"
														: "bg-muted-foreground/30"
											)}
											style={{ width: `${displayProgress}%` }}
											role="progressbar"
											aria-valuenow={displayProgress}
											aria-valuemin={0}
											aria-valuemax={100}
											aria-label={`Avance de ${wo.otNumber}: ${displayProgress}%`}
										/>
									</div>
									<span className="text-muted-foreground w-10 text-right font-mono text-[13px] tabular-nums">
										{displayProgress}%
									</span>
								</div>

								{transitions.length > 0 && (
									<div className="flex flex-wrap gap-2">
										{transitions.map((t) => (
											<button
												key={t.to}
												type="button"
												onClick={() => handleTransition(wo, t.to)}
												className={cn(
													"bg-card text-foreground/80 inline-flex min-h-11 items-center rounded-md border px-3.5 text-[13px] font-medium",
													"hover:border-primary hover:text-foreground transition-colors",
													"focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none"
												)}
											>
												{t.label}
											</button>
										))}
									</div>
								)}
							</li>
						)
					})}
				</ul>
			</div>
		</InstrumentBezel>
	)
}
