"use client"

/**
 * PipelineMap — latest potential of every cathodic point along the line.
 *
 * X is the pipeline PK (km); Y is the measured potential in volts, drawn over
 * the NACE threshold bands (protected / marginal / unprotected / overprotected).
 * Below the plot sit the PK axis, the rectifiers and the stations.
 *
 * Label placement reuses the shared helpers (no private copy):
 *   - stations: buildCollisionFreeStationLabels (lib/diagrams/stationLabels)
 *   - rectifier tags: allocateAnchorAwareLanes (lib/diagrams/layout)
 * Only top-level stations are drawn (facilities inside Terminal Costa share its
 * km and would stack on the same label).
 *
 * Below `sm` the SVG keeps a 1080 px minimum width inside a horizontal scroll,
 * so every label stays at its 11 px size; a visible hint says so.
 */

import { useMemo } from "react"
import {
	AlertLevel,
	CATHODIC_OK,
	CATHODIC_OVERPROTECT,
	CATHODIC_WARN,
	EquipmentType,
	type PipelineWorld,
} from "@/ops/lib/domain"
import { allocateAnchorAwareLanes, kmToX } from "@/ops/lib/diagrams/layout"
import { evaluatePotential } from "@/ops/lib/integrity/thresholds"
import { groupReadingsByKm } from "@/ops/lib/integrity/selectors"
import { useSelectionStore, EntityType } from "@/ops/store/selectionStore"
import { buildCollisionFreeStationLabels } from "@/ops/lib/diagrams/stationLabels"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { ConceptInfo } from "@/ops/components/shared/ConceptInfo"
import { ScrollHint } from "@/ops/components/shared/ScrollHint"
import { shortStationName } from "@/ops/components/shared/stationName"
import { formatPk } from "@/ops/lib/format"
import { BAND_LABELS, formatKm, formatPotential, levelLabel } from "./labels"

// ============================================================================
// Geometry (SVG user units == px at the 1080 px minimum width)
// ============================================================================

const VB_WIDTH = 1080
/** Left gutter holds the band names; right gutter keeps the last marker clear. */
const PAD_LEFT = 124
const PAD_RIGHT = 40
const PLOT_TOP = 8
const PLOT_HEIGHT = 160
const PLOT_BOTTOM = PLOT_TOP + PLOT_HEIGHT
const KM_LABEL_Y = PLOT_BOTTOM + 22
const RECT_LABELS_TOP = PLOT_BOTTOM + 44
const LANE_HEIGHT = 16
const CHAR_WIDTH = 6.6 // 11 px monospace
const MARKER_R = 5
const HIT_R = 10
const FONT_MONO = "var(--font-geist-mono), monospace"

const LEVEL_FILL: Record<string, string> = {
	[AlertLevel.OK]: "var(--ops-ok)",
	[AlertLevel.WARNING]: "var(--ops-warning)",
	[AlertLevel.CRITICAL]: "var(--ops-critical)",
}

export interface PipelineMapProps {
	world: PipelineWorld
	selectedPointKey: string | null
}

interface Marker {
	key: string
	km: number
	potentialV: number
	level: AlertLevel
}

// ============================================================================
// Component
// ============================================================================

export function PipelineMap({ world, selectedPointKey }: PipelineMapProps) {
	const selectEntity = useSelectionStore((s) => s.selectEntity)

	const markers = useMemo<Marker[]>(
		() =>
			Array.from(groupReadingsByKm(world.cathodicReadings).entries()).map(([key, readings]) => {
				const latest = [...readings].sort((a, b) => a.takenAt.localeCompare(b.takenAt)).at(-1)!
				return {
					key,
					km: latest.km,
					potentialV: latest.potentialV,
					level: evaluatePotential(latest.potentialV),
				}
			}),
		[world.cathodicReadings]
	)

	const totalKm = world.pipeline.totalLengthKm
	/** PK → x, mapped onto the plot area between the two gutters. */
	const xOfKm = (km: number) => PAD_LEFT + kmToX(km, 0, totalKm, VB_WIDTH - PAD_LEFT - PAD_RIGHT, 0)

	// Potential domain: always contains every band edge and every marker.
	const potentials = markers.map((m) => m.potentialV)
	const vTop = Math.max(CATHODIC_WARN + 0.1, ...potentials.map((v) => v + 0.03))
	const vBottom = Math.min(CATHODIC_OVERPROTECT - 0.25, ...potentials.map((v) => v - 0.03))
	const yOf = (v: number) => PLOT_TOP + ((vTop - v) / (vTop - vBottom)) * PLOT_HEIGHT

	const bands = [
		{
			id: "critical",
			label: BAND_LABELS.critical,
			from: vTop,
			to: CATHODIC_WARN,
			fill: "var(--ops-critical-bg)",
		},
		{
			id: "marginal",
			label: BAND_LABELS.marginal,
			from: CATHODIC_WARN,
			to: CATHODIC_OK,
			fill: "var(--ops-warning-bg)",
		},
		{
			id: "protected",
			label: BAND_LABELS.protected,
			from: CATHODIC_OK,
			to: CATHODIC_OVERPROTECT,
			fill: "var(--ops-ok-bg)",
		},
		{
			id: "overprotected",
			label: BAND_LABELS.overprotected,
			from: CATHODIC_OVERPROTECT,
			to: vBottom,
			fill: "var(--ops-warning-bg)",
		},
	]

	// Stations (top level only) and their collision-free labels.
	const stations = world.stations.filter((s) => !s.parentId)
	const stationLabels = buildCollisionFreeStationLabels(stations, (station) => xOfKm(station.km), {
		left: 0,
		right: VB_WIDTH,
	})
	const stationLabelById = new Map(stationLabels.map((p) => [p.stationId, p]))
	const stationLaneCount = Math.max(1, ...stationLabels.map((p) => p.lane + 1))

	// Rectifiers grouped per station: one label per group (tag, or ×N).
	const rectifierGroups = useMemo(() => {
		const stationKmById = new Map(world.stations.map((s) => [s.id, s.km]))
		const byKm = new Map<number, string[]>()
		for (const eq of world.equipment) {
			if (eq.type !== EquipmentType.RECTIFIER) continue
			const km = stationKmById.get(eq.stationId)
			if (km === undefined) continue
			byKm.set(km, [...(byKm.get(km) ?? []), eq.tag])
		}
		return Array.from(byKm.entries()).map(([km, tags]) => ({
			km,
			tags,
			label: tags.length === 1 ? tags[0] : `×${tags.length}`,
		}))
	}, [world.equipment, world.stations])

	const rectifierPlacements = allocateAnchorAwareLanes(
		rectifierGroups.map((g) => ({
			id: String(g.km),
			x: xOfKm(g.km),
			width: Math.max(20, g.label.length * CHAR_WIDTH),
		})),
		{ left: 0, right: VB_WIDTH }
	)
	const rectifierPlacementById = new Map(rectifierPlacements.map((p) => [p.id, p]))
	const rectifierLaneCount =
		rectifierGroups.length === 0 ? 0 : Math.max(...rectifierPlacements.map((p) => p.lane + 1))

	const trackY = RECT_LABELS_TOP + rectifierLaneCount * LANE_HEIGHT + 10
	const stationLabelsTop = trackY + 26
	const viewHeight = stationLabelsTop + (stationLaneCount - 1) * LANE_HEIGHT + 12

	// PK axis ticks: minor every 10 km, major (numbered) every 50 km.
	const ticks: Array<{ km: number; major: boolean }> = []
	for (let km = 0; km <= totalKm; km += 10) ticks.push({ km, major: km % 50 === 0 })

	const select = (key: string) => selectEntity(key, EntityType.CATHODIC_POINT)

	return (
		<InstrumentBezel label="Mapa de protección catódica" sublabel={`PK 0 → PK ${totalKm}`}>
			<ScrollHint />
			<div className="overflow-x-auto px-3 pb-2">
				<svg
					viewBox={`0 0 ${VB_WIDTH} ${viewHeight}`}
					preserveAspectRatio="xMidYMid meet"
					role="group"
					aria-labelledby="cathodic-map-title"
					className="block w-full min-w-[1080px]"
					style={{ aspectRatio: `${VB_WIDTH} / ${viewHeight}` }}
				>
					<title id="cathodic-map-title">Mapa de protección catódica por PK</title>

					{/* NACE threshold bands */}
					{bands.map((band) => (
						<g key={band.id}>
							<rect
								x={PAD_LEFT}
								y={yOf(band.from)}
								width={VB_WIDTH - PAD_LEFT - PAD_RIGHT}
								height={yOf(band.to) - yOf(band.from)}
								fill={band.fill}
							/>
							<text
								x={PAD_LEFT - 8}
								y={(yOf(band.from) + yOf(band.to)) / 2 + 4}
								textAnchor="end"
								fontSize={11}
								fontFamily={FONT_MONO}
								fill="var(--ops-ink-secondary)"
							>
								{band.label}
							</text>
						</g>
					))}

					{/* Threshold lines */}
					{[CATHODIC_WARN, CATHODIC_OK, CATHODIC_OVERPROTECT].map((v) => (
						<line
							key={v}
							x1={PAD_LEFT}
							x2={VB_WIDTH - PAD_RIGHT}
							y1={yOf(v)}
							y2={yOf(v)}
							stroke="var(--ops-border-strong)"
							strokeDasharray="4 3"
							strokeWidth={1}
						/>
					))}

					{/* PK axis */}
					<line
						x1={PAD_LEFT}
						x2={VB_WIDTH - PAD_RIGHT}
						y1={PLOT_BOTTOM}
						y2={PLOT_BOTTOM}
						stroke="var(--ops-border-strong)"
						strokeWidth={1.5}
					/>
					<text
						x={PAD_LEFT - 8}
						y={KM_LABEL_Y}
						textAnchor="end"
						fontSize={11}
						fontFamily={FONT_MONO}
						fill="var(--ops-ink-tertiary)"
					>
						PK (km)
					</text>
					{ticks.map(({ km, major }) => (
						<g key={km}>
							<line
								x1={xOfKm(km)}
								x2={xOfKm(km)}
								y1={PLOT_BOTTOM}
								y2={PLOT_BOTTOM + (major ? 8 : 4)}
								stroke="var(--ops-border-strong)"
								strokeWidth={major ? 1.5 : 0.75}
							/>
							{major && (
								<text
									x={xOfKm(km)}
									y={KM_LABEL_Y}
									textAnchor="middle"
									fontSize={11}
									fontFamily={FONT_MONO}
									fill="var(--ops-ink-tertiary)"
								>
									{km}
								</text>
							)}
						</g>
					))}

					{/* Pipe track with rectifiers and stations */}
					<line
						x1={PAD_LEFT}
						x2={VB_WIDTH - PAD_RIGHT}
						y1={trackY}
						y2={trackY}
						stroke="var(--ops-border-strong)"
						strokeWidth={3}
					/>
					{rectifierGroups.map((g) => {
						const placement = rectifierPlacementById.get(String(g.km))
						if (!placement) return null
						const x = xOfKm(g.km)
						return (
							<g key={g.km}>
								<title>{`Rectificador${g.tags.length > 1 ? "es" : ""}: ${g.tags.join(", ")}`}</title>
								{g.tags.map((tag, i) => {
									const offset = i === 0 ? 0 : (i % 2 === 1 ? 1 : -1) * Math.ceil(i / 2) * 10
									return (
										<rect
											key={tag}
											x={x + offset - 4}
											y={trackY - 4}
											width={8}
											height={8}
											fill="var(--ops-warning)"
											transform={`rotate(45, ${x + offset}, ${trackY})`}
										/>
									)
								})}
								<text
									x={placement.x}
									y={RECT_LABELS_TOP + placement.lane * LANE_HEIGHT}
									textAnchor={placement.textAnchor}
									fontSize={11}
									fontFamily={FONT_MONO}
									fill="var(--ops-warning)"
								>
									{g.label}
								</text>
							</g>
						)
					})}
					{stations.map((station) => {
						const placement = stationLabelById.get(station.id)
						if (!placement) return null
						const x = xOfKm(station.km)
						return (
							<g key={station.id}>
								<title>{`${station.name} · PK ${formatPk(station.km)}`}</title>
								<circle
									cx={x}
									cy={trackY}
									r={5.5}
									fill="var(--ops-surface-raised)"
									stroke="var(--ops-border-strong)"
									strokeWidth={1.5}
								/>
								<text
									x={placement.x}
									y={stationLabelsTop + placement.lane * LANE_HEIGHT}
									textAnchor={placement.textAnchor}
									fontSize={11}
									fontWeight={500}
									fontFamily={FONT_MONO}
									fill="var(--ops-ink-secondary)"
								>
									{shortStationName(station.name)}
									<tspan dx={4} fontWeight={400} fill="var(--ops-ink-tertiary)">
										· PK {formatPk(station.km)}
									</tspan>
								</text>
							</g>
						)
					})}

					{/* Cathodic points: latest potential at its PK */}
					{markers.map((m) => {
						const x = xOfKm(m.km)
						const y = yOf(m.potentialV)
						const active = selectedPointKey === m.key
						const name = `Punto PK ${formatKm(m.km)} · ${formatPotential(m.potentialV)} · ${levelLabel(m.level, m.potentialV)}`
						return (
							<g
								key={m.key}
								role="button"
								tabIndex={0}
								aria-label={name}
								aria-pressed={active}
								className="group cursor-pointer outline-none"
								onClick={() => select(m.key)}
								onKeyDown={(e) => {
									if (e.key === "Enter" || e.key === " ") {
										e.preventDefault()
										select(m.key)
									}
								}}
							>
								<title>{name}</title>
								<circle cx={x} cy={y} r={HIT_R} fill="transparent" />
								<circle
									cx={x}
									cy={y}
									r={MARKER_R + 4}
									fill="none"
									stroke="var(--foreground)"
									strokeWidth={2}
									className={active ? "" : "opacity-0 group-focus-visible:opacity-100"}
								/>
								<circle
									cx={x}
									cy={y}
									r={MARKER_R}
									fill={LEVEL_FILL[m.level]}
									stroke="var(--card)"
									strokeWidth={1.5}
								/>
							</g>
						)
					})}
				</svg>
			</div>

			{/* Legend + concept hints: plain HTML so it wraps on phones. */}
			<div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-4 py-2 text-[11px] font-medium tracking-wide uppercase">
				<span className="flex items-center gap-1.5">
					<span aria-hidden="true" className="bg-ops-ok inline-block size-2.5 rounded-full" />
					Protegido ≤ -0,85 V
				</span>
				<span className="flex items-center gap-1.5">
					<span aria-hidden="true" className="bg-ops-warning inline-block size-2.5 rounded-full" />
					Advertencia
				</span>
				<span className="flex items-center gap-1.5">
					<span aria-hidden="true" className="bg-ops-critical inline-block size-2.5 rounded-full" />
					Sin protección &gt; -0,75 V
				</span>
				<span className="flex items-center gap-1">
					Rectificador
					<ConceptInfo term="rectificador" label="Rectificador" />
				</span>
				<span className="flex items-center gap-1">
					Punto catódico
					<ConceptInfo term="punto-catodico" label="Punto catódico" />
				</span>
				<span className="flex items-center gap-1">
					Progresiva (PK)
					<ConceptInfo term="progresiva" label="Progresiva" />
				</span>
			</div>
		</InstrumentBezel>
	)
}
