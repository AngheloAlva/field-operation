"use client"

/**
 * Seven-day trend: received against programmed volume, and the custody
 * difference with its tolerance. It tells whether the day on screen was an
 * exception or part of a drift. Clicking a day opens its report.
 */

import {
	Bar,
	CartesianGrid,
	Cell,
	ComposedChart,
	Line,
	LineChart,
	ReferenceArea,
	ReferenceLine,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts"

import { formatDay } from "@/lib/labels"
import { CHART_FONT_MONO, INK_TERTIARY, STATUS_OK, STATUS_WARNING } from "@/ops/lib/charts/palette"
import { BALANCE_TOLERANCE_OK } from "@/ops/lib/domain"
import { formatM3, formatNumber, formatPct, formatSigned } from "@/ops/lib/daily-report/format"
import type { TrendPoint } from "@/ops/lib/daily-report/types"
import { ReportBlock } from "./parts"

const COLORS = {
	axis: INK_TERTIARY,
	grid: "rgba(24,24,27,0.08)",
	received: "oklch(0.511 0.096 186)",
	program: "rgba(24,24,27,0.55)",
	cursor: "rgba(24,24,27,0.05)",
} as const

const TICK = { fill: COLORS.axis, fontSize: 11, fontFamily: CHART_FONT_MONO }

interface WeekTrendProps {
	points: readonly TrendPoint[]
	selectedDate: string
	onSelect: (date: string) => void
}

export function WeekTrend({ points, selectedDate, onSelect }: WeekTrendProps) {
	// "25-07": short enough for seven ticks on a phone.
	const data = points.map((point) => ({
		...point,
		label: `${point.date.slice(8, 10)}-${point.date.slice(5, 7)}`,
	}))
	const worstDiff = Math.max(BALANCE_TOLERANCE_OK * 1.6, ...points.map((p) => Math.abs(p.diffPct)))
	const diffDomain = Math.ceil(worstDiff * 10) / 10
	const lowestVolume = Math.min(...points.flatMap((p) => [p.receivedM3, p.programM3]))

	return (
		<ReportBlock id="bloque-tendencia" label="Tendencia de la semana" sublabel="Últimos 7 informes">
			<div className="grid gap-x-6 gap-y-4 p-4 lg:grid-cols-2">
				<figure className="flex min-w-0 flex-col gap-2">
					<figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
						<span className="text-xs font-medium">Volumen recibido y programado</span>
						<span className="text-muted-foreground flex items-center gap-3 text-[11px]">
							<span className="flex items-center gap-1.5">
								<span
									aria-hidden
									className="size-2.5 rounded-sm"
									style={{ background: COLORS.received }}
								/>
								Recibido
							</span>
							<span className="flex items-center gap-1.5">
								<span
									aria-hidden
									className="w-4 border-t-2 border-dashed"
									style={{ borderColor: COLORS.program }}
								/>
								Programado
							</span>
						</span>
					</figcaption>
					<div className="relative h-44 w-full min-w-0" aria-hidden>
						<div className="absolute inset-0">
							<ResponsiveContainer width="100%" height="100%" minWidth={0}>
								<ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
									<CartesianGrid strokeDasharray="2 4" stroke={COLORS.grid} vertical={false} />
									<XAxis
										dataKey="label"
										tick={TICK}
										axisLine={{ stroke: COLORS.grid }}
										tickLine={false}
									/>
									<YAxis
										tick={TICK}
										axisLine={false}
										tickLine={false}
										width={50}
										domain={[Math.floor((lowestVolume * 0.9) / 1000) * 1000, "auto"]}
										tickFormatter={(v: number) => `${formatNumber(v / 1000)} mil`}
									/>
									<Tooltip
										cursor={{ fill: COLORS.cursor }}
										formatter={(value, name) => [formatM3(Number(value)), name]}
									/>
									<Bar
										dataKey="receivedM3"
										name="Recibido"
										radius={[3, 3, 0, 0]}
										isAnimationActive={false}
										className="cursor-pointer"
										onClick={(entry) => onSelect((entry as unknown as TrendPoint).date)}
									>
										{data.map((point) => (
											<Cell
												key={point.date}
												fill={COLORS.received}
												fillOpacity={point.date === selectedDate ? 1 : 0.4}
											/>
										))}
									</Bar>
									<Line
										type="step"
										dataKey="programM3"
										name="Programado"
										stroke={COLORS.program}
										strokeWidth={1.5}
										strokeDasharray="4 3"
										dot={false}
										isAnimationActive={false}
									/>
								</ComposedChart>
							</ResponsiveContainer>
						</div>
					</div>
				</figure>

				<figure className="flex min-w-0 flex-col gap-2">
					<figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
						<span className="text-xs font-medium">Diferencia de medición origen-destino</span>
						<span className="text-muted-foreground flex items-center gap-1.5 text-[11px]">
							<span aria-hidden className="bg-ops-ok-bg size-2.5 rounded-sm" />
							Tolerancia ±{formatPct(BALANCE_TOLERANCE_OK)}
						</span>
					</figcaption>
					<div className="relative h-44 w-full min-w-0" aria-hidden>
						<div className="absolute inset-0">
							<ResponsiveContainer width="100%" height="100%" minWidth={0}>
								<LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
									<CartesianGrid strokeDasharray="2 4" stroke={COLORS.grid} vertical={false} />
									<ReferenceArea
										y1={-BALANCE_TOLERANCE_OK}
										y2={BALANCE_TOLERANCE_OK}
										fill={STATUS_OK}
										fillOpacity={0.1}
									/>
									<ReferenceLine y={0} stroke={COLORS.grid} />
									<XAxis
										dataKey="label"
										tick={TICK}
										axisLine={{ stroke: COLORS.grid }}
										tickLine={false}
									/>
									<YAxis
										tick={TICK}
										axisLine={false}
										tickLine={false}
										width={58}
										domain={[-diffDomain, diffDomain]}
										tickFormatter={(v: number) => `${formatNumber(v, 1)} %`}
									/>
									<Tooltip
										formatter={(value) => [`${formatSigned(Number(value), 2)} %`, "Diferencia"]}
									/>
									<Line
										type="linear"
										dataKey="diffPct"
										name="Diferencia"
										stroke={COLORS.program}
										strokeWidth={1.5}
										isAnimationActive={false}
										dot={({ cx, cy, payload, index }) => {
											const point = payload as TrendPoint
											const over = Math.abs(point.diffPct) > BALANCE_TOLERANCE_OK
											return (
												<circle
													key={index}
													cx={cx}
													cy={cy}
													r={point.date === selectedDate ? 5 : 3.5}
													fill={over ? STATUS_WARNING : COLORS.received}
													stroke="var(--card)"
													strokeWidth={1.5}
												/>
											)
										}}
									/>
								</LineChart>
							</ResponsiveContainer>
						</div>
					</div>
				</figure>

				{/* The same series as a table for screen readers; the charts are decorative for them. */}
				<table className="sr-only">
					<caption>Tendencia de los últimos siete informes</caption>
					<thead>
						<tr>
							<th scope="col">Informe</th>
							<th scope="col">Recibido</th>
							<th scope="col">Programado</th>
							<th scope="col">Diferencia origen-destino</th>
						</tr>
					</thead>
					<tbody>
						{points.map((point) => (
							<tr key={point.date}>
								<th scope="row">{formatDay(point.date)}</th>
								<td>{formatM3(point.receivedM3)}</td>
								<td>{formatM3(point.programM3)}</td>
								<td>{formatSigned(point.diffPct, 2)} %</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</ReportBlock>
	)
}
