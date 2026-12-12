/**
 * Summary of the day: six figures that answer «¿cómo estuvo el día?», each
 * with its comparison against the previous report.
 */

import type { ReactNode } from "react"

import { StatusIcon, StatusKind } from "@/ops/components/shared/StatusIcon"
import { cn } from "@/ops/lib/cn"
import { BALANCE_TOLERANCE_OK, BALANCE_TOLERANCE_WARN } from "@/ops/lib/domain"
import { COMPLIANCE_ATTENTION_PCT } from "@/ops/lib/daily-report/build"
import {
	formatHours,
	formatM3,
	formatNumber,
	formatPct,
	formatSigned,
} from "@/ops/lib/daily-report/format"
import type { ReportSummary } from "@/ops/lib/daily-report/types"

type Tone = "rest" | "warning" | "critical"

interface CellProps {
	label: string
	value: string
	unit?: string
	detail: ReactNode
	/** Change against the previous report, already formatted with its sign. */
	change: string
	tone?: Tone
}

const TONE_CLASS: Record<Tone, string> = {
	rest: "text-foreground",
	warning: "text-ops-warning",
	critical: "text-ops-critical",
}

function Cell({ label, value, unit, detail, change, tone = "rest" }: CellProps) {
	return (
		<div className="flex min-w-0 flex-col gap-1 px-4 py-3.5">
			<dt className="text-muted-foreground text-[13px] leading-tight font-medium tracking-wide uppercase">
				{label}
			</dt>
			<dd className="flex min-w-0 flex-col gap-1">
				<span className="flex items-baseline gap-1.5">
					{tone !== "rest" && (
						<StatusIcon
							status={tone === "critical" ? StatusKind.CRITICAL : StatusKind.WARNING}
							size={16}
							className="self-center"
						/>
					)}
					<span className={cn("text-2xl font-semibold tabular-nums", TONE_CLASS[tone])}>
						{value}
					</span>
					{unit && <span className="text-muted-foreground text-sm">{unit}</span>}
				</span>
				<span className="text-xs tabular-nums">{detail}</span>
				<span className="text-muted-foreground text-[13px] tabular-nums">
					{change} vs. día anterior
				</span>
			</dd>
		</div>
	)
}

function diffTone(diffPct: number): Tone {
	const abs = Math.abs(diffPct)
	if (abs > BALANCE_TOLERANCE_WARN) return "critical"
	return abs > BALANCE_TOLERANCE_OK ? "warning" : "rest"
}

interface SummaryRowProps {
	summary: ReportSummary
	previous: ReportSummary
}

export function SummaryRow({ summary, previous }: SummaryRowProps) {
	return (
		<section id="bloque-resumen" aria-label="Resumen del día" className="scroll-mt-20">
			<div className="bg-card overflow-hidden rounded-xl border">
				<dl className="-mr-px -mb-px grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 [&>div]:border-r [&>div]:border-b">
					<Cell
						label="Volumen recibido"
						value={formatNumber(summary.receivedM3)}
						unit="m³"
						tone={summary.compliancePct < COMPLIANCE_ATTENTION_PCT ? "warning" : "rest"}
						detail={
							<>
								<span className="font-medium">{formatPct(summary.compliancePct)}</span> de{" "}
								{formatM3(summary.programM3)} programados
							</>
						}
						change={`${formatSigned(summary.receivedM3 - previous.receivedM3)} m³`}
					/>
					<Cell
						label="Diferencia de medición"
						value={formatSigned(summary.diffPct, 2)}
						unit="%"
						tone={diffTone(summary.diffPct)}
						detail={
							<span
								className="whitespace-nowrap"
								title={`Acumulado del mes: ${formatSigned(summary.monthDiffM3, 1)} m³`}
							>
								{formatSigned(summary.diffM3)} m³ · mes {formatSigned(summary.monthDiffPct, 2)} %
							</span>
						}
						change={`${formatSigned(summary.diffM3 - previous.diffM3)} m³`}
					/>
					<Cell
						label="Stock al cierre"
						value={formatNumber(summary.stockM3)}
						unit="m³"
						detail={
							<>
								<span className="font-medium">{formatPct(summary.stockPct)}</span> de la capacidad
							</>
						}
						change={`${formatSigned(summary.stockM3 - previous.stockM3)} m³`}
					/>
					<Cell
						label="Detención de la línea"
						value={formatNumber(summary.stoppageHours, 1)}
						unit="h"
						tone={summary.unplannedStoppageHours > 0 ? "critical" : "rest"}
						detail={
							summary.stoppageHours === 0
								? "Sin detenciones"
								: summary.unplannedStoppageHours > 0
									? `${formatHours(summary.unplannedStoppageHours)} no programadas`
									: "Detención programada"
						}
						change={`${formatSigned(summary.stoppageHours - previous.stoppageHours, 1)} h`}
					/>
					<Cell
						label="Movimientos"
						value={formatNumber(summary.movementCount)}
						detail={`${formatM3(summary.movedM3)} movidos`}
						change={formatSigned(summary.movementCount - previous.movementCount)}
					/>
					<Cell
						label="Trabajos ejecutados"
						value={formatNumber(summary.worksCount)}
						detail={
							<>
								<span className="font-medium">{formatNumber(summary.openWorkOrders)}</span> órdenes
								de trabajo abiertas
							</>
						}
						change={formatSigned(summary.worksCount - previous.worksCount)}
					/>
				</dl>
			</div>
		</section>
	)
}
