"use client"

/**
 * «Requiere atención»: what left the ordinary during the day, derived from
 * the report's data. Each item jumps to its detail further down.
 */

import { StatusIcon, StatusKind } from "@/ops/components/shared/StatusIcon"
import { AttentionLevel, type AttentionItem } from "@/ops/lib/daily-report/types"
import { ReportBlock } from "./parts"

interface AttentionListProps {
	items: readonly AttentionItem[]
	/** Called with the anchor id; the page clears filters and scrolls to it. */
	onNavigate: (anchor: string) => void
}

export function AttentionList({ items, onNavigate }: AttentionListProps) {
	return (
		<ReportBlock
			id="bloque-atencion"
			label="Requiere atención"
			sublabel={
				items.length > 0 ? `${items.length} ${items.length === 1 ? "punto" : "puntos"}` : undefined
			}
		>
			{items.length === 0 ? (
				<p className="flex items-center gap-2 px-4 py-4 text-sm">
					<StatusIcon status={StatusKind.OK} size={16} decorative />
					Sin novedades que requieran atención
				</p>
			) : (
				<ul className="divide-y">
					{items.map((item) => (
						<li key={item.id}>
							<a
								href={`#${item.anchor}`}
								onClick={(event) => {
									event.preventDefault()
									onNavigate(item.anchor)
								}}
								className="hover:bg-muted/40 focus-visible:ring-primary flex min-h-11 items-start gap-3 px-4 py-3 transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
							>
								<StatusIcon
									status={
										item.level === AttentionLevel.CRITICAL
											? StatusKind.CRITICAL
											: StatusKind.WARNING
									}
									size={16}
									className="mt-0.5 shrink-0"
								/>
								<span className="grid min-w-0 gap-0.5">
									<span className="text-sm font-medium">{item.title}</span>
									<span className="text-muted-foreground text-xs">{item.detail}</span>
								</span>
								<span className="text-primary ml-auto shrink-0 self-center text-xs font-medium max-sm:hidden">
									Ver detalle ↓
								</span>
							</a>
						</li>
					))}
				</ul>
			)}
		</ReportBlock>
	)
}
