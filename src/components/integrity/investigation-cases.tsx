"use client"

import Link from "next/link"

import { Badge } from "@/components/ui/badge"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { explainFlag } from "@/lib/domain/explain"
import { formatDayTime } from "@/lib/labels"
import { useAppStore } from "@/lib/store"
import { selectInvestigationCases } from "@/lib/store/selectors"

/**
 * Executions carrying fraud-grade flags — the cases worth a supervisor's
 * time, each opening its execution detail with the full evidence (§6.3).
 */
export function InvestigationCases({ className }: { className?: string }) {
	const cases = useAppStore(selectInvestigationCases)

	return (
		<Card className={cn("gap-0 py-0", className)}>
			<CardHeader className="border-b py-4 [.border-b]:pb-4">
				<CardTitle className="text-sm">Casos para investigar</CardTitle>
				<CardDescription className="text-xs">
					Rondas con indicios de fraude · la evidencia completa está en el detalle
				</CardDescription>
			</CardHeader>
			<CardContent className="p-0">
				{cases.length === 0 ? (
					<p className="text-muted-foreground px-4 py-6 text-sm">
						Ninguna ronda presenta indicios de fraude en el período.
					</p>
				) : (
					<ul className="divide-y">
						{cases.map(({ execution, route, person, severeFlags }) => (
							<li key={execution.id}>
								<Link
									href={`/ejecuciones/${execution.id}`}
									className="hover:bg-muted/50 focus-visible:bg-muted/50 block px-4 py-3 outline-none"
								>
									<div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
										<span className="text-xs font-medium">{route?.name ?? "Ruta desconocida"}</span>
										<span className="text-muted-foreground text-[11px]">
											{person?.name ?? "—"}
										</span>
										<span className="text-muted-foreground ml-auto text-[11px] tabular-nums">
											{formatDayTime(execution.startedAt)}
										</span>
									</div>
									<div className="mt-1.5 flex flex-wrap items-center gap-1.5">
										{severeFlags.map((flag) => (
											<Badge
												key={flag.id}
												variant="outline"
												className="border-red-600/30 bg-red-600/10 text-red-700 dark:border-red-400/30 dark:text-red-400"
											>
												{explainFlag(flag).title}
											</Badge>
										))}
										{execution.integrityScore !== null ? (
											<span className="text-muted-foreground ml-auto text-[11px] tabular-nums">
												Integridad{" "}
												<span className="font-medium text-red-600 dark:text-red-400">
													{execution.integrityScore}
												</span>
												/100
											</span>
										) : null}
									</div>
									<p className="text-muted-foreground mt-1.5 line-clamp-2 text-[13px] leading-snug">
										{severeFlags[0] ? explainFlag(severeFlags[0]).evidence : null}
									</p>
								</Link>
							</li>
						))}
					</ul>
				)}
			</CardContent>
		</Card>
	)
}
