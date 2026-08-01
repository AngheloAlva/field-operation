"use client"

import { useMemo } from "react"
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card"
import {
	ChartContainer,
	ChartLegend,
	ChartLegendContent,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@/components/ui/chart"
import { formatDay } from "@/lib/labels"
import { useAppStore } from "@/lib/store"
import { selectIntegrityTrend } from "@/lib/store/selectors"

/**
 * Series colors, validated for both surfaces (adjacent-pair CVD and
 * normal-vision separation): integrity in the app's emerald, severe flags in
 * red-700 and quality flags in amber-600 — the same red/amber convention the
 * anomaly tray uses.
 */
const integrityConfig = {
	integridad: {
		label: "Integridad promedio",
		theme: { light: "#059669", dark: "#10b981" },
	},
} satisfies ChartConfig

const flagsConfig = {
	graves: {
		label: "Graves (fraude)",
		theme: { light: "#b91c1c", dark: "#b91c1c" },
	},
	calidad: {
		label: "De calidad",
		theme: { light: "#d97706", dark: "#d97706" },
	},
} satisfies ChartConfig

function useTrendData() {
	const trend = useAppStore(selectIntegrityTrend)
	return useMemo(
		() =>
			trend.map((bucket) => ({
				label: formatDay(bucket.start),
				range: `Semana del ${formatDay(bucket.start)} al ${formatDay(bucket.end)}`,
				integridad: bucket.averageIntegrity,
				graves: bucket.severeFlagCount,
				calidad: bucket.flagCount - bucket.severeFlagCount,
			})),
		[trend]
	)
}

/** Weekly average integrity index over the observation window. */
export function IntegrityTrendChart() {
	const data = useTrendData()

	return (
		<Card className="gap-4">
			<CardHeader>
				<CardTitle className="text-sm">Índice de integridad por semana</CardTitle>
				<CardDescription className="text-xs">
					Promedio semanal de las rondas evaluadas · últimas 11 semanas
				</CardDescription>
			</CardHeader>
			<CardContent>
				<ChartContainer config={integrityConfig} className="h-56 w-full">
					<LineChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
						<CartesianGrid vertical={false} />
						<XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" />
						<YAxis
							domain={[0, 100]}
							ticks={[0, 25, 50, 75, 100]}
							tickLine={false}
							axisLine={false}
							width={32}
						/>
						<ChartTooltip
							content={
								<ChartTooltipContent
									labelFormatter={(_, payload) => payload?.[0]?.payload?.range ?? ""}
								/>
							}
						/>
						<Line
							dataKey="integridad"
							type="monotone"
							stroke="var(--color-integridad)"
							strokeWidth={2}
							dot={false}
							activeDot={{ r: 4 }}
							connectNulls
						/>
					</LineChart>
				</ChartContainer>
			</CardContent>
		</Card>
	)
}

/** Weekly flag counts, split into fraud-grade and quality flags. */
export function FlagsTrendChart() {
	const data = useTrendData()

	return (
		<Card className="gap-4">
			<CardHeader>
				<CardTitle className="text-sm">Banderas por semana</CardTitle>
				<CardDescription className="text-xs">
					Graves: indicios de fraude · De calidad: señales de proceso y GPS
				</CardDescription>
			</CardHeader>
			<CardContent>
				<ChartContainer config={flagsConfig} className="h-56 w-full">
					<BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
						<CartesianGrid vertical={false} />
						<XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" />
						<YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
						<ChartTooltip
							content={
								<ChartTooltipContent
									labelFormatter={(_, payload) => payload?.[0]?.payload?.range ?? ""}
								/>
							}
						/>
						<ChartLegend content={<ChartLegendContent />} />
						<Bar dataKey="graves" stackId="flags" fill="var(--color-graves)" />
						<Bar dataKey="calidad" stackId="flags" fill="var(--color-calidad)" radius={[3, 3, 0, 0]} />
					</BarChart>
				</ChartContainer>
			</CardContent>
		</Card>
	)
}
