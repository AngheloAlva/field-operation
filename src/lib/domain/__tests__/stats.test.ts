import { describe, expect, it } from "vitest"

import {
	aggregateIntegrityBy,
	countFlagsByType,
	integrityOverview,
	integrityTrend,
	isSevereFlag,
	SEVERE_FLAG_TYPES,
} from "@/lib/domain/stats"
import type { FlagType } from "@/lib/domain/types"

const flag = (executionId: string, type: FlagType) => ({ executionId, type })

describe("isSevereFlag", () => {
	it("classifies fraud-grade flags as severe", () => {
		expect(isSevereFlag("IMPOSSIBLE_SPEED")).toBe(true)
		expect(isSevereFlag("MOCK_LOCATION")).toBe(true)
		expect(isSevereFlag("DUPLICATE_PHOTO")).toBe(true)
		expect(isSevereFlag("MISSED_CHECKPOINT")).toBe(true)
	})

	it("classifies quality/process flags as non-severe", () => {
		expect(isSevereFlag("OUT_OF_GEOFENCE")).toBe(false)
		expect(isSevereFlag("POOR_GPS_ACCURACY")).toBe(false)
		expect(isSevereFlag("OUT_OF_ORDER")).toBe(false)
		expect(isSevereFlag("TOO_FAST")).toBe(false)
	})

	it("exposes the severe set with exactly the four fraud-grade types", () => {
		expect([...SEVERE_FLAG_TYPES].sort()).toEqual([
			"DUPLICATE_PHOTO",
			"IMPOSSIBLE_SPEED",
			"MISSED_CHECKPOINT",
			"MOCK_LOCATION",
		])
	})
})

describe("countFlagsByType", () => {
	it("returns an empty list for no flags", () => {
		expect(countFlagsByType([])).toEqual([])
	})

	it("counts occurrences per type and omits absent types", () => {
		const counts = countFlagsByType([
			{ type: "OUT_OF_GEOFENCE" },
			{ type: "OUT_OF_GEOFENCE" },
			{ type: "TOO_FAST" },
		])
		expect(counts).toEqual([
			{ type: "OUT_OF_GEOFENCE", count: 2 },
			{ type: "TOO_FAST", count: 1 },
		])
	})

	it("sorts by count descending, ties broken alphabetically by type", () => {
		const counts = countFlagsByType([
			{ type: "TOO_FAST" },
			{ type: "IMPOSSIBLE_SPEED" },
			{ type: "OUT_OF_ORDER" },
			{ type: "OUT_OF_ORDER" },
		])
		expect(counts.map((c) => c.type)).toEqual(["OUT_OF_ORDER", "IMPOSSIBLE_SPEED", "TOO_FAST"])
	})
})

describe("integrityTrend", () => {
	const options = { today: "2026-07-31", days: 14, bucketDays: 7 }

	it("builds ceil(days / bucketDays) buckets, the last one ending today", () => {
		const buckets = integrityTrend([], [], options)
		expect(buckets).toHaveLength(2)
		expect(buckets[1].end).toBe("2026-07-31")
		expect(buckets[1].start).toBe("2026-07-25")
		expect(buckets[0].end).toBe("2026-07-24")
		expect(buckets[0].start).toBe("2026-07-18")
	})

	it("reports empty buckets with zero counts and a null average", () => {
		const [first] = integrityTrend([], [], options)
		expect(first).toEqual({
			start: "2026-07-18",
			end: "2026-07-24",
			executionCount: 0,
			averageIntegrity: null,
			flagCount: 0,
			severeFlagCount: 0,
		})
	})

	it("assigns executions to buckets by calendar day and averages their scores rounded", () => {
		const executions = [
			{ id: "a", startedAt: "2026-07-30T08:00:00.000Z", integrityScore: 90 },
			{ id: "b", startedAt: "2026-07-25T08:00:00.000Z", integrityScore: 85 },
			{ id: "c", startedAt: "2026-07-20T08:00:00.000Z", integrityScore: 40 },
		]
		const buckets = integrityTrend(executions, [], options)
		expect(buckets[1].executionCount).toBe(2)
		expect(buckets[1].averageIntegrity).toBe(88) // (90 + 85) / 2 = 87.5 → 88
		expect(buckets[0].executionCount).toBe(1)
		expect(buckets[0].averageIntegrity).toBe(40)
	})

	it("ignores null scores in the average but still counts the execution", () => {
		const executions = [
			{ id: "a", startedAt: "2026-07-30T08:00:00.000Z", integrityScore: 80 },
			{ id: "b", startedAt: "2026-07-30T09:00:00.000Z", integrityScore: null },
		]
		const [, last] = integrityTrend(executions, [], options)
		expect(last.executionCount).toBe(2)
		expect(last.averageIntegrity).toBe(80)
	})

	it("excludes executions before the first bucket", () => {
		const executions = [{ id: "old", startedAt: "2026-07-01T08:00:00.000Z", integrityScore: 10 }]
		const buckets = integrityTrend(executions, [], options)
		expect(buckets.every((b) => b.executionCount === 0)).toBe(true)
	})

	it("counts flags in the bucket of their execution, split by severity", () => {
		const executions = [
			{ id: "a", startedAt: "2026-07-30T08:00:00.000Z", integrityScore: 70 },
			{ id: "b", startedAt: "2026-07-20T08:00:00.000Z", integrityScore: 60 },
		]
		const flags = [
			flag("a", "IMPOSSIBLE_SPEED"),
			flag("a", "TOO_FAST"),
			flag("b", "OUT_OF_GEOFENCE"),
			flag("ghost", "MOCK_LOCATION"), // no matching execution → ignored
		]
		const buckets = integrityTrend(executions, flags, options)
		expect(buckets[1].flagCount).toBe(2)
		expect(buckets[1].severeFlagCount).toBe(1)
		expect(buckets[0].flagCount).toBe(1)
		expect(buckets[0].severeFlagCount).toBe(0)
	})
})

describe("aggregateIntegrityBy", () => {
	const executions = [
		{ id: "e1", integrityScore: 100, assigneeId: "p1" },
		{ id: "e2", integrityScore: 60, assigneeId: "p1" },
		{ id: "e3", integrityScore: 95, assigneeId: "p2" },
		{ id: "e4", integrityScore: null, assigneeId: "p2" },
	]

	it("groups by key with rounded average, execution and flag counts", () => {
		const groups = aggregateIntegrityBy(
			executions,
			[flag("e2", "IMPOSSIBLE_SPEED"), flag("e2", "TOO_FAST"), flag("e3", "OUT_OF_GEOFENCE")],
			(e) => e.assigneeId
		)
		expect(groups).toEqual([
			{ key: "p1", executionCount: 2, averageIntegrity: 80, flagCount: 2, severeFlagCount: 1 },
			{ key: "p2", executionCount: 2, averageIntegrity: 95, flagCount: 1, severeFlagCount: 0 },
		])
	})

	it("sorts worst average first and puts unscored groups last", () => {
		const groups = aggregateIntegrityBy(
			[
				{ id: "a", integrityScore: 90, k: "high" },
				{ id: "b", integrityScore: 30, k: "low" },
				{ id: "c", integrityScore: null, k: "unscored" },
			],
			[],
			(e) => e.k
		)
		expect(groups.map((g) => g.key)).toEqual(["low", "high", "unscored"])
	})

	it("breaks average ties by flag count descending", () => {
		const groups = aggregateIntegrityBy(
			[
				{ id: "a", integrityScore: 80, k: "quiet" },
				{ id: "b", integrityScore: 80, k: "flagged" },
			],
			[flag("b", "OUT_OF_ORDER")],
			(e) => e.k
		)
		expect(groups.map((g) => g.key)).toEqual(["flagged", "quiet"])
	})

	it("skips executions whose key is null", () => {
		const groups = aggregateIntegrityBy(
			[
				{ id: "a", integrityScore: 80, k: "kept" as string | null },
				{ id: "b", integrityScore: 20, k: null as string | null },
			],
			[],
			(e) => e.k
		)
		expect(groups).toHaveLength(1)
		expect(groups[0].key).toBe("kept")
	})
})

describe("integrityOverview", () => {
	it("summarizes scores, flags and the clean share over scored executions", () => {
		const executions = [
			{ id: "e1", integrityScore: 100 },
			{ id: "e2", integrityScore: 70 },
			{ id: "e3", integrityScore: 91 },
			{ id: "e4", integrityScore: null }, // unscored (in progress / expired)
		]
		const flags = [
			flag("e2", "DUPLICATE_PHOTO"),
			flag("e2", "TOO_FAST"),
			flag("e3", "OUT_OF_GEOFENCE"),
			flag("ghost", "MOCK_LOCATION"), // no matching execution → ignored
		]
		expect(integrityOverview(executions, flags)).toEqual({
			executionCount: 4,
			scoredCount: 3,
			averageIntegrity: 87, // (100 + 70 + 91) / 3 = 87
			flagCount: 3,
			severeFlagCount: 1,
			cleanShare: 1 / 3, // only e1 is scored and unflagged
		})
	})

	it("returns null average and clean share when nothing is scored", () => {
		expect(integrityOverview([], [])).toEqual({
			executionCount: 0,
			scoredCount: 0,
			averageIntegrity: null,
			flagCount: 0,
			severeFlagCount: 0,
			cleanShare: null,
		})
	})
})
