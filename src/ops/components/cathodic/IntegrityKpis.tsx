"use client"

/**
 * IntegrityKpis — protection summary of the cathodic points.
 *
 * Counts are per point (latest reading of each km:segment point), so the totals
 * equal the readings-table row count. A lamp lights only when its count is > 0;
 * the panel lamp mirrors the worst non-zero level. `now` is the demo reference
 * date (DEMO_TODAY) supplied by the page, never the real clock.
 */

import { useMemo } from "react"
import type { AlertLevel, PipelineWorld } from "@/ops/lib/domain"
import { computeIntegrityKpis } from "@/ops/lib/integrity/selectors"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { ReadoutStat } from "@/ops/components/shared/ReadoutStat"
import { ConceptInfo } from "@/ops/components/shared/ConceptInfo"
import { LEVEL_LABELS, formatDate, formatPercent } from "./labels"

export interface IntegrityKpisProps {
	world: PipelineWorld
	/** Reference date as ISO string YYYY-MM-DD (the demo date). */
	now: string
}

export function IntegrityKpis({ world, now }: IntegrityKpisProps) {
	const kpis = useMemo(() => computeIntegrityKpis(world.cathodicReadings), [world.cathodicReadings])

	if (world.cathodicReadings.length === 0) {
		return (
			<InstrumentBezel label="Estado de la protección">
				<p className="text-muted-foreground px-4 py-8 text-center text-[12px] tracking-wide uppercase">
					Sin lecturas catódicas disponibles
				</p>
			</InstrumentBezel>
		)
	}

	const total = kpis.ok + kpis.warning + kpis.critical
	const moduleStatus: AlertLevel =
		kpis.critical > 0 ? "CRITICAL" : kpis.warning > 0 ? "WARNING" : "OK"

	const cells: Array<{
		label: string
		term: string
		value: string | number
		secondary: string
		status?: AlertLevel
		note?: string
	}> = [
		{
			label: "Protegidos",
			term: "nivel-protegido",
			value: kpis.ok,
			secondary: "≤ -0,85 V",
			status: kpis.ok > 0 ? "OK" : undefined,
		},
		{
			label: "En advertencia",
			term: "nivel-marginal",
			value: kpis.warning,
			secondary: "-0,85 a -0,75 V o ≤ -1,20 V",
			status: kpis.warning > 0 ? "WARNING" : undefined,
		},
		{
			label: LEVEL_LABELS.CRITICAL,
			term: "nivel-sin-proteccion",
			value: kpis.critical,
			secondary: "> -0,75 V",
			status: kpis.critical > 0 ? "CRITICAL" : undefined,
		},
		{
			label: "Puntos protegidos",
			term: "nivel-protegido",
			value: formatPercent(total === 0 ? 0 : kpis.ok / total),
			secondary: `al ${formatDate(now)}`,
			note: "Resultado simulado",
		},
	]

	return (
		<InstrumentBezel
			label="Estado de la protección"
			sublabel={`${total} puntos de medición`}
			status={moduleStatus}
		>
			<div className="bg-border grid grid-cols-2 gap-px lg:grid-cols-4">
				{cells.map((cell) => (
					<div key={cell.label} className="bg-card p-4">
						<div className="mb-1 flex items-center gap-1.5">
							<span className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
								{cell.label}
							</span>
							<ConceptInfo term={cell.term} label={cell.label} />
						</div>
						<ReadoutStat value={cell.value} secondary={cell.secondary} status={cell.status} />
						{cell.note && (
							<p className="text-muted-foreground mt-1 text-[11px] font-medium">{cell.note}</p>
						)}
					</div>
				))}
			</div>
		</InstrumentBezel>
	)
}
