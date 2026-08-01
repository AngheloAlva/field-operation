"use client"

import { useRouter } from "next/navigation"
import { useMemo, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table"
import { VerdictBadge } from "@/components/executions/verdict-badge"
import { cn } from "@/lib/utils"
import type { ExecutionStatus, Verdict } from "@/lib/domain/types"
import { EXECUTION_STATUS_LABEL, formatDayTime, VERDICT_LABEL } from "@/lib/labels"
import { useAppStore } from "@/lib/store"
import { selectExecutionList } from "@/lib/store/selectors"

const STATUS_VARIANT: Record<ExecutionStatus, "default" | "secondary" | "destructive" | "outline"> =
	{
		IN_PROGRESS: "default",
		COMPLETED: "secondary",
		EXPIRED: "destructive",
		ABANDONED: "outline",
	}

const ALL = "all"
const MAX_ROWS = 120

const STATUS_OPTIONS = Object.keys(EXECUTION_STATUS_LABEL) as ExecutionStatus[]
const VERDICT_OPTIONS = Object.keys(VERDICT_LABEL) as Verdict[]

function scoreClassName(score: number | null): string {
	if (score === null) return "text-muted-foreground"
	if (score >= 90) return "text-emerald-600 dark:text-emerald-400"
	if (score >= 60) return "text-amber-600 dark:text-amber-400"
	return "text-red-600 dark:text-red-400"
}

function FilterSelect({
	value,
	onChange,
	allLabel,
	options,
}: {
	value: string
	onChange: (value: string) => void
	allLabel: string
	options: Array<{ value: string; label: string }>
}) {
	return (
		<Select
			value={value}
			onValueChange={(next) => onChange(next ?? ALL)}
			items={[{ value: ALL, label: allLabel }, ...options]}
		>
			<SelectTrigger size="sm" className="w-full sm:w-44">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value={ALL}>{allLabel}</SelectItem>
				{options.map((option) => (
					<SelectItem key={option.value} value={option.value}>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
}

/** Filterable table of every recorded execution; a row opens its detail. */
export function ExecutionsTable({
	initialRouteId,
	initialPersonId,
}: {
	/** Pre-applied filters, e.g. from the integrity panel links. */
	initialRouteId?: string
	initialPersonId?: string
}) {
	const router = useRouter()
	const rows = useAppStore(selectExecutionList)

	const [routeId, setRouteId] = useState(initialRouteId ?? ALL)
	const [personId, setPersonId] = useState(initialPersonId ?? ALL)
	const [status, setStatus] = useState(ALL)
	const [verdict, setVerdict] = useState(ALL)

	const routeOptions = useMemo(() => {
		const seen = new Map<string, string>()
		for (const row of rows) if (row.route) seen.set(row.route.id, row.route.name)
		return [...seen].map(([value, label]) => ({ value, label }))
	}, [rows])

	const personOptions = useMemo(() => {
		const seen = new Map<string, string>()
		for (const row of rows) if (row.person) seen.set(row.person.id, row.person.name)
		return [...seen].map(([value, label]) => ({ value, label }))
	}, [rows])

	const filtered = useMemo(
		() =>
			rows.filter(
				(row) =>
					(routeId === ALL || row.execution.routeId === routeId) &&
					(personId === ALL || row.execution.assigneeId === personId) &&
					(status === ALL || row.execution.status === status) &&
					(verdict === ALL || row.worstVerdict === verdict)
			),
		[rows, routeId, personId, status, verdict]
	)

	const visible = filtered.slice(0, MAX_ROWS)

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center gap-2">
				<FilterSelect
					value={routeId}
					onChange={setRouteId}
					allLabel="Todas las rutas"
					options={routeOptions}
				/>
				<FilterSelect
					value={personId}
					onChange={setPersonId}
					allLabel="Todo el personal"
					options={personOptions}
				/>
				<FilterSelect
					value={status}
					onChange={setStatus}
					allLabel="Todos los estados"
					options={STATUS_OPTIONS.map((s) => ({ value: s, label: EXECUTION_STATUS_LABEL[s] }))}
				/>
				<FilterSelect
					value={verdict}
					onChange={setVerdict}
					allLabel="Todos los veredictos"
					options={VERDICT_OPTIONS.map((v) => ({ value: v, label: VERDICT_LABEL[v] }))}
				/>
				<p className="text-muted-foreground ml-auto text-xs tabular-nums">
					{visible.length < filtered.length
						? `Mostrando ${visible.length} de ${filtered.length} ejecuciones`
						: `${filtered.length} ejecuciones`}
				</p>
			</div>

			<Card className="gap-0 overflow-hidden py-0">
				<CardContent className="p-0">
					<Table>
						<TableHeader>
							<TableRow className="hover:bg-transparent">
								<TableHead className="pl-4">Inicio</TableHead>
								<TableHead>Ruta</TableHead>
								<TableHead>Responsable</TableHead>
								<TableHead>Estado</TableHead>
								<TableHead>Veredicto</TableHead>
								<TableHead className="text-right">Banderas</TableHead>
								<TableHead className="pr-4 text-right">Integridad</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{visible.length === 0 ? (
								<TableRow>
									<TableCell colSpan={7} className="text-muted-foreground py-10 text-center">
										Ninguna ejecución coincide con los filtros seleccionados.
									</TableCell>
								</TableRow>
							) : (
								visible.map(({ execution, route, person, flagCount, worstVerdict }) => (
									<TableRow
										key={execution.id}
										role="link"
										tabIndex={0}
										aria-label={`Abrir detalle de ${route?.name ?? execution.id}`}
										className="cursor-pointer"
										onClick={() => router.push(`/ejecuciones/${execution.id}`)}
										onKeyDown={(e) => {
											if (e.key === "Enter") router.push(`/ejecuciones/${execution.id}`)
										}}
									>
										<TableCell className="text-muted-foreground pl-4 tabular-nums">
											{formatDayTime(execution.startedAt)}
										</TableCell>
										<TableCell className="font-medium">{route?.name ?? "—"}</TableCell>
										<TableCell className="text-muted-foreground">{person?.name ?? "—"}</TableCell>
										<TableCell>
											<Badge variant={STATUS_VARIANT[execution.status]}>
												{EXECUTION_STATUS_LABEL[execution.status]}
											</Badge>
										</TableCell>
										<TableCell>
											{worstVerdict ? (
												<VerdictBadge verdict={worstVerdict} />
											) : (
												<span className="text-muted-foreground">—</span>
											)}
										</TableCell>
										<TableCell
											className={cn(
												"text-right tabular-nums",
												flagCount > 0
													? "font-medium text-amber-600 dark:text-amber-400"
													: "text-muted-foreground"
											)}
										>
											{flagCount > 0 ? flagCount : "—"}
										</TableCell>
										<TableCell
											className={cn(
												"pr-4 text-right font-medium tabular-nums",
												scoreClassName(execution.integrityScore)
											)}
										>
											{execution.integrityScore ?? "—"}
										</TableCell>
									</TableRow>
								))
							)}
						</TableBody>
					</Table>
				</CardContent>
			</Card>
		</div>
	)
}
