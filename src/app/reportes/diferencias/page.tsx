"use client"

/**
 * Diferencias de custodia report — recepción↔entrega differences per cargador
 * for a selectable month, with month and year-to-date views, from the seeded
 * monthly custody series.
 *
 * All aggregation lives in ops/lib/volumetrics/custody.ts (pure); this page only
 * selects a period and renders. Reuses WaterfallChart (entries mode) for the
 * per-cargador differences. Defaults to the reference month (demo date).
 * Route metadata lives in layout.tsx because this page is a client component.
 */

import { useMemo, useState } from "react"
import { cn } from "@/ops/lib/cn"
import { useWorldData } from "@/ops/hooks/useWorldData"
import { listReportMonths } from "@/ops/lib/reports/asignacion"
import {
	aggregateCustodyByShipper,
	custodyYearToDate,
	custodyToleranceBand,
	sumCustodyAggregates,
} from "@/ops/lib/volumetrics/custody"
import { BALANCE_TOLERANCE_OK, BALANCE_TOLERANCE_WARN } from "@/ops/lib/domain"
import { buildWaterfallFromDeltas } from "@/ops/lib/charts/waterfall"
import { WaterfallChart } from "@/ops/components/control-room/WaterfallChart"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { ReportHeader } from "@/ops/components/reports/asignacion/ReportHeader"
import { MonthSelect } from "@/ops/components/reports/asignacion/MonthSelect"
import {
	BAND_LABEL,
	BAND_TEXT,
	M3_FORMAT,
	PCT_FORMAT,
	TOL_FORMAT,
	monthLabel,
	resolveMonth,
} from "@/ops/components/reports/asignacion/reportFormat"

type PeriodView = "month" | "ytd"

const PERIOD_OPTIONS: { view: PeriodView; label: string }[] = [
	{ view: "month", label: "Mes" },
	{ view: "ytd", label: "Año a la fecha" },
]

const TH = "px-3 py-2 font-medium"

export default function DiferenciasReportPage() {
	const { world } = useWorldData()

	const months = useMemo(() => (world ? listReportMonths(world.custodyDifferences) : []), [world])

	const [selectedMonth, setSelectedMonth] = useState<string | null>(null)
	const month = resolveMonth(selectedMonth, months)

	const [view, setView] = useState<PeriodView>("month")

	const aggregates = useMemo(() => {
		if (!world || !month) return []
		return view === "month"
			? aggregateCustodyByShipper(world.custodyDifferences, month)
			: custodyYearToDate(world.custodyDifferences, month)
	}, [world, month, view])

	const total = useMemo(() => sumCustodyAggregates(aggregates), [aggregates])

	const shipperNameById = useMemo(
		() => new Map((world?.shippers ?? []).map((s) => [s.id, s.name])),
		[world]
	)

	const waterfallEntries = useMemo(
		() =>
			buildWaterfallFromDeltas(
				aggregates.map((aggregate) => ({
					shipperId: aggregate.shipperId,
					label: shipperNameById.get(aggregate.shipperId) ?? aggregate.shipperId,
					delta: aggregate.diffM3,
					band: custodyToleranceBand(aggregate.diffPct),
				}))
			),
		[aggregates, shipperNameById]
	)

	if (!world) {
		return (
			<div className="flex flex-1 items-center justify-center p-6">
				<span className="text-muted-foreground font-mono text-[13px]">Cargando datos…</span>
			</div>
		)
	}

	const totalBand = custodyToleranceBand(total.diffPct)
	const periodCaption = !month
		? "—"
		: view === "month"
			? monthLabel(month)
			: `Enero–${monthLabel(month).split(" de ")[0]} ${month.slice(0, 4)}`

	return (
		<div className="gap-page flex flex-col">
			<ReportHeader title="Diferencias de custodia" />

			<div className="flex flex-wrap items-center justify-between gap-3">
				<MonthSelect
					id="diferencias-mes"
					months={months}
					value={month}
					onChange={setSelectedMonth}
				/>
				<div className="flex gap-1" role="group" aria-label="Período">
					{PERIOD_OPTIONS.map((option) => {
						const active = option.view === view
						return (
							<button
								key={option.view}
								type="button"
								aria-pressed={active}
								onClick={() => setView(option.view)}
								className={cn(
									"focus-visible:ring-ring/50 min-h-11 rounded-lg border px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
									active
										? "border-primary bg-primary/10 text-primary"
										: "text-muted-foreground hover:border-primary hover:text-primary"
								)}
							>
								{option.label}
							</button>
						)
					})}
				</div>
			</div>

			{aggregates.length === 0 ? (
				<div className="bg-card text-muted-foreground flex h-40 items-center justify-center rounded-xl border px-4 text-center text-sm">
					Sin datos de custodia para el período
				</div>
			) : (
				<div className="gap-page flex flex-col">
					<InstrumentBezel label="Diferencias por cargador" sublabel={periodCaption}>
						<div className="overflow-x-auto p-3">
							<table className="w-full border-collapse font-mono text-[13px] tabular-nums">
								<thead>
									<tr className="text-muted-foreground border-b text-[13px] uppercase">
										<th scope="col" className={cn(TH, "text-left")}>
											Cargador
										</th>
										<th scope="col" className={cn(TH, "text-right")}>
											Recepción (m³)
										</th>
										<th scope="col" className={cn(TH, "text-right")}>
											Entrega (m³)
										</th>
										<th scope="col" className={cn(TH, "text-right")}>
											Δ m³
										</th>
										<th scope="col" className={cn(TH, "text-right")}>
											Δ %
										</th>
										<th scope="col" className={cn(TH, "text-left")}>
											Estado
										</th>
									</tr>
								</thead>
								<tbody>
									{aggregates.map((aggregate) => {
										const band = custodyToleranceBand(aggregate.diffPct)
										return (
											<tr key={aggregate.shipperId} data-band={band} className="border-b">
												<td className="px-3 py-2 text-left font-sans whitespace-nowrap">
													{shipperNameById.get(aggregate.shipperId) ?? aggregate.shipperId}
												</td>
												<td className="px-3 py-2 text-right">
													{M3_FORMAT.format(aggregate.originVolM3)}
												</td>
												<td className="px-3 py-2 text-right">
													{M3_FORMAT.format(aggregate.destVolM3)}
												</td>
												<td className={cn("px-3 py-2 text-right", BAND_TEXT[band])}>
													{M3_FORMAT.format(aggregate.diffM3)}
												</td>
												<td className={cn("px-3 py-2 text-right", BAND_TEXT[band])}>
													{PCT_FORMAT.format(aggregate.diffPct)}%
												</td>
												<td
													className={cn(
														"px-3 py-2 text-left font-sans text-xs whitespace-nowrap",
														BAND_TEXT[band]
													)}
												>
													{BAND_LABEL[band]}
												</td>
											</tr>
										)
									})}
									{/* Totals row — difference recomputed on the totals */}
									<tr data-band={totalBand} className="font-semibold">
										<td className="text-muted-foreground px-3 py-2 text-left font-sans">Total</td>
										<td className="px-3 py-2 text-right">{M3_FORMAT.format(total.originVolM3)}</td>
										<td className="px-3 py-2 text-right">{M3_FORMAT.format(total.destVolM3)}</td>
										<td className={cn("px-3 py-2 text-right", BAND_TEXT[totalBand])}>
											{M3_FORMAT.format(total.diffM3)}
										</td>
										<td className={cn("px-3 py-2 text-right", BAND_TEXT[totalBand])}>
											{PCT_FORMAT.format(total.diffPct)}%
										</td>
										<td
											className={cn(
												"px-3 py-2 text-left font-sans text-xs whitespace-nowrap",
												BAND_TEXT[totalBand]
											)}
										>
											{BAND_LABEL[totalBand]}
										</td>
									</tr>
								</tbody>
							</table>
							<p className="text-muted-foreground mt-3 px-1 text-xs">
								Tolerancia: ±{TOL_FORMAT.format(BALANCE_TOLERANCE_OK)} % dentro de tolerancia · ±
								{TOL_FORMAT.format(BALANCE_TOLERANCE_WARN)} % advertencia · mayor, crítico
							</p>
						</div>
					</InstrumentBezel>

					<WaterfallChart
						entries={waterfallEntries}
						title="Diferencia por cargador"
						unitLabel="Δ entrega − recepción · m³"
						concepts={[{ term: "cargador", label: "Cargador" }]}
					/>
				</div>
			)}
		</div>
	)
}
