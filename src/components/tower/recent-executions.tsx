"use client"

import { useRouter } from "next/navigation"
import { useMemo } from "react"

import { Badge } from "@/components/ui/badge"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import type { ExecutionStatus } from "@/lib/domain/types"
import { EXECUTION_STATUS_LABEL, formatDayTime } from "@/lib/labels"
import { useAppStore } from "@/lib/store"
import { selectRecentExecutions } from "@/lib/store/selectors"
import { liveCompletionsUpTo, useTowerLiveStore } from "@/lib/store/tower-live"

const STATUS_VARIANT: Record<ExecutionStatus, "default" | "secondary" | "destructive" | "outline"> =
	{
		IN_PROGRESS: "default",
		COMPLETED: "secondary",
		EXPIRED: "destructive",
		ABANDONED: "outline",
	}

function scoreClassName(score: number | null): string {
	if (score === null) return "text-muted-foreground"
	if (score >= 90) return "text-emerald-600 dark:text-emerald-400"
	if (score >= 60) return "text-amber-600 dark:text-amber-400"
	return "text-red-600 dark:text-red-400"
}

/** Last executions with status and integrity; a row opens its detail. */
export function RecentExecutions({ className }: { className?: string }) {
	const router = useRouter()
	const seededRows = useAppStore(selectRecentExecutions)
	const applied = useTowerLiveStore((s) => s.applied)

	// Live feed overlay: rounds completed during the session settle in place.
	const rows = useMemo(() => {
		const completions = liveCompletionsUpTo(applied)
		if (completions.size === 0) return seededRows
		return seededRows.map((row) => {
			const done = completions.get(row.execution.id)
			if (!done) return row
			return {
				...row,
				execution: {
					...row.execution,
					status: "COMPLETED" as const,
					finishedAt: done.finishedAt,
					integrityScore: done.integrityScore,
				},
			}
		})
	}, [seededRows, applied])

	return (
		<Card className={cn("gap-0 overflow-hidden py-0", className)}>
			<CardHeader className="border-b py-4 [.border-b]:pb-4">
				<CardTitle className="text-sm">Ejecuciones recientes</CardTitle>
				<CardDescription className="text-xs">
					Últimas {rows.length} rondas registradas
				</CardDescription>
			</CardHeader>
			<CardContent className="p-0">
				<Table>
					<TableHeader>
						<TableRow className="hover:bg-transparent">
							<TableHead className="pl-4">Ruta</TableHead>
							<TableHead>Responsable</TableHead>
							<TableHead>Inicio</TableHead>
							<TableHead>Estado</TableHead>
							<TableHead className="pr-4 text-right">Integridad</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{rows.map(({ execution, route, person }) => (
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
								<TableCell className="pl-4 font-medium">{route?.name ?? "—"}</TableCell>
								<TableCell className="text-muted-foreground">{person?.name ?? "—"}</TableCell>
								<TableCell className="text-muted-foreground tabular-nums">
									{formatDayTime(execution.startedAt)}
								</TableCell>
								<TableCell>
									<Badge variant={STATUS_VARIANT[execution.status]}>
										{EXECUTION_STATUS_LABEL[execution.status]}
									</Badge>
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
						))}
					</TableBody>
				</Table>
			</CardContent>
		</Card>
	)
}
