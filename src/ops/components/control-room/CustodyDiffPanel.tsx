"use client"

/**
 * CustodyDiffPanel — Recepción ↔ Entrega custody-difference panel.
 * Per-shipper table: volume at Recepción (Paso Alto, GSV 60°F) vs
 * volume at Entrega (Terminal Costa), difference in m³ and %, switchable
 * between day / month / YTD, plus a per-shipper difference waterfall.
 *
 * All aggregation lives in lib/volumetrics/custody.ts (pure); this component
 * only selects a view and renders. Anchored to the sim day like the hero
 * custody chip, with the same fallback to the latest seeded month.
 * UI copy: Spanish. Light surface, mono tabular numbers.
 */

import { useMemo, useState } from "react"
import type { CustodyDifference, Shipper } from "@/ops/lib/domain"
import {
	custodyViewAggregates,
	custodyToleranceBand,
	sumCustodyAggregates,
} from "@/ops/lib/volumetrics/custody"
import { BALANCE_TOLERANCE_OK, BALANCE_TOLERANCE_WARN } from "@/ops/lib/domain"
import type { CustodyPeriodView } from "@/ops/lib/volumetrics/custody"
import type { ComplianceBand } from "@/ops/lib/volumetrics/compliance"
import { buildWaterfallFromDeltas } from "@/ops/lib/charts/waterfall"
import { WaterfallChart } from "@/ops/components/control-room/WaterfallChart"
import { useSimulationStore } from "@/ops/store/simulationStore"
import { ConceptInfo } from "@/ops/components/shared/ConceptInfo"
import { cn } from "@/ops/lib/cn"

// ============================================================================
// CONSTANTS
// ============================================================================

/** Anchor id the hero custody chip navigates to (MV-15 cross-nav). */
export const CUSTODY_DIFF_ANCHOR = "diferencia-de-custodia"

const MONO_STYLE = { fontFamily: "var(--font-geist-mono), monospace" } as const

const M3_FORMAT = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 })
const PCT_FORMAT = new Intl.NumberFormat("es-CL", {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2,
})
const TOL_FORMAT = new Intl.NumberFormat("es-CL", { minimumFractionDigits: 1 })

/** Period toggle options — UI copy in Spanish. */
const PERIOD_OPTIONS: { view: CustodyPeriodView; label: string }[] = [
	{ view: "day", label: "Día" },
	{ view: "month", label: "Mes" },
	{ view: "ytd", label: "Año a la fecha" },
]

/** Semantic text tone per tolerance band (design tokens only). */
const BAND_TEXT: Record<ComplianceBand, string> = {
	ok: "text-ops-ok",
	warning: "text-ops-warning",
	critical: "text-ops-critical",
}

// ============================================================================
// PROPS
// ============================================================================

export interface CustodyDiffPanelProps {
	custodyDifferences: CustodyDifference[]
	shippers: Shipper[]
}

// ============================================================================
// COMPONENT
// ============================================================================

/**
 * CustodyDiffPanel renders the Recepción ↔ Entrega reconciliation per shipper: a
 * tolerance-toned table (±0.5 % ok / ±1.0 % warning / beyond critical) and a
 * waterfall of the per-shipper differences for the selected period.
 */
export function CustodyDiffPanel({ custodyDifferences, shippers }: CustodyDiffPanelProps) {
	const [view, setView] = useState<CustodyPeriodView>("month")

	// Simulated day (YYYY-MM-DD) — same anchor the hero custody chip uses.
	const simDay = useSimulationStore((s) => new Date(s.simulatedTime).toISOString().slice(0, 10))

	const custodyView = useMemo(
		() => custodyViewAggregates(custodyDifferences, view, simDay),
		[custodyDifferences, view, simDay]
	)

	const shipperNameById = useMemo(() => new Map(shippers.map((s) => [s.id, s.name])), [shippers])

	const total = useMemo(() => sumCustodyAggregates(custodyView.aggregates), [custodyView])

	const waterfallEntries = useMemo(
		() =>
			buildWaterfallFromDeltas(
				custodyView.aggregates.map((aggregate) => ({
					shipperId: aggregate.shipperId,
					label: shipperNameById.get(aggregate.shipperId) ?? aggregate.shipperId,
					delta: aggregate.diffM3,
					band: custodyToleranceBand(aggregate.diffPct),
				}))
			),
		[custodyView, shipperNameById]
	)

	const isEmpty = custodyView.aggregates.length === 0

	// Period caption: honest about the daily-average fallback (monthly seed).
	const periodCaption =
		view === "day"
			? custodyView.dailyAverage
				? `Promedio diario · ${custodyView.month ?? "—"}`
				: `Día ${simDay}`
			: view === "month"
				? `Mes ${custodyView.month ?? "—"}`
				: `Año a la fecha ${custodyView.month?.slice(0, 4) ?? "—"} → ${custodyView.month ?? "—"}`

	return (
		<section
			className="flex flex-col gap-3 p-4"
			aria-label="Diferencia de custodia Recepción ↔ Entrega"
		>
			{/* Panel header */}
			<header className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex items-center gap-1.5">
					<h2
						className="text-muted-foreground text-[12px] font-medium tracking-wide uppercase"
						style={MONO_STYLE}
					>
						Diferencia de custodia
					</h2>
					<ConceptInfo term="cargador" label="Cargador" />
				</div>
				<span className="flex flex-wrap items-center gap-3">
					<span className="text-muted-foreground text-[12px]" style={MONO_STYLE}>
						Recepción (Paso Alto) → Entrega (Terminal Costa) · GSV 60 °F
					</span>
					<span className="border-primary/30 bg-primary/10 text-primary rounded-md border px-2 py-0.5 text-[11px] font-medium">
						Resultado simulado
					</span>
				</span>
			</header>

			{/* Period toggle + caption */}
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex" role="group" aria-label="Período">
					{PERIOD_OPTIONS.map((option) => {
						const active = option.view === view
						return (
							<button
								key={option.view}
								type="button"
								aria-pressed={active}
								onClick={() => setView(option.view)}
								className={cn(
									"min-h-11 rounded-md border px-3 py-1 text-[11px] font-medium tracking-wide uppercase transition-colors sm:min-h-8",
									active
										? "border-primary bg-primary/10 text-primary"
										: "border-border text-muted-foreground hover:border-primary hover:text-primary"
								)}
								style={MONO_STYLE}
							>
								{option.label}
							</button>
						)
					})}
				</div>
				<span
					className="text-muted-foreground text-[11px] tracking-wide uppercase"
					style={MONO_STYLE}
				>
					{periodCaption}
				</span>
			</div>

			{isEmpty ? (
				<div className="flex h-32 items-center justify-center">
					<p
						className="text-muted-foreground text-[12px] tracking-wide uppercase"
						style={MONO_STYLE}
					>
						Sin datos de custodia
					</p>
				</div>
			) : (
				<div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
					{/* Per-shipper reconciliation table */}
					<div className="overflow-x-auto">
						<table className="w-full border-collapse text-[13px]" style={MONO_STYLE}>
							<thead>
								<tr className="border-border text-muted-foreground border-b text-[11px] tracking-wide uppercase">
									<th scope="col" className="px-2 py-2 text-left font-medium">
										Cargador
									</th>
									<th scope="col" className="px-2 py-2 text-right font-medium">
										Recepción (m³)
									</th>
									<th scope="col" className="px-2 py-2 text-right font-medium">
										Entrega (m³)
									</th>
									<th scope="col" className="px-2 py-2 text-right font-medium">
										Δ m³
									</th>
									<th scope="col" className="px-2 py-2 text-right font-medium">
										Δ %
									</th>
								</tr>
							</thead>
							<tbody>
								{custodyView.aggregates.map((aggregate) => {
									const band = custodyToleranceBand(aggregate.diffPct)
									return (
										<tr
											key={aggregate.shipperId}
											data-band={band}
											className="border-border border-b"
										>
											<td className="text-foreground/75 px-2 py-2 text-left">
												{shipperNameById.get(aggregate.shipperId) ?? aggregate.shipperId}
											</td>
											<td className="text-foreground/75 px-2 py-2 text-right tabular-nums">
												{M3_FORMAT.format(aggregate.originVolM3)}
											</td>
											<td className="text-foreground/75 px-2 py-2 text-right tabular-nums">
												{M3_FORMAT.format(aggregate.destVolM3)}
											</td>
											<td className={cn("px-2 py-2 text-right tabular-nums", BAND_TEXT[band])}>
												{M3_FORMAT.format(aggregate.diffM3)}
											</td>
											<td className={cn("px-2 py-2 text-right tabular-nums", BAND_TEXT[band])}>
												{PCT_FORMAT.format(aggregate.diffPct)}%
											</td>
										</tr>
									)
								})}
								{/* Totals row */}
								{(() => {
									const totalBand = custodyToleranceBand(total.diffPct)
									return (
										<tr
											data-band={totalBand}
											className="border-border border-t text-[13px] font-semibold"
										>
											<td className="text-muted-foreground px-2 py-2 text-left tracking-wide uppercase">
												Total
											</td>
											<td className="text-foreground px-2 py-2 text-right tabular-nums">
												{M3_FORMAT.format(total.originVolM3)}
											</td>
											<td className="text-foreground px-2 py-2 text-right tabular-nums">
												{M3_FORMAT.format(total.destVolM3)}
											</td>
											<td className={cn("px-2 py-2 text-right tabular-nums", BAND_TEXT[totalBand])}>
												{M3_FORMAT.format(total.diffM3)}
											</td>
											<td className={cn("px-2 py-2 text-right tabular-nums", BAND_TEXT[totalBand])}>
												{PCT_FORMAT.format(total.diffPct)}%
											</td>
										</tr>
									)
								})()}
							</tbody>
						</table>
						{/* Tolerance legend */}
						<p
							className="text-muted-foreground mt-2 text-[11px] tracking-wide uppercase"
							style={MONO_STYLE}
						>
							Tolerancia: ±{TOL_FORMAT.format(BALANCE_TOLERANCE_OK)} % ok · ±
							{TOL_FORMAT.format(BALANCE_TOLERANCE_WARN)} % advertencia · mayor crítico
						</p>
					</div>

					{/* Waterfall of per-shipper differences — reuses WaterfallChart (SR-010) */}
					<WaterfallChart
						entries={waterfallEntries}
						title="Diferencia por cargador"
						unitLabel="Δ Entrega − Recepción · m³"
						concepts={[{ term: "cargador", label: "Cargador" }]}
					/>
				</div>
			)}
		</section>
	)
}
