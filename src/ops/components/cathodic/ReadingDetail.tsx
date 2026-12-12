"use client"

/**
 * ReadingDetail — potential history of the selected cathodic point.
 *
 * Reads the selection from the shared store (so map and table stay in sync).
 * The chart draws the NACE threshold bands behind the series; the Y axis is the
 * potential in volts (es-CL format), the X axis the reading date.
 */

import Link from "next/link"
import { useMemo } from "react"
import {
	LineChart,
	Line,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	ResponsiveContainer,
	ReferenceArea,
	ReferenceLine,
} from "recharts"
import {
	CATHODIC_OK,
	CATHODIC_OVERPROTECT,
	CATHODIC_WARN,
	type PipelineWorld,
} from "@/ops/lib/domain"
import type { ResolvedEntity } from "@/ops/lib/domain/resolveEntity"
import {
	extractReadingSeriesForChart,
	parsePointKey,
	pointKey,
} from "@/ops/lib/integrity/selectors"
import { evaluatePotential } from "@/ops/lib/integrity/thresholds"
import { INK_TERTIARY, CHART_FONT_MONO } from "@/ops/lib/charts/palette"
import { useSelection, EntityType } from "@/ops/store/selectionStore"
import { useAppStore } from "@/lib/store"
import { PATRULLAJE_HABILITADO } from "@/lib/features"
import { cathodicAttentionPoints, nearestCheckpointForKm } from "@/integration/cathodic-attention"
import { CrossNavLinks } from "@/ops/components/shared/CrossNavLinks"
import { ConceptInfo } from "@/ops/components/shared/ConceptInfo"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { formatDate, formatKm, formatPotential, formatShortDate, levelLabel } from "./labels"

/** Recharts takes JS color values; these mirror the ops- tokens. */
const COLORS = {
	line: "oklch(0.511 0.096 186)",
	grid: "rgba(24,24,27,0.08)",
	ok: "oklch(0.596 0.145 163.2)",
	warning: "oklch(0.666 0.179 58.3)",
	critical: "oklch(0.577 0.245 27.3)",
} as const

export interface ReadingDetailProps {
	world: PipelineWorld
}

export function ReadingDetail({ world }: ReadingDetailProps) {
	const { selectedEntityId, selectedEntityType } = useSelection()
	const selectedPointKey =
		selectedEntityType === EntityType.CATHODIC_POINT && selectedEntityId ? selectedEntityId : null

	const data = useMemo(
		() =>
			selectedPointKey
				? extractReadingSeriesForChart(world.cathodicReadings, selectedPointKey).map((pt) => ({
						timestamp: pt.timestamp.getTime(),
						potentialV: pt.potentialV,
					}))
				: [],
		[world.cathodicReadings, selectedPointKey]
	)

	const checkpoints = useAppStore((s) => s.checkpoints)
	const attentionPoint = useMemo(
		() =>
			selectedPointKey
				? (cathodicAttentionPoints(world.cathodicReadings).find(
						(p) => p.pointKey === selectedPointKey
					) ?? null)
				: null,
		[world.cathodicReadings, selectedPointKey]
	)
	const nearCheckpoint = useMemo(
		() => (attentionPoint ? nearestCheckpointForKm(attentionPoint.km, checkpoints) : null),
		[attentionPoint, checkpoints]
	)

	if (!selectedPointKey) {
		return (
			<InstrumentBezel label="Historial de potencial">
				<p className="text-muted-foreground flex min-h-56 items-center justify-center px-4 text-center text-[13px] tracking-wide uppercase">
					Selecciona un punto en el mapa o en la tabla para ver su historial
				</p>
			</InstrumentBezel>
		)
	}

	const { km } = parsePointKey(selectedPointKey)
	const latest = data.at(-1)
	const potentials = data.map((d) => d.potentialV)
	const yMin = Math.min(...potentials, CATHODIC_OVERPROTECT) - 0.05
	const yMax = Math.max(...potentials, CATHODIC_WARN) + 0.05

	const matched = world.cathodicReadings.find(
		(r) => pointKey(r.km, r.segmentId) === selectedPointKey
	)
	const entity: ResolvedEntity = {
		id: selectedPointKey,
		type: EntityType.CATHODIC_POINT,
		stationId: matched?.stationId ?? null,
	}

	return (
		<InstrumentBezel label="Historial de potencial" sublabel={`Punto PK ${formatKm(km)}`}>
			<div className="p-4">
				<div className="text-muted-foreground mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium tracking-wide uppercase">
					<span>Potencial catódico (V)</span>
					<ConceptInfo term="potencial-catodico" label="Potencial catódico" />
					<span aria-hidden="true">|</span>
					<span>Criterio -0,85 V</span>
					<ConceptInfo term="criterio-085" label="Criterio -0,85 V" />
				</div>

				{latest && (
					<p className="mb-2 font-mono text-sm tabular-nums">
						<span className="font-semibold">{formatPotential(latest.potentialV)}</span>{" "}
						<span className="text-muted-foreground text-[13px]">
							{levelLabel(evaluatePotential(latest.potentialV), latest.potentialV)} ·{" "}
							{formatDate(new Date(latest.timestamp).toISOString())}
						</span>
					</p>
				)}

				<div className="relative h-56 w-full min-w-0">
					{data.length === 0 ? (
						<p className="text-muted-foreground flex h-full items-center justify-center text-[13px] tracking-wide uppercase">
							Sin lecturas para este punto
						</p>
					) : (
						<div className="absolute inset-0">
							<ResponsiveContainer width="100%" height="100%">
								<LineChart data={data} margin={{ top: 12, right: 24, left: 4, bottom: 4 }}>
									<CartesianGrid stroke={COLORS.grid} strokeDasharray="2 4" vertical={false} />
									<ReferenceArea
										y1={CATHODIC_WARN}
										y2={yMax}
										fill={COLORS.critical}
										fillOpacity={0.08}
									/>
									<ReferenceArea
										y1={CATHODIC_OK}
										y2={CATHODIC_WARN}
										fill={COLORS.warning}
										fillOpacity={0.1}
									/>
									<ReferenceArea
										y1={CATHODIC_OVERPROTECT}
										y2={CATHODIC_OK}
										fill={COLORS.ok}
										fillOpacity={0.08}
									/>
									<ReferenceArea
										y1={yMin}
										y2={CATHODIC_OVERPROTECT}
										fill={COLORS.warning}
										fillOpacity={0.1}
									/>
									<XAxis
										dataKey="timestamp"
										type="number"
										scale="time"
										domain={["dataMin", "dataMax"]}
										tickFormatter={formatShortDate}
										tick={{ fill: INK_TERTIARY, fontSize: 13, fontFamily: CHART_FONT_MONO }}
										axisLine={{ stroke: COLORS.grid }}
										tickLine={false}
									/>
									<YAxis
										domain={[yMin, yMax]}
										tick={{ fill: INK_TERTIARY, fontSize: 13, fontFamily: CHART_FONT_MONO }}
										axisLine={false}
										tickLine={false}
										width={52}
										tickFormatter={(v: number) =>
											v.toLocaleString("es-CL", {
												minimumFractionDigits: 2,
												maximumFractionDigits: 2,
											})
										}
									/>
									<ReferenceLine y={CATHODIC_OK} stroke={COLORS.ok} strokeDasharray="4 2" />
									<ReferenceLine y={CATHODIC_WARN} stroke={COLORS.critical} strokeDasharray="4 2" />
									<Tooltip
										labelFormatter={(v) => formatShortDate(Number(v))}
										formatter={(v) => [formatPotential(Number(v)), "Potencial"]}
									/>
									<Line
										type="monotone"
										dataKey="potentialV"
										stroke={COLORS.line}
										strokeWidth={2}
										dot={false}
										isAnimationActive={false}
									/>
								</LineChart>
							</ResponsiveContainer>
						</div>
					)}
				</div>
				<p className="text-muted-foreground mt-2 text-[13px]">
					Línea verde: criterio -0,85 V. Línea roja: límite -0,75 V.
				</p>
			</div>

			{PATRULLAJE_HABILITADO && attentionPoint && (
				<div className="bg-ops-warning-bg mx-4 mb-4 rounded-md px-3 py-2 text-[13px]">
					<p className="font-semibold">Punto de atención para la próxima ronda</p>
					{nearCheckpoint ? (
						<p className="mt-1">
							{nearCheckpoint.label}
							<Link
								href="/terreno"
								className="text-primary ml-2 inline-flex min-h-11 items-center underline-offset-2 hover:underline"
							>
								Ver ronda en Terreno
							</Link>
						</p>
					) : (
						<p className="text-muted-foreground mt-1">Sin punto de control cercano (±3 km)</p>
					)}
				</div>
			)}

			<div className="px-4 pb-4">
				<CrossNavLinks entity={entity} exclude={["integrity"]} />
			</div>
		</InstrumentBezel>
	)
}
