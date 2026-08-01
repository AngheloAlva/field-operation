import { describe, expect, it } from "vitest"

import {
	interpolateElevation,
	kpFromCheckpointCode,
	sampleElevationProfile,
	type ElevationMilestone,
} from "@/lib/domain/profile"

/** Small corridor-shaped fixture: steep descent then flat coastal stretch. */
const MILESTONES: ElevationMilestone[] = [
	{ kp: 0, elevation: 2100 },
	{ kp: 20, elevation: 1100 },
	{ kp: 50, elevation: 500 },
	{ kp: 100, elevation: 100 },
]

describe("interpolateElevation", () => {
	it("returns the exact elevation at a milestone kp", () => {
		expect(interpolateElevation(MILESTONES, 0)).toBe(2100)
		expect(interpolateElevation(MILESTONES, 20)).toBe(1100)
		expect(interpolateElevation(MILESTONES, 100)).toBe(100)
	})

	it("interpolates linearly between milestones", () => {
		// Halfway between kp 0 (2100 m) and kp 20 (1100 m).
		expect(interpolateElevation(MILESTONES, 10)).toBe(1600)
		// One third between kp 20 (1100 m) and kp 50 (500 m).
		expect(interpolateElevation(MILESTONES, 30)).toBe(900)
	})

	it("rounds interpolated values to whole meters", () => {
		// kp 1 of the first segment: 2100 - 1000/20 = 2050 exactly; use an
		// uneven point instead: kp 7 → 2100 - 7*50 = 1750 (still exact), so
		// force rounding with a fractional kp.
		expect(interpolateElevation(MILESTONES, 0.3)).toBe(2085)
		expect(Number.isInteger(interpolateElevation(MILESTONES, 33.33))).toBe(true)
	})

	it("clamps to the first and last milestone outside the range", () => {
		expect(interpolateElevation(MILESTONES, -10)).toBe(2100)
		expect(interpolateElevation(MILESTONES, 999)).toBe(100)
	})
})

describe("kpFromCheckpointCode", () => {
	it("parses patrol checkpoint codes", () => {
		expect(kpFromCheckpointCode("CP-000")).toBe(0)
		expect(kpFromCheckpointCode("CP-052")).toBe(52)
		expect(kpFromCheckpointCode("CP-204")).toBe(204)
	})

	it("returns null for non-KP codes", () => {
		expect(kpFromCheckpointCode("CP-EQ-PS-101")).toBeNull()
		expect(kpFromCheckpointCode("EQ-GT-01")).toBeNull()
		expect(kpFromCheckpointCode("")).toBeNull()
	})
})

describe("sampleElevationProfile", () => {
	it("samples from start to end inclusive at the given step", () => {
		const points = sampleElevationProfile(MILESTONES, { fromKp: 0, toKp: 20, stepKm: 5 })
		expect(points.map((p) => p.kp)).toEqual([0, 5, 10, 15, 20])
		expect(points[0].elevation).toBe(2100)
		expect(points[4].elevation).toBe(1100)
	})

	it("always includes the end point even when the step overshoots", () => {
		const points = sampleElevationProfile(MILESTONES, { fromKp: 0, toKp: 22, stepKm: 5 })
		expect(points.at(-1)?.kp).toBe(22)
	})

	it("includes milestone kps inside the range so peaks are never cut", () => {
		const points = sampleElevationProfile(MILESTONES, { fromKp: 15, toKp: 45, stepKm: 10 })
		expect(points.map((p) => p.kp)).toEqual([15, 20, 25, 35, 45])
		// The kp-20 breakpoint keeps the true inflection of the descent.
		expect(points[1].elevation).toBe(1100)
	})

	it("emits kps sorted ascending without duplicates", () => {
		const points = sampleElevationProfile(MILESTONES, { fromKp: 0, toKp: 100, stepKm: 10 })
		const kps = points.map((p) => p.kp)
		expect(kps).toEqual([...kps].sort((a, b) => a - b))
		expect(new Set(kps).size).toBe(kps.length)
	})

	it("returns a single point when the range collapses", () => {
		const points = sampleElevationProfile(MILESTONES, { fromKp: 50, toKp: 50, stepKm: 5 })
		expect(points).toEqual([{ kp: 50, elevation: 500 }])
	})

	it("returns an empty profile for an inverted range", () => {
		expect(sampleElevationProfile(MILESTONES, { fromKp: 60, toKp: 50, stepKm: 5 })).toEqual([])
	})
})
