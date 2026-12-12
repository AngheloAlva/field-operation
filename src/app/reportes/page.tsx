/**
 * Reportes index: one card per built report page, in catalog order.
 */

import Link from "next/link"
import { DEMO_TODAY } from "@/lib/seed/random"
import { formatDate } from "@/ops/components/cathodic/labels"
import { DAILY_REPORT_CARD, REPORT_CARDS } from "@/ops/components/reports/reportCatalog"

export default function ReportesPage() {
	return (
		<div className="gap-page flex flex-col">
			<header className="px-1">
				<h1 className="text-base font-semibold">Reportes</h1>
				<p className="text-muted-foreground max-w-2xl text-xs">
					Los reportes del cierre mensual, al día: cada página se alimenta de la serie mensual del
					sistema, sin esperar la consolidación de fin de mes · datos al {formatDate(DEMO_TODAY)}
				</p>
			</header>

			<nav aria-label="Páginas de reporte">
				<ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
					{[DAILY_REPORT_CARD, ...REPORT_CARDS].map((card) => (
						<li
							key={card.href}
							className={card === DAILY_REPORT_CARD ? "md:col-span-2" : undefined}
						>
							<Link
								href={card.href}
								className="group bg-card hover:border-primary flex h-full flex-col gap-2 rounded-xl border p-4 transition-colors"
							>
								<div className="flex flex-wrap items-start justify-between gap-2">
									<h2 className="group-hover:text-primary text-sm font-semibold transition-colors">
										{card.title}
									</h2>
									<span className="text-muted-foreground shrink-0 rounded-md border px-1.5 py-0.5 text-[13px]">
										{card.scope}
									</span>
								</div>
								<p className="text-muted-foreground text-xs leading-relaxed">{card.description}</p>
								<span className="text-primary mt-auto text-xs font-medium">
									{card === DAILY_REPORT_CARD ? "Abrir informe →" : "Abrir reporte →"}
								</span>
							</Link>
						</li>
					))}
				</ul>
			</nav>
		</div>
	)
}
