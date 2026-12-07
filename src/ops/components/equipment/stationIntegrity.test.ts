/**
 * Station integrity section logic: an empty station must never be rendered as
 * real zeros, and the section only counts readings taken at that station.
 */

import { describe, it, expect } from "vitest"
import type { CathodicReading } from "@/ops/lib/domain/types"
import { pointKey } from "@/ops/lib/integrity/selectors"
import {
	selectStationIntegrity,
	worstReadingAlertLevel,
	worstTaskAlertLevel,
} from "./stationIntegrity"

function reading(over: Partial<CathodicReading>): CathodicReading {
	return {
		id: "r",
		segmentId: "SEG-0001",
		stationId: "STA-0001",
		km: 10,
		potentialV: -0.9,
		takenAt: "2026-07-01T10:00:00Z",
		level: "OK",
		...over,
	} as CathodicReading
}

describe("selectStationIntegrity", () => {
	const readings = [
		reading({ id: "r1", km: 10, potentialV: -0.9 }),
		reading({ id: "r2", km: 10, potentialV: -0.88, takenAt: "2026-07-10T10:00:00Z" }),
		reading({ id: "r3", km: 20, potentialV: -0.72 }),
		reading({ id: "r4", km: 30, potentialV: -0.8 }),
		reading({ id: "r5", km: 40, stationId: "STA-0002" }),
		reading({ id: "r6", km: 50, stationId: undefined }),
	]

	it("reports an empty station as empty, never as zero readings", () => {
		const result = selectStationIntegrity(readings, "STA-NONE")
		expect(result.hasReadings).toBe(false)
		expect(result.rows).toEqual([])
		expect(result.series).toEqual([])
		expect(result.firstPointKey).toBeNull()
		expect(result.status).toBeUndefined()
	})

	it("keeps only the readings of the station (readings without station never match)", () => {
		const result = selectStationIntegrity(readings, "STA-0001")
		expect(result.hasReadings).toBe(true)
		expect(result.readings.map((r) => r.id).sort()).toEqual(["r1", "r2", "r3", "r4"])
	})

	it("counts unique points, with the latest reading deciding the level", () => {
		const { kpis, rows } = selectStationIntegrity(readings, "STA-0001")
		expect(rows).toHaveLength(3)
		expect(kpis).toEqual({ ok: 1, warning: 1, critical: 1 })
	})

	it("draws the series of the first point, ascending by time", () => {
		const result = selectStationIntegrity(readings, "STA-0001")
		expect(result.firstPointKey).toBe(result.rows[0].pointKey)
		expect(result.series.map((p) => p.potentialV)).toEqual(
			readings
				.filter(
					(r) => pointKey(r.km, r.segmentId) === result.firstPointKey && r.stationId === "STA-0001"
				)
				.sort((a, b) => a.takenAt.localeCompare(b.takenAt))
				.map((r) => r.potentialV)
		)
	})

	it("rolls the section lamp up to the worst point level", () => {
		expect(selectStationIntegrity(readings, "STA-0001").status).toBe("CRITICAL")
	})
})

describe("status roll-ups", () => {
	it("worst task level: overdue > upcoming > ok, nothing for no tasks", () => {
		expect(worstTaskAlertLevel([])).toBeUndefined()
		expect(worstTaskAlertLevel(["OK", "UPCOMING"])).toBe("WARNING")
		expect(worstTaskAlertLevel(["OK", "OVERDUE", "UPCOMING"])).toBe("CRITICAL")
		expect(worstTaskAlertLevel(["OK"])).toBe("OK")
	})

	it("worst reading level: critical > warning > ok", () => {
		expect(worstReadingAlertLevel([])).toBeUndefined()
		expect(worstReadingAlertLevel(["OK", "WARNING"])).toBe("WARNING")
		expect(worstReadingAlertLevel(["WARNING", "CRITICAL"])).toBe("CRITICAL")
	})
})
