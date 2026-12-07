import { describe, it, expect } from "vitest"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld, VolumeTarget } from "@/ops/lib/domain"
import { selectCurrentPeriodTargets, lineTotalTargets } from "./currentTargets"

const target = (period: string, program: number, real?: number, shipperId?: string): VolumeTarget =>
	({
		id: `${period}-${shipperId ?? "all"}`,
		period,
		shipperId,
		programM3: program,
		budgetM3: program,
		realM3: real,
	}) as VolumeTarget

describe("selectCurrentPeriodTargets", () => {
	it("keeps only the period of the given day", () => {
		const targets = [target("2026-06", 100), target("2026-07", 200, 198), target("2026-08", 300)]
		expect(selectCurrentPeriodTargets(targets, "2026-07-31").map((t) => t.period)).toEqual([
			"2026-07",
		])
	})

	it("falls back to the latest period with real volumes", () => {
		const targets = [target("2026-05", 100, 90), target("2026-06", 100, 95), target("2026-08", 300)]
		expect(selectCurrentPeriodTargets(targets, "2026-08-10").map((t) => t.period)).toEqual([
			"2026-06",
		])
	})

	it("returns nothing when no period has real volumes", () => {
		expect(selectCurrentPeriodTargets([target("2026-07", 100)], "2026-07-31")).toEqual([])
	})

	it("reports compliance close to the program on the seed (not the 12-period ratio)", () => {
		const world = seedData as unknown as PipelineWorld
		const rows = lineTotalTargets(selectCurrentPeriodTargets(world.volumeTargets))
		const real = rows.reduce((s, t) => s + (t.realM3 ?? 0), 0)
		const program = rows.reduce((s, t) => s + t.programM3, 0)
		expect(real / program).toBeGreaterThan(0.95)
		expect(real / program).toBeLessThan(1.05)
	})
})

describe("lineTotalTargets", () => {
	it("uses the whole-line row alone to avoid double counting shippers", () => {
		const rows = [
			target("2026-07", 100, 99),
			target("2026-07", 60, 59, "A"),
			target("2026-07", 40, 40, "B"),
		]
		expect(lineTotalTargets(rows)).toHaveLength(1)
	})
	it("keeps all rows when there is no whole-line row", () => {
		const rows = [target("2026-07", 60, 59, "A"), target("2026-07", 40, 40, "B")]
		expect(lineTotalTargets(rows)).toHaveLength(2)
	})
})
