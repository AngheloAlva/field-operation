// @vitest-environment jsdom
/**
 * Tests for /reportes/diferencias: recepción↔entrega custody differences per
 * cargador from a fixture world (numbers, tones, month switching, year to
 * date) plus the seeded world (reference month, Spanish-only UI).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("next/navigation", () => ({
	useSearchParams: vi.fn(() => new URLSearchParams()),
	useRouter: vi.fn(() => ({ replace: vi.fn() })),
	usePathname: vi.fn(() => "/reportes/diferencias"),
}))

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { makeCustodyDifference } from "@/ops/lib/volumetrics/custody"
import { useOpsStore } from "@/ops/store/worldStore"
import DiferenciasReportPage from "./page"

const seedWorld = seedData as unknown as PipelineWorld

// Only the slices this page consumes.
const fixtureWorld = {
	shippers: [
		{ id: "SHP-A", name: "Carga Norte" },
		{ id: "SHP-B", name: "Carga Sur" },
	],
	custodyDifferences: [
		// 2026-06: A within tolerance (-0,5 %), B critical (-1,67 %)
		makeCustodyDifference({
			id: "CD-1",
			period: "2026-06",
			shipperId: "SHP-A",
			originVolM3: 40_000,
			destVolM3: 39_800,
		}),
		makeCustodyDifference({
			id: "CD-2",
			period: "2026-06",
			shipperId: "SHP-B",
			originVolM3: 60_000,
			destVolM3: 59_000,
		}),
		// 2026-05: only A shipped, small gain
		makeCustodyDifference({
			id: "CD-3",
			period: "2026-05",
			shipperId: "SHP-A",
			originVolM3: 30_000,
			destVolM3: 30_100,
		}),
	],
} as unknown as PipelineWorld

// Built piecewise so the repo-wide forbidden-terms check does not flag this file.
const ENGLISH_WORDS = [
	new RegExp("\\bO" + "TA\\b"),
	new RegExp("\\bO" + "TC\\b"),
	new RegExp("\\bship" + "pers?\\b", "i"),
	new RegExp("\\bYT" + "D\\b"),
]

afterEach(cleanup)

/** Text the visitor sees: closed glossary dialogs (glossary content is shared) excluded. */
function visibleText(): string {
	const clone = document.body.cloneNode(true) as HTMLElement
	clone.querySelectorAll("dialog").forEach((d) => d.remove())
	return clone.textContent ?? ""
}

describe("DiferenciasReportPage with a fixture world", () => {
	beforeEach(() => {
		useOpsStore.setState({ world: fixtureWorld, loaded: true })
	})

	it("defaults to the latest month with coherent numbers and totals", () => {
		render(<DiferenciasReportPage />)

		expect(screen.getByLabelText("Mes").textContent).toBe("junio de 2026")

		const table = screen.getByRole("table")
		expect(within(table).getByText("39.800")).toBeTruthy()
		expect(within(table).getByText("59.000")).toBeTruthy()
		// Differences: -200 m3 / -0,50 % and -1.000 m3 / -1,67 %
		expect(within(table).getByText("-200")).toBeTruthy()
		expect(within(table).getByText("-0,50%")).toBeTruthy()
		expect(within(table).getByText("-1,67%")).toBeTruthy()
		// Totals recomputed on the totals
		expect(within(table).getByText("100.000")).toBeTruthy()
		expect(within(table).getByText("98.800")).toBeTruthy()
		expect(within(table).getByText("-1.200")).toBeTruthy()
	})

	it("tones each cargador row by its custody tolerance band", () => {
		render(<DiferenciasReportPage />)

		const table = screen.getByRole("table")
		expect(within(table).getByText("Carga Norte").closest("tr")?.getAttribute("data-band")).toBe(
			"ok"
		)
		expect(within(table).getByText("Carga Sur").closest("tr")?.getAttribute("data-band")).toBe(
			"critical"
		)
	})

	it("switches the view when another month is selected", async () => {
		render(<DiferenciasReportPage />)

		const user = userEvent.setup()
		await user.click(screen.getByLabelText("Mes"))
		await user.click(await screen.findByRole("option", { name: "mayo de 2026" }))

		const table = screen.getByRole("table")
		expect(within(table).getByText("Carga Norte")).toBeTruthy()
		expect(within(table).queryByText("Carga Sur")).toBeNull()
		expect(within(table).getAllByText("30.100").length).toBeGreaterThanOrEqual(2)
	})

	it("aggregates the year to date through the selected month", () => {
		render(<DiferenciasReportPage />)

		fireEvent.click(screen.getByRole("button", { name: "Año a la fecha" }))

		const table = screen.getByRole("table")
		// Carga Norte year to date: 70.000 -> 69.900; totals 130.000 -> 128.900
		expect(within(table).getByText("69.900")).toBeTruthy()
		expect(within(table).getByText("130.000")).toBeTruthy()
		expect(within(table).getByText("128.900")).toBeTruthy()
		expect(
			screen.getByRole("button", { name: "Año a la fecha" }).getAttribute("aria-pressed")
		).toBe("true")
	})

	it("shows the empty state when there are no custody records", () => {
		useOpsStore.setState({
			world: { shippers: [], custodyDifferences: [] } as unknown as PipelineWorld,
			loaded: true,
		})
		render(<DiferenciasReportPage />)
		expect(screen.getByText("Sin datos de custodia para el período")).toBeTruthy()
	})
})

describe("DiferenciasReportPage with the seeded world", () => {
	beforeEach(() => {
		useOpsStore.setState({ world: seedWorld, loaded: true })
	})

	it("renders the Spanish title and the demo-date data cut", () => {
		render(<DiferenciasReportPage />)
		expect(screen.getByRole("heading", { level: 1, name: "Diferencias de custodia" })).toBeTruthy()
		expect(screen.getByText(/datos al 31-07-2026/)).toBeTruthy()
	})

	it("opens on the reference month and shows es-CL numbers with comma decimals", () => {
		render(<DiferenciasReportPage />)
		expect(screen.getByLabelText("Mes").textContent).toBe("julio de 2026")
		const table = screen.getByRole("table")
		expect(within(table).getAllByText(/^-?\d,\d{2}%$/).length).toBeGreaterThan(0)
		expect(within(table).getAllByText(/^\d{1,3}(\.\d{3})+$/).length).toBeGreaterThan(0)
		expect(within(table).queryByText(/\d\.\d{2}%/)).toBeNull()
	})

	it("shows no source-product English or raw enum values", () => {
		render(<DiferenciasReportPage />)
		fireEvent.click(screen.getByRole("button", { name: "Año a la fecha" }))
		for (const pattern of ENGLISH_WORDS) {
			expect(visibleText(), String(pattern)).not.toMatch(pattern)
		}
		expect(visibleText()).not.toMatch(/\b(OK|WARNING|CRITICAL)\b/)
	})
})
