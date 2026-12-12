"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { HugeiconsIcon } from "@hugeicons/react"
import { Alert02Icon, AlertDiamondIcon } from "@hugeicons/core-free-icons"
import { cn } from "@/lib/utils"
import { FLAG_EXPLANATIONS } from "@/lib/domain/explain"
import { FLAG_TYPE_LABEL } from "@/lib/labels"
import { useAppStore } from "@/lib/store"
import { selectFlagBreakdown } from "@/lib/store/selectors"

/**
 * Flag totals per type with their plain-language reading (§6.3). Doubles as
 * the table view of the chart data: every count is visible as text.
 */
export function FlagBreakdown({ className }: { className?: string }) {
	const rows = useAppStore(selectFlagBreakdown)
	const max = rows.length > 0 ? rows[0].count : 0

	return (
		<Card className={cn("gap-0 py-0", className)}>
			<CardHeader className="border-b py-4 [.border-b]:pb-4">
				<CardTitle className="text-sm">Banderas por tipo</CardTitle>
				<CardDescription className="text-xs">
					Qué señala cada bandera, en lenguaje claro · todo el período
				</CardDescription>
			</CardHeader>
			<CardContent className="p-0">
				{rows.length === 0 ? (
					<p className="text-muted-foreground px-4 py-6 text-sm">
						Sin banderas de integridad en el período.
					</p>
				) : (
					<ul className="divide-y">
						{rows.map((row) => (
							<li key={row.type} className="px-4 py-3">
								<div className="flex items-baseline gap-2">
									<HugeiconsIcon
										icon={row.severe ? AlertDiamondIcon : Alert02Icon}
										size={12}
										aria-hidden
										className={
											row.severe
												? "shrink-0 self-center text-red-600 dark:text-red-400"
												: "shrink-0 self-center text-amber-600 dark:text-amber-400"
										}
									/>
									<span className="text-xs font-medium">{FLAG_EXPLANATIONS[row.type].title}</span>
									<span className="text-muted-foreground ml-auto text-xs tabular-nums">
										{row.count} · {Math.round(row.share * 100)}%
									</span>
								</div>
								<p className="text-muted-foreground mt-1 text-[13px]">
									{FLAG_TYPE_LABEL[row.type]}
								</p>
								<div className="bg-muted mt-2 h-1 overflow-hidden rounded-full">
									<div
										className={cn(
											"h-full rounded-full",
											row.severe ? "bg-red-500/80" : "bg-amber-500/80"
										)}
										style={{ width: `${max > 0 ? (row.count / max) * 100 : 0}%` }}
									/>
								</div>
							</li>
						))}
					</ul>
				)}
			</CardContent>
		</Card>
	)
}
