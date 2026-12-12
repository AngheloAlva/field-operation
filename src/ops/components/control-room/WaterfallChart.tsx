"use client"

/**
 * WaterfallChart — TRUE per-shipper cumulative delta waterfall.
 * SR-010: ComposedChart + Bar + Cell (invisible base + visible delta).
 * UI copy: Spanish. Light-theme color constants (no CSS vars in Recharts props).
 */

import { useMemo } from "react"
import {
	ComposedChart,
	Bar,
	Cell,
	LabelList,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	ResponsiveContainer,
	ReferenceLine,
} from "recharts"
import { buildWaterfallData, formatWaterfallTick } from "@/ops/lib/charts/waterfall"
import type { WaterfallEntry, WaterfallInput } from "@/ops/lib/charts/waterfall"
import type { ComplianceBand } from "@/ops/lib/volumetrics/compliance"
import {
	STATUS_OK,
	ALARM_RED,
	STATUS_WARNING,
	INK_TERTIARY,
	CHART_FONT_MONO,
} from "@/ops/lib/charts/palette"
import { ConceptInfo } from "@/ops/components/shared/ConceptInfo"

// ============================================================================
// CHART COLORS
// ============================================================================

/** Map ComplianceBand → Recharts fill color (JS value, SR-015 req 6). */
const BAND_COLOR: Record<ComplianceBand, string> = {
	ok: STATUS_OK,
	warning: STATUS_WARNING,
	critical: ALARM_RED,
}

const COLORS = {
	axis: INK_TERTIARY,
	grid: "rgba(24,24,27,0.08)",
	invisible: "transparent",
	referenceLine: "rgba(24,24,27,0.2)",
	tooltip: "#ffffff",
	tooltipBorder: "rgba(24,24,27,0.13)",
	zeroLine: "rgba(24,24,27,0.35)",
} as const

// ============================================================================
// TOOLTIP
// ============================================================================

interface TooltipPayloadEntry {
	payload: WaterfallEntry & { displayDelta: number }
	dataKey: string
	value: number
}

interface CustomTooltipProps {
	active?: boolean
	payload?: TooltipPayloadEntry[]
	label?: string
}

function formatM3(value: number): string {
	const sign = value >= 0 ? "+" : ""
	return `${sign}${value.toLocaleString("es-CL", { maximumFractionDigits: 0 })} m³`
}

function CustomTooltip({ active, payload, label }: CustomTooltipProps) {
	if (!active || !payload?.length) return null

	// Find the delta entry (not the base)
	const entry = payload.find((p) => p.dataKey === "displayDelta")
	if (!entry) return null

	const data = entry.payload
	const color = BAND_COLOR[data.band]

	return (
		<div
			className="bg-popover min-w-[140px] rounded-lg border p-3 shadow-md"
			style={{
				backgroundColor: COLORS.tooltip,
				borderColor: COLORS.tooltipBorder,
				fontFamily: "var(--font-geist-mono), monospace",
				fontSize: 13,
			}}
		>
			<p
				className="mb-1.5 text-[13px] font-medium tracking-wide uppercase"
				style={{ color: INK_TERTIARY }}
			>
				{label}
			</p>
			<p style={{ color }}>Diferencia: {formatM3(data.waterfallDelta)}</p>
		</div>
	)
}

// ============================================================================
// PROPS
// ============================================================================

/** ConceptInfo affordance shown next to the panel heading. */
export interface WaterfallConcept {
	term: string
	label: string
}

/** Default header concepts — SR-010 compliance mode. */
const DEFAULT_CONCEPTS: WaterfallConcept[] = [
	{ term: "cumplimiento", label: "Cumplimiento" },
	{ term: "cargador", label: "Cargador" },
	{ term: "programa", label: "Programa" },
]

export interface WaterfallChartProps {
	/** Compliance inputs — the chart derives deltas/bands (SR-010 default mode). */
	inputs?: WaterfallInput[]
	/**
	 * Pre-built entries with deltas, bands and cumulative bases (MV-15 custody
	 * mode — see buildWaterfallFromDeltas). Takes precedence over `inputs`.
	 */
	entries?: WaterfallEntry[]
	/** Panel heading (also the section's accessible name). */
	title?: string
	/** Keep the title for assistive tech only, when a panel frame already shows it. */
	hideTitle?: boolean
	/** Unit legend at the right of the header. */
	unitLabel?: string
	/** ConceptInfo affordances next to the heading. */
	concepts?: WaterfallConcept[]
}

// ============================================================================
// COMPONENT
// ============================================================================

/**
 * WaterfallChart renders a TRUE waterfall per shipper.
 * Uses ComposedChart + stacked Bars: invisible `base` + visible `displayDelta`.
 * Cell colors map compliance band to palette constants.
 * SR-010. Header + data source are configurable so the custody-difference
 * panel (MV-15) reuses the same chart with pre-built entries.
 */
/** Legal-form suffixes dropped from axis labels (the tooltip keeps the full name). */
const LEGAL_SUFFIX = /\s+(S\.A\.|SpA|Ltda\.?|S\.A)$/i

/** X-axis tick: angled so every shipper name fits, even on a phone. */
function AngledTick(props: { x?: number; y?: number; payload?: { value: string } }) {
	const { x = 0, y = 0, payload } = props
	const text = (payload?.value ?? "").replace(LEGAL_SUFFIX, "")
	return (
		<g transform={`translate(${x},${y + 6})`}>
			<text
				transform="rotate(-30)"
				textAnchor="end"
				fill={COLORS.axis}
				fontSize={13}
				fontFamily={CHART_FONT_MONO}
			>
				{text}
			</text>
		</g>
	)
}

export function WaterfallChart({
	inputs,
	entries: prebuiltEntries,
	title = "Cumplimiento por cargador",
	hideTitle = false,
	unitLabel = "Δreal − programa · m³",
	concepts = DEFAULT_CONCEPTS,
}: WaterfallChartProps) {
	// Memoize waterfall data — includes cumulative bases
	const data = useMemo(() => {
		const entries = prebuiltEntries ?? buildWaterfallData(inputs ?? [])
		// Recharts stacked Bar needs two separate dataKeys.
		// `base` = invisible stack base; `displayDelta` = visible bar.
		// For negative deltas, we need to handle them as absolute values stacked from base.
		return entries.map((e) => ({
			...e,
			// displayDelta is always the absolute value — direction handled by base position
			// For a proper waterfall with negatives we use the signed waterfallDelta directly,
			// and set the base to the lower of (base + delta, base).
			waterfallBase: e.waterfallDelta >= 0 ? e.base : e.base + e.waterfallDelta,
			displayDelta: Math.abs(e.waterfallDelta),
		}))
	}, [inputs, prebuiltEntries])

	const isEmpty = data.length === 0

	return (
		<section className="flex flex-col gap-3 p-4" aria-label={title}>
			{/* Panel header */}
			<header className="flex items-center justify-between">
				<div className="flex items-center gap-1.5">
					<h2
						className={
							hideTitle
								? "sr-only"
								: "text-muted-foreground text-[13px] font-medium tracking-wide uppercase"
						}
						style={{ fontFamily: "var(--font-geist-mono), monospace" }}
					>
						{title}
					</h2>
					{concepts.map((concept) => (
						<ConceptInfo key={concept.term} term={concept.term} label={concept.label} />
					))}
				</div>
				<span
					className="text-muted-foreground text-[13px]"
					style={{ fontFamily: "var(--font-geist-mono), monospace" }}
				>
					{unitLabel}
				</span>
			</header>

			{/* Chart */}
			<div className="h-64 w-full">
				{isEmpty ? (
					<div className="flex h-full items-center justify-center">
						<p
							className="text-muted-foreground text-[13px] tracking-wide uppercase"
							style={{ fontFamily: "var(--font-geist-mono), monospace" }}
						>
							Sin datos de cargadores
						</p>
					</div>
				) : (
					<ResponsiveContainer width="100%" height="100%">
						<ComposedChart data={data} margin={{ top: 20, right: 8, left: 8, bottom: 4 }}>
							<CartesianGrid strokeDasharray="2 4" stroke={COLORS.grid} vertical={false} />
							<XAxis
								dataKey="label"
								interval={0}
								height={84}
								tick={<AngledTick />}
								axisLine={{ stroke: COLORS.grid }}
								tickLine={false}
							/>
							<YAxis
								tick={{
									fill: COLORS.axis,
									fontSize: 13,
									fontFamily: CHART_FONT_MONO,
								}}
								axisLine={false}
								tickLine={false}
								width={64}
								tickFormatter={formatWaterfallTick}
								domain={[(dataMin: number) => dataMin, (dataMax: number) => dataMax * 1.15]}
							/>
							<Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(24,24,27,0.04)" }} />
							{/* Zero reference line */}
							<ReferenceLine y={0} stroke={COLORS.zeroLine} strokeWidth={1} />
							{/* Invisible base bar — creates the floating effect */}
							<Bar dataKey="waterfallBase" stackId="waterfall" fill={COLORS.invisible} radius={0} />
							{/* Visible delta bar — colored per compliance band (SR-010 req 2–4) */}
							<Bar
								dataKey="displayDelta"
								stackId="waterfall"
								radius={0}
								name="Diferencia vs programa"
							>
								{data.map((entry, index) => (
									<Cell
										key={`cell-${entry.shipperId}-${index}`}
										fill={BAND_COLOR[entry.band]}
										fillOpacity={0.85}
									/>
								))}
								{/* Persistent signed label on each bar — same value as tooltip (SR-010) */}
								<LabelList
									dataKey="waterfallDelta"
									position="top"
									formatter={(value: unknown) => (typeof value === "number" ? formatM3(value) : "")}
									style={{
										fill: INK_TERTIARY,
										fontSize: 13,
										fontFamily: CHART_FONT_MONO,
									}}
								/>
							</Bar>
						</ComposedChart>
					</ResponsiveContainer>
				)}
			</div>
		</section>
	)
}
