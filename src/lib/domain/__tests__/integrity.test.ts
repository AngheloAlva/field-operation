import { describe, expect, it } from "vitest"

import { integrityScore } from "@/lib/domain/integrity"
import type { Verdict } from "@/lib/domain/types"

function execution(verdicts: Verdict[], flagCount = 0) {
	return {
		checkIns: verdicts.map((verdict) => ({ verdict })),
		flags: Array.from({ length: flagCount }, (_, i) => ({ type: "OUT_OF_GEOFENCE", i })),
	}
}

describe("integrityScore", () => {
	it("scores 100 for all-VERIFIED check-ins with no flags", () => {
		expect(integrityScore(execution(["VERIFIED", "VERIFIED", "VERIFIED"]), 3)).toBe(100)
	})

	it("weights verdicts VERIFIED 100 / WEAK 60 / MANUAL 40 / SUSPECT 0", () => {
		expect(integrityScore(execution(["WEAK"]), 1)).toBe(60)
		expect(integrityScore(execution(["MANUAL"]), 1)).toBe(40)
		expect(integrityScore(execution(["SUSPECT"]), 1)).toBe(0)
		// (100 + 100 + 60 + 40) / 4 = 75
		expect(integrityScore(execution(["VERIFIED", "VERIFIED", "WEAK", "MANUAL"]), 4)).toBe(75)
	})

	it("rounds the weighted average", () => {
		// (100 + 100 + 60) / 3 = 86.67 → 87
		expect(integrityScore(execution(["VERIFIED", "VERIFIED", "WEAK"]), 3)).toBe(87)
	})

	it("counts each missed route stop as a zero-weight check-in", () => {
		// 3 VERIFIED out of 4 stops → 300 / 4 = 75
		expect(integrityScore(execution(["VERIFIED", "VERIFIED", "VERIFIED"]), 4)).toBe(75)
	})

	it("never counts negative missed stops when there are extra check-ins", () => {
		expect(integrityScore(execution(["VERIFIED", "VERIFIED", "VERIFIED"]), 2)).toBe(100)
	})

	it("subtracts 5 points per execution-level integrity flag", () => {
		expect(integrityScore(execution(["VERIFIED", "VERIFIED"], 2), 2)).toBe(90)
	})

	it("clamps at 0", () => {
		expect(integrityScore(execution(["SUSPECT"], 3), 1)).toBe(0)
	})

	it("scores an empty execution with no expected stops as 100", () => {
		expect(integrityScore(execution([]), 0)).toBe(100)
	})

	it("still applies flag penalties to an empty execution", () => {
		expect(integrityScore(execution([], 1), 0)).toBe(95)
	})

	it("scores 0 when every stop was missed", () => {
		expect(integrityScore(execution([]), 3)).toBe(0)
	})
})
