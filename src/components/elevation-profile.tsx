"use client"

import { useMemo } from "react"
import { Area, AreaChart, CartesianGrid, ReferenceArea, ReferenceDot, XAxis, YAxis } from "recharts"

import { VERDICT_COLOR } from "@/components/executions/verdict-badge"
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@/components/ui/chart"
import { cn } from "@/lib/utils"
import { sampleElevationProfile } from "@/lib/domain/profile"
import type { Verdict } from "@/lib/domain/types"
import { CORRIDOR, NO_SIGNAL_RANGE } from "@/lib/seed/corridor"

/** Terrain in the same quiet stone as the corridor underlay on the maps. */
const chartConfig = {
	elevacion: {
		label: "Elevación (m)",
		theme: { light: "#78716c", dark: "#a8a29e" },
	},
} satisfies ChartConfig

/** No-coverage shading: same amber the offline banners use, barely there. */
const NO_SIGNAL_FILL = "#d97706"

const pad3 = (kp: number): string => String(kp).padStart(3, "0")

export interface ProfileMark {
	kp: number
	label: string
	/** Colors the stop dot by check-in verdict; null renders the quiet planned dot. */
	verdict?: Verdict | null
	/** Planned stop without any record — hollow red dot, same code as the maps. */
	missed?: boolean
}

function LegendDot({ className, style }: { className?: string; style?: React.CSSProperties }) {
	return <span aria-hidden className={cn("size-2 rounded-full", className)} style={style} />
}

/**
 * Elevation profile of a corridor stretch (§8.4): distance (KP) against
 * elevation, the no-signal segment shaded, and the stops of a route — or the
 * check-ins of an execution, colored by verdict — marked on the terrain.
 */
export function ElevationProfile({
	fromKp,
	toKp,
	marks = [],
	className,
}: {
	fromKp: number
	toKp: number
	marks?: ProfileMark[]
	className?: string
}) {
	const data = useMemo(
		() =>
			sampleElevationProfile(CORRIDOR, { fromKp, toKp, stepKm: 1 }).map((point) => ({
				kp: point.kp,
				elevacion: point.elevation,
			})),
		[fromKp, toKp]
	)

	/** Ticks at the named milestones of the stretch — the kps people say aloud. */
	const ticks = useMemo(
		() => CORRIDOR.filter((m) => m.kp >= fromKp && m.kp <= toKp).map((m) => m.kp),
		[fromKp, toKp]
	)

	const noSignalFrom = Math.max(fromKp, NO_SIGNAL_RANGE.fromKp)
	const noSignalTo = Math.min(toKp, NO_SIGNAL_RANGE.toKp)
	const hasNoSignal = noSignalFrom < noSignalTo

	const hasPlanned = marks.some((m) => !m.missed && (m.verdict === null || m.verdict === undefined))
	const shownVerdicts = new Set(
		marks.filter((m) => m.verdict != null).map((m) => m.verdict as Verdict)
	)
	const hasMissed = marks.some((m) => m.missed)

	return (
		<div className={cn("flex flex-col gap-2", className)}>
			<ChartContainer config={chartConfig} className="h-44 w-full">
				<AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
					<CartesianGrid vertical={false} />
					<XAxis
						dataKey="kp"
						type="number"
						domain={[fromKp, toKp]}
						ticks={ticks}
						tickFormatter={(kp: number) => `KP ${pad3(kp)}`}
						tickLine={false}
						axisLine={false}
						tickMargin={8}
						fontSize={11}
					/>
					<YAxis
						domain={[0, "dataMax + 100"]}
						tickLine={false}
						axisLine={false}
						width={40}
						fontSize={11}
					/>
					{hasNoSignal && (
						<ReferenceArea
							x1={noSignalFrom}
							x2={noSignalTo}
							fill={NO_SIGNAL_FILL}
							fillOpacity={0.08}
							stroke={NO_SIGNAL_FILL}
							strokeOpacity={0.25}
							strokeDasharray="4 4"
							label={{
								value: "Sin cobertura",
								position: "insideTop",
								fontSize: 10,
								fill: NO_SIGNAL_FILL,
							}}
						/>
					)}
					<ChartTooltip
						content={
							<ChartTooltipContent labelFormatter={(label) => `KP ${pad3(Number(label))}`} />
						}
					/>
					<Area
						dataKey="elevacion"
						type="monotone"
						stroke="var(--color-elevacion)"
						strokeWidth={1.5}
						fill="var(--color-elevacion)"
						fillOpacity={0.15}
						isAnimationActive={false}
					/>
					{data.length > 0 &&
						marks.map((mark) => {
							const elevation =
								data.find((p) => p.kp === mark.kp)?.elevacion ??
								data.reduce((best, p) =>
									Math.abs(p.kp - mark.kp) < Math.abs(best.kp - mark.kp) ? p : best
								).elevacion
							return mark.missed ? (
								<ReferenceDot
									key={`${mark.kp}-${mark.label}`}
									x={mark.kp}
									y={elevation}
									r={4}
									fill="var(--background)"
									stroke="#dc2626"
									strokeWidth={1.5}
									strokeDasharray="2 2"
								/>
							) : (
								<ReferenceDot
									key={`${mark.kp}-${mark.label}`}
									x={mark.kp}
									y={elevation}
									r={mark.verdict ? 4 : 2.5}
									fill={mark.verdict ? VERDICT_COLOR[mark.verdict] : "var(--muted-foreground)"}
									fillOpacity={mark.verdict ? 1 : 0.55}
									stroke={mark.verdict ? "var(--background)" : "none"}
									strokeWidth={mark.verdict ? 1 : 0}
								/>
							)
						})}
				</AreaChart>
			</ChartContainer>

			<ul className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11px]">
				{hasPlanned && (
					<li className="flex items-center gap-1.5">
						<LegendDot className="bg-muted-foreground/55 size-1.5" />
						Punto de control
					</li>
				)}
				{shownVerdicts.has("VERIFIED") && (
					<li className="flex items-center gap-1.5">
						<LegendDot style={{ backgroundColor: VERDICT_COLOR.VERIFIED }} />
						Verificado
					</li>
				)}
				{(shownVerdicts.has("WEAK") || shownVerdicts.has("MANUAL")) && (
					<li className="flex items-center gap-1.5">
						<LegendDot style={{ backgroundColor: VERDICT_COLOR.WEAK }} />
						Débil / manual
					</li>
				)}
				{shownVerdicts.has("SUSPECT") && (
					<li className="flex items-center gap-1.5">
						<LegendDot style={{ backgroundColor: VERDICT_COLOR.SUSPECT }} />
						Sospechoso
					</li>
				)}
				{hasMissed && (
					<li className="flex items-center gap-1.5">
						<LegendDot className="border border-dashed border-red-600 bg-transparent" />
						Punto sin registro
					</li>
				)}
				{hasNoSignal && (
					<li className="flex items-center gap-1.5">
						<span
							aria-hidden
							className="size-2 rounded-[2px] border border-dashed border-amber-600/60 bg-amber-600/15"
						/>
						Tramo sin cobertura celular
					</li>
				)}
			</ul>
		</div>
	)
}
