"use client"

/**
 * Presupuesto vs real (/reportes/presupuesto) — monthly budget vs program vs
 * actual series from the seeded 12-month VolumeTarget totals.
 *
 * All aggregation lives in ops/lib/reports/budget.ts (pure); this page only
 * renders: comparative chart + monthly table with tolerance-toned compliance
 * and a closed-months total row. Dates use the demo date, never the real clock.
 */

import { useMemo } from "react"
import { DEMO_TODAY } from "@/lib/seed/random"
import { useWorldData } from "@/ops/hooks/useWorldData"
import { buildBudgetVsRealSeries, sumBudgetVsRealClosed } from "@/ops/lib/reports/budget"
import type { ComplianceBand } from "@/ops/lib/volumetrics/compliance"
import { BudgetVsRealChart } from "@/ops/components/reports/BudgetVsRealChart"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { ConceptInfo } from "@/ops/components/shared/ConceptInfo"
import { ConceptHintBadge } from "@/ops/components/shared/ConceptHintBadge"
import { formatDate } from "@/ops/components/cathodic/labels"
import { cn } from "@/ops/lib/cn"

const LOCALE = "es-CL"

const M3_FORMAT = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 })
const PCT_FORMAT = new Intl.NumberFormat(LOCALE, {
	minimumFractionDigits: 1,
	maximumFractionDigits: 1,
})
const MONTH_FORMAT = new Intl.DateTimeFormat(LOCALE, {
	month: "short",
	year: "numeric",
	timeZone: "UTC",
})

/** "2026-07" → "jul 2026". */
function formatMonth(period: string): string {
	return MONTH_FORMAT.format(new Date(`${period}-01T00:00:00Z`))
}

/** Semantic text tone per tolerance band. */
const BAND_TEXT: Record<ComplianceBand, string> = {
	ok: "text-ops-ok",
	warning: "text-ops-warning",
	critical: "text-ops-critical",
}

/** Placeholder for months without a closed real. */
const NO_VALUE = "—"

const TH = "px-2 py-2 text-right font-medium whitespace-nowrap"
const TD = "px-2 py-2 text-right tabular-nums whitespace-nowrap"

export default function PresupuestoPage() {
	const { world } = useWorldData()

	const rows = useMemo(() => (world ? buildBudgetVsRealSeries(world.volumeTargets) : []), [world])
	const total = useMemo(() => sumBudgetVsRealClosed(rows), [rows])

	if (!world) {
		return (
			<div className="flex flex-1 items-center justify-center p-6">
				<span className="text-muted-foreground font-mono text-[13px]">Cargando datos…</span>
			</div>
		)
	}

	return (
		<div className="gap-page flex flex-col">
			<header className="flex flex-wrap items-start justify-between gap-3 px-1">
				<div>
					<div className="flex items-center gap-1.5">
						<h1 className="text-base font-semibold">Presupuesto vs real</h1>
						<ConceptInfo term="presupuesto" label="Presupuesto" />
						<ConceptInfo term="programa" label="Programa" />
						<ConceptInfo term="cumplimiento" label="Cumplimiento" />
					</div>
					<p className="text-muted-foreground text-xs">
						Serie mensual · volumen total transportado · m³ · datos al {formatDate(DEMO_TODAY)}
					</p>
				</div>
				<ConceptHintBadge />
			</header>

			{rows.length === 0 ? (
				<div className="bg-card flex h-40 items-center justify-center rounded-xl border">
					<p className="text-muted-foreground text-xs tracking-wide uppercase">
						Sin serie de presupuesto en el período
					</p>
				</div>
			) : (
				<>
					<InstrumentBezel label="Serie mensual" sublabel="Presupuesto · programa · real">
						<div className="p-3">
							<BudgetVsRealChart rows={rows} />
						</div>
					</InstrumentBezel>

					<InstrumentBezel label="Detalle por mes" sublabel={`${rows.length} meses`}>
						<div className="overflow-x-auto p-3">
							<table
								className="w-full border-collapse font-mono text-[13px]"
								aria-label="Presupuesto vs real por mes"
							>
								<thead>
									<tr className="text-muted-foreground border-b text-xs">
										<th scope="col" className="px-2 py-2 text-left font-medium whitespace-nowrap">
											Mes
										</th>
										<th scope="col" className={TH}>
											Ppto. (m³)
										</th>
										<th scope="col" className={TH}>
											Programa (m³)
										</th>
										<th scope="col" className={TH}>
											Real (m³)
										</th>
										<th scope="col" className={TH}>
											Cumpl. ppto.
										</th>
										<th scope="col" className={TH}>
											Δ vs ppto. (m³)
										</th>
									</tr>
								</thead>
								<tbody>
									{rows.map((row) => {
										const tone = row.band !== null ? BAND_TEXT[row.band] : "text-muted-foreground"
										return (
											<tr key={row.period} data-band={row.band ?? "none"} className="border-b">
												<td className="px-2 py-2 text-left whitespace-nowrap">
													{formatMonth(row.period)}
												</td>
												<td className={cn(TD, "text-muted-foreground")}>
													{M3_FORMAT.format(row.budgetM3)}
												</td>
												<td className={cn(TD, "text-muted-foreground")}>
													{M3_FORMAT.format(row.programM3)}
												</td>
												<td className={TD}>
													{row.realM3 !== null ? M3_FORMAT.format(row.realM3) : NO_VALUE}
												</td>
												<td className={cn(TD, tone)}>
													{row.cumplimientoPresupuestoPct !== null
														? `${PCT_FORMAT.format(row.cumplimientoPresupuestoPct)}%`
														: NO_VALUE}
												</td>
												<td className={cn(TD, tone)}>
													{row.varianceM3 !== null ? M3_FORMAT.format(row.varianceM3) : NO_VALUE}
												</td>
											</tr>
										)
									})}
									<tr data-band={total.band ?? "none"} className="border-t font-semibold">
										<td className="px-2 py-2 text-left whitespace-nowrap">
											Total ({total.closedMonths} meses cerrados)
										</td>
										<td className={TD}>{M3_FORMAT.format(total.budgetM3)}</td>
										<td className={TD}>{M3_FORMAT.format(total.programM3)}</td>
										<td className={TD}>{M3_FORMAT.format(total.realM3)}</td>
										<td
											className={cn(
												TD,
												total.band !== null ? BAND_TEXT[total.band] : "text-muted-foreground"
											)}
										>
											{total.closedMonths > 0
												? `${PCT_FORMAT.format(total.cumplimientoPresupuestoPct)}%`
												: NO_VALUE}
										</td>
										<td
											className={cn(
												TD,
												total.band !== null ? BAND_TEXT[total.band] : "text-muted-foreground"
											)}
										>
											{total.closedMonths > 0 ? M3_FORMAT.format(total.varianceM3) : NO_VALUE}
										</td>
									</tr>
								</tbody>
							</table>
							<p className="text-muted-foreground mt-2 text-xs">
								Tolerancia de cumplimiento: 95–105 % normal · 90–110 % advertencia · fuera de ese
								rango, crítico.
							</p>
							<p className="text-muted-foreground mt-1 text-xs">
								{NO_VALUE} indica un mes sin cierre operativo: el cumplimiento y la desviación se
								calculan solo sobre meses cerrados.
							</p>
						</div>
					</InstrumentBezel>
				</>
			)}
		</div>
	)
}
