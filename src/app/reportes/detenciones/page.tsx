"use client"

/**
 * Detenciones de línea (/reportes/detenciones) — the seeded stoppage events
 * with per-month totals (count + hours) and a responsible-side breakdown.
 *
 * All aggregation lives in ops/lib/reports/stoppages.ts (pure); this page only
 * renders. Months without events are omitted — the report never fabricates
 * zero months. Dates use the demo date, never the real clock.
 */

import { useMemo } from "react"
import { DEMO_TODAY } from "@/lib/seed/random"
import { useWorldData } from "@/ops/hooks/useWorldData"
import { dailyReportStoppages } from "@/ops/lib/daily-report/build"
import type { StoppageResponsible } from "@/ops/lib/domain"
import {
	buildStoppageMonthlySeries,
	summarizeStoppagesByResponsible,
	sortStoppagesByStartDesc,
	sumStoppages,
} from "@/ops/lib/reports/stoppages"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { formatDate } from "@/ops/components/cathodic/labels"

const LOCALE = "es-CL"

const HOURS_FORMAT = new Intl.NumberFormat(LOCALE, {
	minimumFractionDigits: 1,
	maximumFractionDigits: 1,
})
const MONTH_FORMAT = new Intl.DateTimeFormat(LOCALE, {
	month: "short",
	year: "numeric",
	timeZone: "UTC",
})

/** UI labels per responsible side. */
const RESPONSIBLE_LABEL: Record<StoppageResponsible, string> = {
	OPERADOR: "Operador",
	CARGADOR: "Cargador",
	AMBOS: "Compartida",
}

/** "2026-07" → "jul 2026". */
function formatMonth(period: string): string {
	return MONTH_FORMAT.format(new Date(`${period}-01T00:00:00Z`))
}

/** "2026-05-10T08:00:00.000Z" → "10-05-2026 08:00" (UTC, deterministic). */
function formatStart(startedAt: string): string {
	return `${formatDate(startedAt.slice(0, 10))} ${startedAt.slice(11, 16)}`
}

const TH_BASE = "px-2 py-2 font-medium whitespace-nowrap"

export default function DetencionesPage() {
	const { world } = useWorldData()

	// The stoppages of the current month come from the daily reports of the control room.
	const stoppages = useMemo(
		() => (world ? [...world.pipelineStoppages, ...dailyReportStoppages(world)] : []),
		[world]
	)
	const monthly = useMemo(() => buildStoppageMonthlySeries(stoppages), [stoppages])
	const byResponsible = useMemo(() => summarizeStoppagesByResponsible(stoppages), [stoppages])
	const events = useMemo(() => sortStoppagesByStartDesc(stoppages), [stoppages])
	const total = useMemo(() => sumStoppages(stoppages), [stoppages])

	if (!world) {
		return (
			<div className="flex flex-1 items-center justify-center p-6">
				<span className="text-muted-foreground font-mono text-[13px]">Cargando datos…</span>
			</div>
		)
	}

	return (
		<div className="gap-page flex flex-col">
			<header className="px-1">
				<h1 className="text-base font-semibold">Detenciones de línea</h1>
				<p className="text-muted-foreground text-xs">
					Eventos de detención del ducto · horas detenidas por mes y responsable · datos al{" "}
					{formatDate(DEMO_TODAY)}
				</p>
			</header>

			{stoppages.length === 0 ? (
				<div className="bg-card flex h-40 items-center justify-center rounded-xl border">
					<p className="text-muted-foreground text-xs tracking-wide uppercase">
						Sin detenciones registradas en el período
					</p>
				</div>
			) : (
				<>
					<div className="gap-y-page grid grid-cols-1 gap-x-4 xl:grid-cols-2">
						<InstrumentBezel
							label="Detenciones por mes"
							sublabel={`${monthly.length} meses con eventos`}
						>
							<div className="overflow-x-auto p-3">
								<table
									className="w-full border-collapse font-mono text-[13px]"
									aria-label="Detenciones por mes"
								>
									<thead>
										<tr className="text-muted-foreground border-b text-xs">
											<th scope="col" className={`${TH_BASE} text-left`}>
												Mes
											</th>
											<th scope="col" className={`${TH_BASE} text-right`}>
												Eventos
											</th>
											<th scope="col" className={`${TH_BASE} text-right`}>
												Horas detenidas
											</th>
										</tr>
									</thead>
									<tbody>
										{monthly.map((row) => (
											<tr key={row.period} className="border-b">
												<td className="px-2 py-2 text-left whitespace-nowrap">
													{formatMonth(row.period)}
												</td>
												<td className="px-2 py-2 text-right tabular-nums">{row.count}</td>
												<td className="px-2 py-2 text-right tabular-nums">
													{HOURS_FORMAT.format(row.totalHours)}
												</td>
											</tr>
										))}
										<tr className="border-t font-semibold">
											<td className="px-2 py-2 text-left">Total</td>
											<td className="px-2 py-2 text-right tabular-nums">{total.count}</td>
											<td className="px-2 py-2 text-right tabular-nums">
												{HOURS_FORMAT.format(total.totalHours)}
											</td>
										</tr>
									</tbody>
								</table>
								<p className="text-muted-foreground mt-2 text-xs">
									Los meses sin eventos de detención no se listan.
								</p>
							</div>
						</InstrumentBezel>

						<InstrumentBezel label="Por responsable" sublabel="% de horas detenidas">
							<ul className="flex flex-col gap-2 p-3" aria-label="Horas por responsable">
								{byResponsible.map((row) => (
									<li key={row.responsible} className="flex items-center gap-2">
										<span className="w-24 shrink-0 text-xs">
											{RESPONSIBLE_LABEL[row.responsible]}
										</span>
										<span className="bg-muted h-3 min-w-0 flex-1 overflow-hidden rounded-sm border">
											<span
												className="bg-primary block h-full"
												style={{ width: `${Math.min(100, Math.max(0, row.sharePct))}%` }}
											/>
										</span>
										<span className="w-28 shrink-0 text-right font-mono text-xs tabular-nums">
											{HOURS_FORMAT.format(row.totalHours)} h · {HOURS_FORMAT.format(row.sharePct)}%
										</span>
									</li>
								))}
							</ul>
							<p className="text-muted-foreground px-3 pb-3 text-xs">
								Compartida = responsabilidad compartida entre operador y cargador.
							</p>
						</InstrumentBezel>
					</div>

					<InstrumentBezel label="Eventos" sublabel={`${events.length} registros`}>
						<div className="overflow-x-auto p-3">
							<table
								className="w-full border-collapse font-mono text-[13px]"
								aria-label="Eventos de detención"
							>
								<thead>
									<tr className="text-muted-foreground border-b text-xs">
										<th scope="col" className={`${TH_BASE} text-left`}>
											Período
										</th>
										<th scope="col" className={`${TH_BASE} text-left`}>
											Inicio (UTC)
										</th>
										<th scope="col" className={`${TH_BASE} text-right`}>
											Horas
										</th>
										<th scope="col" className={`${TH_BASE} text-left`}>
											Responsable
										</th>
										<th scope="col" className={`${TH_BASE} text-left`}>
											Causa
										</th>
									</tr>
								</thead>
								<tbody>
									{events.map((event) => (
										<tr key={event.id} className="border-b">
											<td className="px-2 py-2 text-left whitespace-nowrap">
												{formatMonth(event.period)}
											</td>
											<td className="px-2 py-2 text-left whitespace-nowrap tabular-nums">
												{formatStart(event.startedAt)}
											</td>
											<td className="px-2 py-2 text-right tabular-nums">
												{HOURS_FORMAT.format(event.durationHours)}
											</td>
											<td className="px-2 py-2 text-left whitespace-nowrap">
												{RESPONSIBLE_LABEL[event.responsible]}
											</td>
											<td className="px-2 py-2 text-left whitespace-nowrap">{event.cause}</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</InstrumentBezel>
				</>
			)}
		</div>
	)
}
