import { describe, expect, it } from "vitest"

import { haversineMeters } from "@/lib/domain/geo"
import type { FlagType } from "@/lib/domain/types"
import { generateSeed } from "@/lib/seed/generate"
import { DEMO_TODAY } from "@/lib/seed/random"

const seed = generateSeed()

const DAY_MS = 86_400_000
const routeStopById = new Map(seed.routeStops.map((s) => [s.id, s]))
const checkpointById = new Map(seed.checkpoints.map((c) => [c.id, c]))
const executionById = new Map(seed.executions.map((e) => [e.id, e]))

function executionsWithFlag(type: FlagType): Set<string> {
	return new Set(seed.integrityFlags.filter((f) => f.type === type).map((f) => f.executionId))
}

describe("generateSeed — dataset shape", () => {
	it("seeds between 40 and 60 checkpoints", () => {
		expect(seed.checkpoints.length).toBeGreaterThanOrEqual(40)
		expect(seed.checkpoints.length).toBeLessThanOrEqual(60)
	})

	it("seeds 5 routes, 3 forms and 4 field personnel", () => {
		expect(seed.routes).toHaveLength(5)
		expect(seed.forms).toHaveLength(3)
		expect(seed.personnel.filter((p) => p.role === "FIELD")).toHaveLength(4)
		expect(seed.schedules.length).toBeGreaterThanOrEqual(5)
	})

	it("seeds a substantial execution history ending at DEMO_TODAY", () => {
		expect(seed.executions.length).toBeGreaterThan(200)
		const starts = seed.executions.map((e) => Date.parse(e.startedAt))
		expect(Math.min(...starts)).toBeLessThanOrEqual(Date.parse(DEMO_TODAY) - 70 * DAY_MS)
		expect(seed.executions.some((e) => e.startedAt.startsWith(DEMO_TODAY))).toBe(true)
	})

	it("is deterministic across invocations", () => {
		expect(generateSeed()).toEqual(seed)
	})
})

describe("generateSeed — derived data is computed, not hand-assigned", () => {
	it("keeps every integrity score within 0-100 and scores all completed executions", () => {
		for (const execution of seed.executions) {
			if (execution.status === "COMPLETED") {
				expect(execution.integrityScore).not.toBeNull()
			}
			if (execution.integrityScore !== null) {
				expect(execution.integrityScore).toBeGreaterThanOrEqual(0)
				expect(execution.integrityScore).toBeLessThanOrEqual(100)
			}
		}
	})

	it("keeps the majority of completed executions clean (score >= 90)", () => {
		const completed = seed.executions.filter((e) => e.status === "COMPLETED")
		const clean = completed.filter((e) => (e.integrityScore ?? 0) >= 90)
		expect(clean.length / completed.length).toBeGreaterThanOrEqual(0.5)
	})

	it("flags a minor share of completed executions", () => {
		const completed = seed.executions.filter((e) => e.status === "COMPLETED")
		const flagged = new Set(
			seed.integrityFlags
				.map((f) => executionById.get(f.executionId))
				.filter((e) => e?.status === "COMPLETED")
				.map((e) => e?.id)
		)
		expect(flagged.size / completed.length).toBeGreaterThanOrEqual(0.05)
		expect(flagged.size / completed.length).toBeLessThanOrEqual(0.35)
	})

	it("computes distanceM with haversine against the checkpoint", () => {
		for (const checkIn of seed.checkIns) {
			if (checkIn.deviceLat === null || checkIn.deviceLng === null) continue
			const stop = routeStopById.get(checkIn.routeStopId)
			const checkpoint = stop && checkpointById.get(stop.checkpointId)
			expect(checkpoint).toBeDefined()
			if (!checkpoint) continue
			const recomputed = haversineMeters(
				{ lat: checkIn.deviceLat, lng: checkIn.deviceLng },
				{ lat: checkpoint.latitude, lng: checkpoint.longitude }
			)
			expect(Math.abs((checkIn.distanceM ?? Infinity) - recomputed)).toBeLessThan(0.5)
		}
	})
})

describe("generateSeed — the 3 narratable fraud cases (§8.3)", () => {
	it("contains exactly one execution per fraud flag type, 3 distinct executions in total", () => {
		const speed = executionsWithFlag("IMPOSSIBLE_SPEED")
		const photo = executionsWithFlag("DUPLICATE_PHOTO")
		const missed = executionsWithFlag("MISSED_CHECKPOINT")
		expect(speed.size).toBe(1)
		expect(photo.size).toBe(1)
		expect(missed.size).toBe(1)
		expect(new Set([...speed, ...photo, ...missed]).size).toBe(3)
	})

	it("tells the impossible-speed story: ~52 km in ~12 min at ~260 km/h", () => {
		const flag = seed.integrityFlags.find((f) => f.type === "IMPOSSIBLE_SPEED")
		expect(flag).toBeDefined()
		const match = flag?.detail.match(/≈(\d+) km\/h/)
		expect(match).toBeTruthy()
		const kmh = Number(match?.[1])
		expect(kmh).toBeGreaterThan(200)
		expect(kmh).toBeLessThan(300)
		// The engine, not the seed, marked the check-ins as SUSPECT.
		const suspects = seed.checkIns.filter(
			(c) => c.executionId === flag?.executionId && c.verdict === "SUSPECT"
		)
		expect(suspects.length).toBeGreaterThan(0)
	})

	it("reuses the same photo hash across two executions three weeks apart", () => {
		const flagged = [...executionsWithFlag("DUPLICATE_PHOTO")][0]
		const hashes = new Map<string, Set<string>>()
		for (const response of seed.responses) {
			if (!response.photoHash) continue
			const checkIn = seed.checkIns.find((c) => c.id === response.checkInId)
			if (!checkIn) continue
			const set = hashes.get(response.photoHash) ?? new Set()
			set.add(checkIn.executionId)
			hashes.set(response.photoHash, set)
		}
		const shared = [...hashes.entries()].filter(([, execs]) => execs.size > 1)
		expect(shared).toHaveLength(1)
		const [, execs] = shared[0]
		expect(execs.has(flagged)).toBe(true)
		const [a, b] = [...execs].map((id) => Date.parse(executionById.get(id)!.startedAt))
		expect(Math.abs(a - b)).toBeGreaterThan(14 * DAY_MS)
	})

	it("closed the missed-checkpoint execution as COMPLETED anyway", () => {
		const flagged = [...executionsWithFlag("MISSED_CHECKPOINT")][0]
		expect(executionById.get(flagged)?.status).toBe("COMPLETED")
	})
})

describe("generateSeed — deferred sync in the no-signal range (§8.4)", () => {
	it("never syncs before capture", () => {
		for (const checkIn of seed.checkIns) {
			if (checkIn.syncedAt === null) continue
			expect(Date.parse(checkIn.syncedAt)).toBeGreaterThanOrEqual(Date.parse(checkIn.scannedAt))
		}
	})

	it("has check-ins captured well before they synced (deferred queue evidence)", () => {
		const deferred = seed.checkIns.filter(
			(c) => c.syncedAt !== null && Date.parse(c.syncedAt) - Date.parse(c.scannedAt) > 30 * 60_000
		)
		expect(deferred.length).toBeGreaterThan(0)
	})
})

describe("generateSeed — live content and operational cycle", () => {
	it("seeds today's in-progress executions for the control tower", () => {
		const live = seed.executions.filter(
			(e) => e.status === "IN_PROGRESS" && e.startedAt.startsWith(DEMO_TODAY)
		)
		expect(live.length).toBeGreaterThanOrEqual(1)
		expect(
			seed.executions.some((e) => e.status === "COMPLETED" && e.startedAt.startsWith(DEMO_TODAY))
		).toBe(true)
	})

	it("seeds findings in various states", () => {
		const statuses = new Set(seed.findings.map((f) => f.status))
		expect(seed.findings.length).toBeGreaterThanOrEqual(4)
		expect(statuses.has("OPEN")).toBe(true)
		expect(statuses.has("CONVERTED")).toBe(true)
	})

	it("converts exactly 2 findings into work requests, linked both ways", () => {
		expect(seed.workRequests).toHaveLength(2)
		for (const workRequest of seed.workRequests) {
			const finding = seed.findings.find((f) => f.id === workRequest.findingId)
			expect(finding).toBeDefined()
			expect(finding?.status).toBe("CONVERTED")
			expect(finding?.workRequestId).toBe(workRequest.id)
		}
		expect(seed.findings.filter((f) => f.status === "CONVERTED")).toHaveLength(2)
	})
})
