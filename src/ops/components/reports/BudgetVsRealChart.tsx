"use client"

/**
 * BudgetVsRealChart — monthly comparative bars: presupuesto (neutral) vs real
 * (colored per tolerance band), with the programa series as a dashed line.
 * Recharts takes JS color values, so the palette constants mirror the ops- tokens.
 */

import { useMemo } from "react"
import {
	ComposedChart,
	Bar,
	Cell,
	Line,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	ResponsiveContainer,
} from "recharts"
import type { BudgetVsRealRow } from "@/ops/lib/reports/budget"
import type { ComplianceBand } from "@/ops/lib/volumetrics/compliance"
import {
	STATUS_OK,
	STATUS_WARNING,
	ALARM_RED,
	INK_TERTIARY,
	CHART_FONT_MONO,
} from "@/ops/lib/charts/palette"

const COLORS = {
	axis: INK_TERTIARY,
	grid: "rgba(24,24,27,0.08)",
	budgetBar: "rgba(24,24,27,0.22)",
	program: "oklch(0.511 0.096 186)",
	cursor: "rgba(24,24,27,0.05)",
} as const

/** Map ComplianceBand → Recharts fill color. */
const BAND_COLOR: Record<ComplianceBand, string> = {
	ok: STATUS_OK,
	warning: STATUS_WARNING,
	critical: ALARM_RED,
}

const LOCALE = "es-CL"
const M3_FORMAT = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 })

const MONTH_SHORT = new Intl.DateTimeFormat(LOCALE, {
	month: "short",
	year: "2-digit",
	timeZone: "UTC",
})

/** "2026-05" → "may 26" (es-CL short month). */
function formatPeriod(period: string): string {
	return MONTH_SHORT.format(new Date(`${period}-01T00:00:00Z`))
}

interface ChartDatum extends BudgetVsRealRow {
	label: string
}

interface CustomTooltipProps {
	active?: boolean
	payload?: { payload: ChartDatum }[]
	label?: string
}

function CustomTooltip({ active, payload, label }: CustomTooltipProps) {
	if (!active || !payload?.length) return null
	const data = payload[0].payload

	return (
		<div className="bg-popover min-w-[160px] rounded-lg border p-3 font-mono text-xs shadow-md">
			<p className="text-muted-foreground mb-1.5 font-medium tracking-wide uppercase">{label}</p>
			<p>Ppto.: {M3_FORMAT.format(data.budgetM3)} m³</p>
			<p style={{ color: COLORS.program }}>Programa: {M3_FORMAT.format(data.programM3)} m³</p>
			{data.realM3 !== null && data.band !== null ? (
				<p style={{ color: BAND_COLOR[data.band] }}>Real: {M3_FORMAT.format(data.realM3)} m³</p>
			) : (
				<p className="text-muted-foreground">Real: sin cierre</p>
			)}
		</div>
	)
}

export interface BudgetVsRealChartProps {
	/** Monthly series, ascending by period (buildBudgetVsRealSeries output). */
	rows: BudgetVsRealRow[]
}

/**
 * Comparative monthly chart: budget bar (neutral) + real bar (band-toned) +
 * program dashed line. Months without a closed real render only budget/program.
 */
export function BudgetVsRealChart({ rows }: BudgetVsRealChartProps) {
	const data = useMemo<ChartDatum[]>(
		() => rows.map((row) => ({ ...row, label: formatPeriod(row.period) })),
		[rows]
	)

	return (
		<div className="flex flex-col gap-2">
			<ul
				className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs"
				aria-label="Leyenda del gráfico"
			>
				<li className="flex items-center gap-1.5">
					<span
						aria-hidden
						className="size-2.5 rounded-sm"
						style={{ background: COLORS.budgetBar }}
					/>
					Presupuesto
				</li>
				<li className="flex items-center gap-1.5">
					<span
						aria-hidden
						className="w-4 border-t-2 border-dashed"
						style={{ borderColor: COLORS.program }}
					/>
					Programa
				</li>
				<li className="flex items-center gap-1.5">
					<span aria-hidden className="size-2.5 rounded-sm" style={{ background: STATUS_OK }} />
					Real (color según tolerancia)
				</li>
			</ul>

			<div className="relative h-64 w-full min-w-0">
				{data.length === 0 ? (
					<p className="text-muted-foreground flex h-full items-center justify-center text-xs tracking-wide uppercase">
						Sin serie de presupuesto
					</p>
				) : (
					<div className="absolute inset-0">
						<ResponsiveContainer width="100%" height="100%" minWidth={0}>
							<ComposedChart data={data} margin={{ top: 12, right: 8, left: 4, bottom: 4 }}>
								<CartesianGrid strokeDasharray="2 4" stroke={COLORS.grid} vertical={false} />
								<XAxis
									dataKey="label"
									tick={{ fill: COLORS.axis, fontSize: 13, fontFamily: CHART_FONT_MONO }}
									axisLine={{ stroke: COLORS.grid }}
									tickLine={false}
									interval="preserveStartEnd"
									minTickGap={8}
								/>
								<YAxis
									tick={{ fill: COLORS.axis, fontSize: 13, fontFamily: CHART_FONT_MONO }}
									axisLine={false}
									tickLine={false}
									width={56}
									tickFormatter={(v: number) => `${M3_FORMAT.format(v / 1000)} mil`}
								/>
								<Tooltip content={<CustomTooltip />} cursor={{ fill: COLORS.cursor }} />
								<Bar dataKey="budgetM3" name="Presupuesto" fill={COLORS.budgetBar} radius={0} />
								<Bar dataKey="realM3" name="Real" radius={0}>
									{data.map((entry, index) => (
										<Cell
											key={`real-${entry.period}-${index}`}
											fill={entry.band ? BAND_COLOR[entry.band] : "transparent"}
											fillOpacity={0.85}
										/>
									))}
								</Bar>
								<Line
									type="monotone"
									dataKey="programM3"
									name="Programa"
									stroke={COLORS.program}
									strokeWidth={1.5}
									strokeDasharray="4 2"
									dot={false}
									isAnimationActive={false}
								/>
							</ComposedChart>
						</ResponsiveContainer>
					</div>
				)}
			</div>
		</div>
	)
}
