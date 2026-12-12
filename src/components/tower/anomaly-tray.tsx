"use client"

import Link from "next/link"
import { useMemo } from "react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { HugeiconsIcon } from "@hugeicons/react"
import { Alert02Icon, AlertDiamondIcon } from "@hugeicons/core-free-icons"
import { cn } from "@/lib/utils"
import { isSevereFlag } from "@/lib/domain/stats"
import { FLAG_TYPE_LABEL, formatDayTime } from "@/lib/labels"
import { useAppStore } from "@/lib/store"
import { selectRecentAnomalies, type AnomalyRow } from "@/lib/store/selectors"
import { liveFlagsUpTo, useTowerLiveStore } from "@/lib/store/tower-live"
import { TOUR_START_EXECUTION_ID } from "@/components/tour/tour-store"

function isTourStart(row: AnomalyRow): boolean {
	return row.flag.type === "IMPOSSIBLE_SPEED" && row.flag.executionId === TOUR_START_EXECUTION_ID
}

/** The guided tour's starting anomaly goes first; the rest keep their order. */
function startFirst(rows: AnomalyRow[]): AnomalyRow[] {
	return [...rows.filter(isTourStart), ...rows.filter((row) => !isTourStart(row))]
}

/** «Anomalías del día» tray (§6.1): recent integrity flags in plain Spanish. */
export function AnomalyTray({ className }: { className?: string }) {
	const seededAnomalies = useAppStore(selectRecentAnomalies)
	const executions = useAppStore((s) => s.executions)
	const routes = useAppStore((s) => s.routes)
	const personnel = useAppStore((s) => s.personnel)
	const applied = useTowerLiveStore((s) => s.applied)

	// Live feed overlay: flags raised during the session slide in on top.
	const { anomalies, liveIds } = useMemo(() => {
		const liveFlags = liveFlagsUpTo(applied)
		if (liveFlags.length === 0) {
			return { anomalies: startFirst(seededAnomalies), liveIds: new Set<string>() }
		}
		const liveRows: AnomalyRow[] = liveFlags.map((flag) => {
			const execution = executions.find((e) => e.id === flag.executionId) ?? null
			return {
				flag,
				execution,
				route: execution ? (routes.find((r) => r.id === execution.routeId) ?? null) : null,
				person: execution ? (personnel.find((p) => p.id === execution.assigneeId) ?? null) : null,
			}
		})
		return {
			anomalies: startFirst([...liveRows, ...seededAnomalies]),
			liveIds: new Set(liveFlags.map((f) => f.id)),
		}
	}, [seededAnomalies, applied, executions, routes, personnel])

	return (
		<Card className={cn("flex flex-col gap-0 overflow-hidden py-0", className)}>
			<CardHeader className="shrink-0 border-b py-4 [.border-b]:pb-4">
				<CardTitle className="text-sm">Anomalías del día</CardTitle>
				<CardDescription className="text-xs">
					Banderas de integridad · últimos 7 días
				</CardDescription>
			</CardHeader>
			<CardContent className="min-h-0 flex-1 overflow-y-auto p-0">
				{anomalies.length === 0 ? (
					<p className="text-muted-foreground px-4 py-6 text-sm">
						Sin banderas de integridad recientes.
					</p>
				) : (
					<ul className="divide-y">
						{anomalies.map((row) => {
							const { flag, route, person } = row
							const isStart = isTourStart(row)
							return (
								<li
									key={flag.id}
									className={cn(
										liveIds.has(flag.id) &&
											"motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2 motion-safe:duration-300"
									)}
								>
									<Link
										href={`/ejecuciones/${flag.executionId}`}
										className={cn(
											"hover:bg-muted/50 focus-visible:bg-muted/50 block px-4 py-3 outline-none",
											isStart && "bg-primary/5 ring-primary/40 ring-1 ring-inset"
										)}
									>
										{isStart && (
											<span className="bg-primary text-primary-foreground mb-1.5 inline-block rounded-full px-2 py-0.5 text-[13px] font-medium">
												Empieza aquí
											</span>
										)}
										<div className="flex items-baseline gap-2">
											<HugeiconsIcon
												icon={isSevereFlag(flag.type) ? AlertDiamondIcon : Alert02Icon}
												size={12}
												aria-hidden
												className={
													isSevereFlag(flag.type)
														? "shrink-0 self-center text-red-600 dark:text-red-400"
														: "shrink-0 self-center text-amber-600 dark:text-amber-400"
												}
											/>
											<span className="text-xs font-medium">{FLAG_TYPE_LABEL[flag.type]}</span>
											<span className="text-muted-foreground ml-auto text-[13px] tabular-nums">
												{formatDayTime(flag.createdAt)}
											</span>
										</div>
										<p className="text-muted-foreground mt-1 line-clamp-2 text-[13px] leading-snug">
											{flag.detail}
										</p>
										<p className="text-muted-foreground/80 mt-1 text-[13px]">
											{route?.name ?? "Ruta desconocida"}
											{person ? ` · ${person.name}` : ""}
										</p>
									</Link>
								</li>
							)
						})}
					</ul>
				)}
			</CardContent>
		</Card>
	)
}
