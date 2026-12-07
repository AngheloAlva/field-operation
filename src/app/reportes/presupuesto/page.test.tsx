// @vitest-environment jsdom
/**
 * Tests for /reportes/presupuesto — monthly budget vs real series: coherent
 * numbers (es-CL), tolerance tones, open months and the closed-months total,
 * plus the committed seed (12 closed months, Spanish UI only).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, within, cleanup } from "@testing-library/react"

vi.mock("next/navigation", () => ({
	useSearchParams: vi.fn(() => new URLSearchParams()),
	useRouter: vi.fn(() => ({ replace: vi.fn() })),
	usePathname: vi.fn(() => "/reportes/presupuesto"),
}))

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld, VolumeTarget } from "@/ops/lib/domain"
import { useOpsStore } from "@/ops/store/worldStore"
import PresupuestoPage from "./page"

const seedWorld = seedData as unknown as PipelineWorld

const volumeTargets: VolumeTarget[] = [
	// TOTAL rows (shipperId undefined)
	{ id: "VTG-1", period: "2026-04", budgetM3: 90_000, programM3: 91_000, realM3: 80_000 }, // 88,9 % → critical
	{ id: "VTG-2", period: "2026-05", budgetM3: 100_000, programM3: 102_000, realM3: 101_000 }, // 101 % → ok
	{ id: "VTG-3", period: "2026-06", budgetM3: 110_000, programM3: 108_000 }, // open month, no real
	// Per-shipper row — must NOT appear in the total series
	{
		id: "VTG-4",
		period: "2026-05",
		shipperId: "SHP-A",
		budgetM3: 40_000,
		programM3: 41_000,
		realM3: 40_500,
	},
]

const fixtureWorld = { volumeTargets } as unknown as PipelineWorld

afterEach(cleanup)

describe("PresupuestoPage — fixture world", () => {
	beforeEach(() => {
		useOpsStore.setState({ world: fixtureWorld, loaded: true })
	})

	it("renders the Spanish title and the demo-date data cut", () => {
		render(<PresupuestoPage />)
		expect(screen.getByRole("heading", { level: 1, name: "Presupuesto vs real" })).toBeTruthy()
		expect(screen.getByText(/datos al 31-07-2026/)).toBeTruthy()
	})

	it("shows the monthly series with es-CL months and numbers (totals only, ascending)", () => {
		render(<PresupuestoPage />)
		const table = screen.getByRole("table")
		const months = within(table)
			.getAllByRole("row")
			.map((row) => row.querySelector("td")?.textContent)
			.filter((text) => text && /\d{4}$/.test(text))
		expect(months).toEqual(["abr 2026", "may 2026", "jun 2026"])

		// 2026-05: real 101 000 → 101,0 % of budget, +1 000 m³ variance
		expect(within(table).getByText("101.000")).toBeTruthy()
		expect(within(table).getByText("101,0%")).toBeTruthy()
		expect(within(table).getByText("1.000")).toBeTruthy()
		// Per-shipper 40 500 m³ row is excluded
		expect(within(table).queryByText("40.500")).toBeNull()
	})

	it("tones each month by its tolerance band and marks open months with a dash", () => {
		render(<PresupuestoPage />)
		const table = screen.getByRole("table")
		const may = within(table).getByText("may 2026").closest("tr")
		const april = within(table).getByText("abr 2026").closest("tr")
		const june = within(table).getByText("jun 2026").closest("tr")

		expect(may?.getAttribute("data-band")).toBe("ok")
		expect(april?.getAttribute("data-band")).toBe("critical")
		expect(june?.getAttribute("data-band")).toBe("none")
		expect(within(june as HTMLElement).getAllByText("—").length).toBe(3)
	})

	it("totals only the closed months", () => {
		render(<PresupuestoPage />)
		const table = screen.getByRole("table")
		const totalRow = within(table)
			.getByText(/total \(2 meses cerrados\)/i)
			.closest("tr")
		expect(totalRow).toBeTruthy()
		// Budget 90 000 + 100 000 (June's 110 000 excluded); real 80 000 + 101 000
		expect(within(totalRow as HTMLElement).getByText("190.000")).toBeTruthy()
		expect(within(totalRow as HTMLElement).getByText("181.000")).toBeTruthy()
		// 181 000 / 190 000 = 95,3 %
		expect(within(totalRow as HTMLElement).getByText("95,3%")).toBeTruthy()
	})
})

describe("PresupuestoPage — committed seed", () => {
	beforeEach(() => {
		useOpsStore.setState({ world: seedWorld, loaded: true })
	})

	it("lists 12 closed months, all with a real value", () => {
		render(<PresupuestoPage />)
		const table = screen.getByRole("table")
		const bodyRows = within(table)
			.getAllByRole("row")
			.filter((row) => row.hasAttribute("data-band"))
		// 12 months + the total row
		expect(bodyRows).toHaveLength(13)
		expect(within(table).getByText("Total (12 meses cerrados)")).toBeTruthy()
		expect(within(table).getByText("jul 2026")).toBeTruthy()
		expect(within(table).getByText("ago 2025")).toBeTruthy()
		expect(within(table).queryAllByText("—")).toHaveLength(0)
	})

	it("shows no English enum values or source words as visible text", () => {
		render(<PresupuestoPage />)
		const text = document.body.textContent ?? ""
		expect(text).not.toMatch(/\b(OK|WARNING|CRITICAL|ok|warning|critical)\b/)
		expect(text).not.toMatch(new RegExp("\\bO" + "TA\\b"))
		expect(text).not.toMatch(new RegExp("\\bO" + "TC\\b"))
		expect(text).not.toMatch(new RegExp("Mission " + "Control|Cock" + "pit|Alloc" + "ation", "i"))
		expect(text).not.toMatch(/\d,\d{3}\.\d/)
	})
})
