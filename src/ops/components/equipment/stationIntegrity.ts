/**
 * Station integrity logic for the equipment detail page.
 *
 * Pure selectors over the world's cathodic readings, scoped to one station.
 * An empty station reports `hasReadings: false` so the page shows an explicit
 * empty state instead of KPI zeros that look like real data.
 */

import type { AlertLevel, CathodicReading } from "@/ops/lib/domain"
import {
	buildReadingTableRowsFromReadings,
	computeIntegrityKpis,
	extractReadingSeriesForChart,
	type IntegrityKpis,
	type ReadingSeriesPoint,
	type ReadingTableRow,
} from "@/ops/lib/integrity/selectors"

export interface StationIntegrity {
	readings: CathodicReading[]
	hasReadings: boolean
	kpis: IntegrityKpis
	rows: ReadingTableRow[]
	/** Point whose history is drawn: the first row, or null when empty. */
	firstPointKey: string | null
	series: ReadingSeriesPoint[]
	/** Worst level across the station's points; undefined when there are none. */
	status: AlertLevel | undefined
}

/** Worst alert level across maintenance task statuses (OVERDUE > UPCOMING > OK). */
export function worstTaskAlertLevel(statuses: readonly string[]): AlertLevel | undefined {
	if (statuses.length === 0) return undefined
	if (statuses.includes("OVERDUE")) return "CRITICAL"
	if (statuses.includes("UPCOMING")) return "WARNING"
	return "OK"
}

/** Worst alert level across cathodic reading levels (CRITICAL > WARNING > OK). */
export function worstReadingAlertLevel(levels: readonly string[]): AlertLevel | undefined {
	if (levels.length === 0) return undefined
	if (levels.includes("CRITICAL")) return "CRITICAL"
	if (levels.includes("WARNING")) return "WARNING"
	return "OK"
}

/** Cathodic readings, KPIs, point rows and the first point's history for a station. */
export function selectStationIntegrity(
	allReadings: CathodicReading[],
	stationId: string
): StationIntegrity {
	const readings = stationId ? allReadings.filter((r) => r.stationId === stationId) : []
	const rows = buildReadingTableRowsFromReadings(readings)
	const firstPointKey = rows.length > 0 ? rows[0].pointKey : null
	return {
		readings,
		hasReadings: readings.length > 0,
		kpis: computeIntegrityKpis(readings),
		rows,
		firstPointKey,
		series: firstPointKey ? extractReadingSeriesForChart(readings, firstPointKey) : [],
		status: worstReadingAlertLevel(rows.map((r) => r.level)),
	}
}
