"use client"

/**
 * Asignación report — per-cargador assignment of received and delivered
 * volumes for a selectable month, from the seeded monthly custody series.
 *
 * All aggregation lives in the reports lib (pure); this page only
 * selects a month and renders. Reuses WaterfallChart (entries mode) for the
 * per-cargador transit difference. Defaults to the reference month (demo date).
 * Route metadata lives in layout.tsx because this page is a client component.
 */

import { useMemo, useState } from "react"
import { cn } from "@/ops/lib/cn"
import { useWorldData } from "@/ops/hooks/useWorldData"
import { listReportMonths, buildAsignacionView } from "@/ops/lib/reports/asignacion"
import { custodyToleranceBand } from "@/ops/lib/volumetrics/custody"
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
	SHARE_FORMAT,
	monthLabel,
	resolveMonth,
} from "@/ops/components/reports/asignacion/reportFormat"

const TH = "px-3 py-2 font-medium"

export default function AsignacionReportPage() {
	const { world } = useWorldData()

	const months = useMemo(() => (world ? listReportMonths(world.custodyDifferences) : []), [world])

	const [selectedMonth, setSelectedMonth] = useState<string | null>(null)
	const month = resolveMonth(selectedMonth, months)

	const view = useMemo(
		() => (world && month ? buildAsignacionView(world.custodyDifferences, month) : null),
		[world, month]
	)

	const shipperNameById = useMemo(
		() => new Map((world?.shippers ?? []).map((s) => [s.id, s.name])),
		[world]
	)

	const waterfallEntries = useMemo(
		() =>
			buildWaterfallFromDeltas(
				(view?.rows ?? []).map((row) => ({
					shipperId: row.shipperId,
					label: shipperNameById.get(row.shipperId) ?? row.shipperId,
					delta: row.diffM3,
					band: custodyToleranceBand(row.diffPct),
				}))
			),
		[view, shipperNameById]
	)

	if (!world) {
		return (
			<div className="flex flex-1 items-center justify-center p-6">
				<span className="text-muted-foreground font-mono text-[13px]">Cargando datos…</span>
			</div>
		)
	}

	const totalBand = view ? custodyToleranceBand(view.totalDiffPct) : "ok"

	return (
		<div className="gap-page flex flex-col">
			<ReportHeader title="Asignación por cargador" />

			<MonthSelect id="asignacion-mes" months={months} value={month} onChange={setSelectedMonth} />

			{!view || view.rows.length === 0 ? (
				<div className="bg-card text-muted-foreground flex h-40 items-center justify-center rounded-xl border px-4 text-center text-sm">
					Sin datos de asignación para el período
				</div>
			) : (
				<div className="gap-page flex flex-col">
					<InstrumentBezel label="Asignación mensual" sublabel={monthLabel(view.month)}>
						<div className="overflow-x-auto p-3">
							<table className="w-full border-collapse font-mono text-[13px] tabular-nums">
								<thead>
									<tr className="text-muted-foreground border-b text-[13px] uppercase">
										<th scope="col" className={cn(TH, "text-left")}>
											Cargador
										</th>
										<th scope="col" className={cn(TH, "text-right")}>
											Recibido (m³)
										</th>
										<th scope="col" className={cn(TH, "text-right")}>
											Entregado (m³)
										</th>
										<th scope="col" className={cn(TH, "text-right")}>
											Participación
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
									{view.rows.map((row) => {
										const band = custodyToleranceBand(row.diffPct)
										return (
											<tr key={row.shipperId} data-band={band} className="border-b">
												<td className="px-3 py-2 text-left font-sans whitespace-nowrap">
													{shipperNameById.get(row.shipperId) ?? row.shipperId}
												</td>
												<td className="px-3 py-2 text-right">
													{M3_FORMAT.format(row.originVolM3)}
												</td>
												<td className="px-3 py-2 text-right">{M3_FORMAT.format(row.destVolM3)}</td>
												<td className="px-3 py-2 text-right">
													{SHARE_FORMAT.format(row.sharePct)}%
												</td>
												<td className={cn("px-3 py-2 text-right", BAND_TEXT[band])}>
													{M3_FORMAT.format(row.diffM3)}
												</td>
												<td className={cn("px-3 py-2 text-right", BAND_TEXT[band])}>
													{PCT_FORMAT.format(row.diffPct)}%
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
									<tr data-band={totalBand} className="font-semibold">
										<td className="text-muted-foreground px-3 py-2 text-left font-sans">Total</td>
										<td className="px-3 py-2 text-right">{M3_FORMAT.format(view.totalOriginM3)}</td>
										<td className="px-3 py-2 text-right">{M3_FORMAT.format(view.totalDestM3)}</td>
										<td className="px-3 py-2 text-right">{SHARE_FORMAT.format(100)}%</td>
										<td className={cn("px-3 py-2 text-right", BAND_TEXT[totalBand])}>
											{M3_FORMAT.format(view.totalDiffM3)}
										</td>
										<td className={cn("px-3 py-2 text-right", BAND_TEXT[totalBand])}>
											{PCT_FORMAT.format(view.totalDiffPct)}%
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
						</div>
					</InstrumentBezel>

					<div className="gap-y-page grid min-w-0 grid-cols-1 gap-x-4 lg:grid-cols-2">
						<InstrumentBezel label="Participación entregada" sublabel="% del total entregado">
							<ul
								className="flex flex-col gap-2 p-3"
								aria-label="Participación entregada por cargador"
							>
								{view.rows.map((row) => (
									<li key={row.shipperId} className="flex items-center gap-2">
										<span className="w-32 shrink-0 truncate text-xs sm:w-44">
											{shipperNameById.get(row.shipperId) ?? row.shipperId}
										</span>
										<span className="bg-muted h-3 flex-1 overflow-hidden rounded-full">
											<span
												className="bg-primary block h-full rounded-full"
												style={{ width: `${Math.min(100, Math.max(0, row.sharePct))}%` }}
											/>
										</span>
										<span className="w-14 shrink-0 text-right font-mono text-xs tabular-nums">
											{SHARE_FORMAT.format(row.sharePct)}%
										</span>
									</li>
								))}
							</ul>
						</InstrumentBezel>

						<WaterfallChart
							entries={waterfallEntries}
							title="Diferencia en tránsito"
							unitLabel="Δ entrega − recepción · m³"
							concepts={[{ term: "cargador", label: "Cargador" }]}
						/>
					</div>
				</div>
			)}
		</div>
	)
}
