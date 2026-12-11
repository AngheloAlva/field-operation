"use client"

/**
 * AnnunciatorPanel — alarm-annunciator matrix, one cell per station.
 *
 * A labeled header with a live tally, then a bordered grid of cells:
 *   - Nominal cells stay quiet (card surface, small green lamp).
 *   - Warning cells tint amber.
 *   - Critical cells tint red and pulse the lamp (unless reduced motion).
 *
 * Live: single useShallow subscription over tankLevels, one useMemo.
 * Click-to-select-station is preserved. Facilities inside a station (Terminal
 * Costa's tank yard, plant and berth) are not stations on the KP axis, so they
 * get no cell of their own.
 */

import { shortStationName } from "@/ops/components/shared/stationName"
import { useMemo } from "react"
import { useShallow } from "zustand/react/shallow"
import { useSimulationStore } from "@/ops/store/simulationStore"
import { useSelectionStore, EntityType } from "@/ops/store/selectionStore"
import { AlertLevel } from "@/ops/lib/domain"
import type { PipelineWorld, Station, Tank } from "@/ops/lib/domain"
import { tankRatioToLevel } from "@/ops/lib/simulation/tankLevel"
import { StatusIcon } from "@/ops/components/shared/StatusIcon"
import { cn } from "@/ops/lib/cn"

// ============================================================================
// TYPES
// ============================================================================

interface AnnunciatorPanelProps {
	world: PipelineWorld
}

interface StationStatus {
	station: Station
	tanks: Tank[]
	status: AlertLevel
	maxFillPct: number | null
}

// ============================================================================
// HELPERS
// ============================================================================

const STATUS_LABEL: Record<AlertLevel, string> = {
	OK: "nominal",
	WARNING: "precaución",
	CRITICAL: "alarma",
}

const CELL_TONE: Record<AlertLevel, string> = {
	OK: "bg-card hover:bg-muted/60",
	WARNING: "bg-ops-warning-bg hover:bg-ops-warning/15",
	CRITICAL: "bg-ops-critical-bg hover:bg-ops-critical/15",
}

const METRIC_TONE: Record<AlertLevel, string> = {
	OK: "text-foreground",
	WARNING: "text-ops-warning",
	CRITICAL: "text-ops-critical",
}

// ============================================================================
// ANNUNCIATOR CELL — a single backlit tile
// ============================================================================

interface AnnunciatorCellProps {
	stationStatus: StationStatus
	isSelected: boolean
	onSelect: (id: string) => void
}

function AnnunciatorCell({ stationStatus, isSelected, onSelect }: AnnunciatorCellProps) {
	const { station, tanks, status, maxFillPct } = stationStatus
	const fillDisplay = maxFillPct !== null ? `${maxFillPct.toFixed(0)}%` : "—"
	const tankCount = tanks.length

	return (
		<button
			type="button"
			className={cn(
				// Cells grow to fill their row, so an odd count leaves no empty tile.
				"flex min-h-14 min-w-0 grow basis-[calc(50%-1px)] flex-col justify-between gap-1.5 px-3 py-2.5 text-left transition-colors sm:basis-[calc(33.333%-1px)] lg:basis-[calc(20%-1px)]",
				"focus-visible:outline-primary focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2",
				CELL_TONE[status],
				isSelected && "ring-primary ring-2 ring-inset"
			)}
			onClick={() => onSelect(station.id)}
			aria-label={`${station.name}, estado ${STATUS_LABEL[status]}, llenado ${fillDisplay}`}
			aria-pressed={isSelected}
		>
			<div className="flex items-center justify-between gap-1.5">
				<span className="text-muted-foreground truncate text-[11px] font-medium">
					{shortStationName(station.name)}
				</span>
				<StatusIcon status={status} size={12} decorative />
			</div>

			<div className="flex items-baseline justify-between gap-1.5">
				<span
					className={cn(
						"font-mono text-lg leading-none font-semibold tabular-nums",
						METRIC_TONE[status]
					)}
				>
					{fillDisplay}
				</span>
				<span className="text-muted-foreground font-mono text-[11px] tabular-nums">
					{tankCount > 0 ? `${tankCount} TK` : "— TK"}
				</span>
			</div>
		</button>
	)
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

/**
 * AnnunciatorPanel renders the recessed annunciator band: labeled edge with a
 * live tally + the flush backlit cell grid. One subscription, one useMemo.
 */
export function AnnunciatorPanel({ world }: AnnunciatorPanelProps) {
	// Single store subscription — shallow equality prevents render storms
	const tankLevels = useSimulationStore(useShallow((s) => s.tankLevels))

	// Selection
	const selectEntity = useSelectionStore((s) => s.selectEntity)
	const selectedEntityId = useSelectionStore((s) => s.selectedEntityId)

	// Derive per-station status + aggregate tally from live tank levels (single pass)
	const { stationStatuses, warnCount, critCount } = useMemo(() => {
		let warn = 0
		let crit = 0

		// A facility inside a station (the tank yard of Terminal Costa) reports
		// through its parent cell, so every tank of the line counts exactly once.
		const cellStationId = new Map(world.stations.map((s) => [s.id, s.parentId ?? s.id]))

		const statuses: StationStatus[] = world.stations
			.filter((station) => !station.parentId)
			.map((station) => {
				const tanks = world.tanks.filter((t) => cellStationId.get(t.stationId) === station.id)

				if (tanks.length === 0) {
					return { station, tanks: [], status: AlertLevel.OK, maxFillPct: null }
				}

				let maxRatio = 0
				for (const tank of tanks) {
					const level = tankLevels[tank.id] ?? tank.currentLevelM3
					const ratio = tank.capacityM3 > 0 ? level / tank.capacityM3 : 0
					if (ratio > maxRatio) maxRatio = ratio
				}

				const status = tankRatioToLevel(maxRatio)
				if (status === AlertLevel.CRITICAL) crit++
				else if (status === AlertLevel.WARNING) warn++

				return { station, tanks, status, maxFillPct: maxRatio * 100 }
			})

		return { stationStatuses: statuses, warnCount: warn, critCount: crit }
	}, [tankLevels, world.stations, world.tanks])

	const handleSelect = (id: string) => {
		selectEntity(id, EntityType.STATION)
	}

	const tallyLabel =
		critCount > 0
			? `${critCount} ALARMA${critCount !== 1 ? "S" : ""}`
			: warnCount > 0
				? `${warnCount} PRECAUCIÓN`
				: "SIN ALARMAS"

	const tallyStatus: AlertLevel =
		critCount > 0 ? AlertLevel.CRITICAL : warnCount > 0 ? AlertLevel.WARNING : AlertLevel.OK

	return (
		<section
			className="bg-card overflow-hidden rounded-xl border"
			role="region"
			aria-label="Anunciador de estaciones"
		>
			<div className="bg-muted/40 flex items-center justify-between gap-3 border-b px-4 py-2">
				<span className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
					Anunciador de estaciones
				</span>
				<span className="flex items-center gap-3">
					<span className="text-muted-foreground font-mono text-[11px] tabular-nums">
						{stationStatuses.length} estaciones
					</span>
					<span
						className="text-foreground/75 flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tabular-nums"
						aria-live="polite"
					>
						<StatusIcon status={tallyStatus} size={12} decorative />
						{tallyLabel}
					</span>
				</span>
			</div>

			<div className="bg-border flex flex-wrap gap-px">
				{stationStatuses.map((ss) => (
					<AnnunciatorCell
						key={ss.station.id}
						stationStatus={ss}
						isSelected={selectedEntityId === ss.station.id}
						onSelect={handleSelect}
					/>
				))}
			</div>
		</section>
	)
}
