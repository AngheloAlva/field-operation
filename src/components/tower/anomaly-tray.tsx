"use client"

import Link from "next/link"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { isSevereFlag } from "@/lib/domain/stats"
import { FLAG_TYPE_LABEL, formatDayTime } from "@/lib/labels"
import { useAppStore } from "@/lib/store"
import { selectRecentAnomalies } from "@/lib/store/selectors"

/** «Anomalías del día» tray (§6.1): recent integrity flags in plain Spanish. */
export function AnomalyTray({ className }: { className?: string }) {
	const anomalies = useAppStore(selectRecentAnomalies)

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
						{anomalies.map(({ flag, route, person }) => (
							<li key={flag.id}>
								<Link
									href={`/ejecuciones/${flag.executionId}`}
									className="hover:bg-muted/50 focus-visible:bg-muted/50 block px-4 py-3 outline-none"
								>
									<div className="flex items-baseline gap-2">
										<span
											aria-hidden
											className={cn(
												"size-1.5 shrink-0 translate-y-[-1px] rounded-full",
												isSevereFlag(flag.type) ? "bg-red-500" : "bg-amber-500"
											)}
										/>
										<span className="text-xs font-medium">{FLAG_TYPE_LABEL[flag.type]}</span>
										<span className="text-muted-foreground ml-auto text-[11px] tabular-nums">
											{formatDayTime(flag.createdAt)}
										</span>
									</div>
									<p className="text-muted-foreground mt-1 line-clamp-2 text-[13px] leading-snug">
										{flag.detail}
									</p>
									<p className="text-muted-foreground/80 mt-1 text-[11px]">
										{route?.name ?? "Ruta desconocida"}
										{person ? ` · ${person.name}` : ""}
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
