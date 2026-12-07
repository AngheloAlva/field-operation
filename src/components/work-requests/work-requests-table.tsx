"use client"

import Link from "next/link"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table"
import { CreateWorkOrderDialog } from "@/components/work-requests/create-work-order-dialog"
import { WorkOrderLink } from "@/components/work-requests/work-order-link"
import { useOpsStore } from "@/ops/store/worldStore"
import { workOrderForRequest } from "@/integration/work-orders"
import { cn } from "@/lib/utils"
import { nextWorkRequestStatus } from "@/lib/domain/work-requests"
import type { WorkRequestPriority, WorkRequestStatus } from "@/lib/domain/types"
import { formatDayTime, WORK_REQUEST_PRIORITY_LABEL, WORK_REQUEST_STATUS_LABEL } from "@/lib/labels"
import { useAppStore } from "@/lib/store"
import { selectWorkRequestRows } from "@/lib/store/selectors"

const STATUS_CLASS: Record<WorkRequestStatus, string> = {
	NEW: "border-sky-600/30 bg-sky-600/10 text-sky-700 dark:text-sky-400 dark:border-sky-400/30",
	SCHEDULED:
		"border-violet-600/30 bg-violet-600/10 text-violet-700 dark:text-violet-400 dark:border-violet-400/30",
	IN_PROGRESS:
		"border-amber-600/30 bg-amber-600/10 text-amber-700 dark:text-amber-400 dark:border-amber-400/30",
	DONE: "border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 dark:border-emerald-400/30",
}

const PRIORITY_CLASS: Record<WorkRequestPriority, string> = {
	LOW: "text-muted-foreground",
	MEDIUM: "",
	HIGH: "font-medium text-amber-700 dark:text-amber-400",
	URGENT: "font-medium text-red-700 dark:text-red-400",
}

/** Status of a work request as a colored outline chip. */
export function WorkRequestStatusBadge({
	status,
	className,
}: {
	status: WorkRequestStatus
	className?: string
}) {
	return (
		<Badge variant="outline" className={cn(STATUS_CLASS[status], className)}>
			{WORK_REQUEST_STATUS_LABEL[status]}
		</Badge>
	)
}

/**
 * The operational backlog that findings feed (§6.7): every work request with
 * its priority, lifecycle status and a link back to the originating evidence.
 */
export function WorkRequestsTable() {
	const rows = useAppStore(selectWorkRequestRows)
	const advanceWorkRequest = useAppStore((s) => s.advanceWorkRequest)
	const world = useOpsStore((s) => s.world)

	return (
		<Card className="gap-0 overflow-hidden py-0">
			<CardContent className="p-0">
				<Table>
					<TableHeader>
						<TableRow className="hover:bg-transparent">
							<TableHead className="pl-4">Código</TableHead>
							<TableHead>Título</TableHead>
							<TableHead>Prioridad</TableHead>
							<TableHead>Estado</TableHead>
							<TableHead>Responsable</TableHead>
							<TableHead>Origen</TableHead>
							<TableHead>
								<abbr title="Orden de trabajo" className="no-underline">
									OT
								</abbr>
							</TableHead>
							<TableHead>Creada</TableHead>
							<TableHead className="pr-4 text-right">Avanzar</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{rows.length === 0 ? (
							<TableRow>
								<TableCell colSpan={9} className="text-muted-foreground py-10 text-center">
									No hay solicitudes de trabajo registradas.
								</TableCell>
							</TableRow>
						) : (
							rows.map(({ workRequest, finding, execution, assignee }) => {
								const next = nextWorkRequestStatus(workRequest.status)
								return (
									<TableRow key={workRequest.id}>
										<TableCell className="text-muted-foreground pl-4 font-mono text-xs">
											{workRequest.code}
										</TableCell>
										<TableCell className="max-w-[236px]">
											<p className="truncate font-medium">{workRequest.title}</p>
											<p className="text-muted-foreground truncate text-xs">
												{workRequest.description}
											</p>
										</TableCell>
										<TableCell className={PRIORITY_CLASS[workRequest.priority]}>
											{WORK_REQUEST_PRIORITY_LABEL[workRequest.priority]}
										</TableCell>
										<TableCell>
											<WorkRequestStatusBadge status={workRequest.status} />
										</TableCell>
										<TableCell className="text-muted-foreground">
											{assignee?.name ?? "Sin asignar"}
										</TableCell>
										<TableCell>
											{execution ? (
												<Link
													href={`/ejecuciones/${execution.id}`}
													className="text-muted-foreground hover:text-foreground text-xs underline underline-offset-4"
												>
													Hallazgo en {execution.id}
												</Link>
											) : (
												<span className="text-muted-foreground text-xs">—</span>
											)}
										</TableCell>
										<TableCell>
											{world && workOrderForRequest(world, workRequest.id) ? (
												<WorkOrderLink
													workRequestId={workRequest.id}
													className="inline-flex min-h-11 items-center sm:min-h-0"
												/>
											) : finding ? (
												<CreateWorkOrderDialog request={workRequest} finding={finding} />
											) : (
												<span className="text-muted-foreground text-xs">—</span>
											)}
										</TableCell>
										<TableCell className="text-muted-foreground tabular-nums">
											{formatDayTime(workRequest.createdAt)}
										</TableCell>
										<TableCell className="pr-4 text-right">
											{next ? (
												<Button
													variant="outline"
													size="xs"
													onClick={() => advanceWorkRequest(workRequest.id)}
												>
													{WORK_REQUEST_STATUS_LABEL[next]}
												</Button>
											) : (
												<span className="text-muted-foreground text-xs">—</span>
											)}
										</TableCell>
									</TableRow>
								)
							})
						)}
					</TableBody>
				</Table>
			</CardContent>
		</Card>
	)
}
