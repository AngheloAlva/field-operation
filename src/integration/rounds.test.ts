/**
 * Latest patrol rounds at a station: pure join of executions, check-ins,
 * route stops and checkpoints through the place bridge.
 */

import { describe, it, expect } from "vitest"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { generateSeed } from "@/lib/seed/generate"
import { DEMO_TODAY } from "@/lib/seed/random"
import type { CheckIn, Checkpoint, Execution, RouteStop } from "@/lib/domain/types"
import { topLevelStations, checkpointsAtStation } from "./places"
import { latestRoundsAtStation } from "./rounds"

const world = seedData as unknown as PipelineWorld
const patrol = generateSeed()
const stations = topLevelStations(world.stations)
const riverClaro = stations.find((s) => s.name.endsWith("Río Claro"))!
const NOW = `${DEMO_TODAY}T23:59:59.000Z`

function checkpoint(id: string, code: string): Checkpoint {
	return {
		id,
		code,
		label: `Punto ${code}`,
		tagType: "QR",
		latitude: 0,
		longitude: 0,
		radiusM: 50,
		siteId: null,
		assetId: null,
		active: true,
	}
}

function execution(id: string, status: Execution["status"] = "COMPLETED"): Execution {
	return {
		id,
		routeId: "route-1",
		assigneeId: "per-1",
		startedAt: "2026-07-01T06:00:00.000Z",
		finishedAt: null,
		status,
		integrityScore: null,
	}
}

function stop(id: string, checkpointId: string): RouteStop {
	return { id, routeId: "route-1", checkpointId, order: 1, formId: null }
}

function checkIn(id: string, executionId: string, routeStopId: string, scannedAt: string): CheckIn {
	return { id, executionId, routeStopId, scannedAt } as CheckIn
}

// KP 131 is Río Claro; KP 100 is between stations.
const cpAt = checkpoint("cp-at", "CP-131")
const cpBetween = checkpoint("cp-between", "CP-100")
const stops = [stop("s-at", "cp-at"), stop("s-between", "cp-between")]

function run(over: Partial<Parameters<typeof latestRoundsAtStation>[0]> = {}) {
	return latestRoundsAtStation({
		station: riverClaro,
		stations: world.stations,
		executions: [execution("exe-1"), execution("exe-2"), execution("exe-3")],
		checkIns: [],
		routeStops: stops,
		checkpoints: [cpAt, cpBetween],
		now: NOW,
		...over,
	})
}

describe("latestRoundsAtStation", () => {
	it("returns executions that checked in at the station, newest check-in first", () => {
		const rounds = run({
			checkIns: [
				checkIn("c1", "exe-1", "s-at", "2026-07-10T08:00:00.000Z"),
				checkIn("c2", "exe-2", "s-at", "2026-07-12T08:00:00.000Z"),
				checkIn("c3", "exe-3", "s-at", "2026-07-11T08:00:00.000Z"),
			],
		})
		expect(rounds.map((r) => r.executionId)).toEqual(["exe-2", "exe-3", "exe-1"])
	})

	it("carries the check-in time, checkpoint, assignee and execution status", () => {
		const [round] = run({
			executions: [execution("exe-1", "ABANDONED")],
			checkIns: [checkIn("c1", "exe-1", "s-at", "2026-07-10T08:00:00.000Z")],
		})
		expect(round).toEqual({
			executionId: "exe-1",
			scannedAt: "2026-07-10T08:00:00.000Z",
			checkpointId: "cp-at",
			checkpointCode: "CP-131",
			checkpointLabel: "Punto CP-131",
			assigneeId: "per-1",
			status: "ABANDONED",
		})
	})

	it("ignores check-ins at checkpoints that are not at the station", () => {
		const rounds = run({
			checkIns: [checkIn("c1", "exe-1", "s-between", "2026-07-10T08:00:00.000Z")],
		})
		expect(rounds).toEqual([])
	})

	it("lists an execution once, with its latest check-in at the station", () => {
		const rounds = run({
			checkIns: [
				checkIn("c1", "exe-1", "s-at", "2026-07-10T08:00:00.000Z"),
				checkIn("c2", "exe-1", "s-at", "2026-07-10T09:30:00.000Z"),
			],
		})
		expect(rounds).toHaveLength(1)
		expect(rounds[0].scannedAt).toBe("2026-07-10T09:30:00.000Z")
	})

	it("drops check-ins after the demo now", () => {
		const rounds = run({
			checkIns: [
				checkIn("c1", "exe-1", "s-at", "2026-07-10T08:00:00.000Z"),
				checkIn("c2", "exe-2", "s-at", "2026-08-02T08:00:00.000Z"),
			],
		})
		expect(rounds.map((r) => r.executionId)).toEqual(["exe-1"])
	})

	it("keeps only the latest `limit` rounds (default 5)", () => {
		const executions = Array.from({ length: 7 }, (_, i) => execution(`exe-${i}`))
		const checkIns = executions.map((e, i) =>
			checkIn(`c${i}`, e.id, "s-at", `2026-07-${String(10 + i).padStart(2, "0")}T08:00:00.000Z`)
		)
		expect(run({ executions, checkIns })).toHaveLength(5)
		expect(run({ executions, checkIns })[0].executionId).toBe("exe-6")
		expect(run({ executions, checkIns, limit: 2 }).map((r) => r.executionId)).toEqual([
			"exe-6",
			"exe-5",
		])
	})

	it("skips check-ins whose execution is unknown", () => {
		const rounds = run({ checkIns: [checkIn("c1", "exe-x", "s-at", "2026-07-10T08:00:00.000Z")] })
		expect(rounds).toEqual([])
	})
})

describe("latestRoundsAtStation on the committed seeds", () => {
	it("finds recent rounds at every corridor station, all within the demo window", () => {
		for (const station of stations) {
			expect(
				checkpointsAtStation(station, patrol.checkpoints, world.stations).length
			).toBeGreaterThan(0)
			const rounds = latestRoundsAtStation({
				station,
				stations: world.stations,
				executions: patrol.executions,
				checkIns: patrol.checkIns,
				routeStops: patrol.routeStops,
				checkpoints: patrol.checkpoints,
				now: NOW,
			})
			expect(rounds.length, station.name).toBeGreaterThan(0)
			expect(rounds.length).toBeLessThanOrEqual(5)
			for (const round of rounds) expect(round.scannedAt <= NOW).toBe(true)
			const times = rounds.map((r) => r.scannedAt)
			expect([...times].sort().reverse()).toEqual(times)
		}
	})
})
