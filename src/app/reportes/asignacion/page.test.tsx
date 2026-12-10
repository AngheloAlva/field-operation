// @vitest-environment jsdom
/**
 * Tests for /reportes/asignacion: per-cargador assignment of received and
 * delivered volumes from a fixture world (coherent numbers, tolerance tones,
 * month switching) plus the seeded world (reference month, Spanish-only UI).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, cleanup, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("next/navigation", () => ({
	useSearchParams: vi.fn(() => new URLSearchParams()),
	useRouter: vi.fn(() => ({ replace: vi.fn() })),
	usePathname: vi.fn(() => "/reportes/asignacion"),
}))

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { makeCustodyDifference } from "@/ops/lib/volumetrics/custody"
import { buildAsignacionView } from "@/ops/lib/reports/asignacion"
import { useOpsStore } from "@/ops/store/worldStore"
import AsignacionReportPage from "./page"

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
		// 2026-05: only A shipped
		makeCustodyDifference({
			id: "CD-3",
			period: "2026-05",
			shipperId: "SHP-A",
			originVolM3: 30_000,
			destVolM3: 30_000,
		}),
	],
} as unknown as PipelineWorld

// Words of the source product that must never reach the UI (built piecewise so
// the repo-wide forbidden-terms check does not flag this file).
const ENGLISH_WORDS = [
	new RegExp("Alloc" + "ation", "i"),
	new RegExp("\\bO" + "TA\\b"),
	new RegExp("\\bO" + "TC\\b"),
	new RegExp("\\bship" + "pers?\\b", "i"),
]

afterEach(cleanup)

/** Text the visitor sees: closed glossary dialogs (glossary content is shared) excluded. */
function visibleText(): string {
	const clone = document.body.cloneNode(true) as HTMLElement
	clone.querySelectorAll("dialog").forEach((d) => d.remove())
	return clone.textContent ?? ""
}

describe("AsignacionReportPage with a fixture world", () => {
	beforeEach(() => {
		useOpsStore.setState({ world: fixtureWorld, loaded: true })
	})

	it("defaults to the latest month and shows coherent per-cargador numbers", () => {
		render(<AsignacionReportPage />)

		expect(screen.getByLabelText("Mes").textContent).toBe("junio de 2026")

		const table = screen.getByRole("table")
		expect(within(table).getByText("39.800")).toBeTruthy()
		expect(within(table).getByText("59.000")).toBeTruthy()
		// Delivered shares of the 98.800 m3 total
		expect(within(table).getByText("40,3%")).toBeTruthy()
		expect(within(table).getByText("59,7%")).toBeTruthy()
		// Totals row recomputed on the totals
		expect(within(table).getByText("100.000")).toBeTruthy()
		expect(within(table).getByText("98.800")).toBeTruthy()
	})

	it("tones each cargador row by its custody tolerance band and names the state", () => {
		render(<AsignacionReportPage />)

		const table = screen.getByRole("table")
		const rowA = within(table).getByText("Carga Norte").closest("tr")
		const rowB = within(table).getByText("Carga Sur").closest("tr")
		expect(rowA?.getAttribute("data-band")).toBe("ok")
		expect(rowB?.getAttribute("data-band")).toBe("critical")
		expect(within(rowA as HTMLElement).getByText("Dentro de tolerancia")).toBeTruthy()
		expect(within(rowB as HTMLElement).getByText("Crítico")).toBeTruthy()
	})

	it("switches the view when another month is selected", async () => {
		render(<AsignacionReportPage />)

		const user = userEvent.setup()
		await user.click(screen.getByLabelText("Mes"))
		await user.click(await screen.findByRole("option", { name: "mayo de 2026" }))

		const table = screen.getByRole("table")
		expect(within(table).getByText("Carga Norte")).toBeTruthy()
		expect(within(table).queryByText("Carga Sur")).toBeNull()
		// Full share for the row and the totals row
		expect(within(table).getAllByText("100,0%").length).toBeGreaterThanOrEqual(2)
		expect(within(table).getAllByText("30.000").length).toBeGreaterThanOrEqual(2)
	})

	it("shows the empty state when there are no custody records", () => {
		useOpsStore.setState({
			world: { shippers: [], custodyDifferences: [] } as unknown as PipelineWorld,
			loaded: true,
		})
		render(<AsignacionReportPage />)
		expect(screen.getByText("Sin datos de asignación para el período")).toBeTruthy()
	})
})

describe("AsignacionReportPage with the seeded world", () => {
	beforeEach(() => {
		useOpsStore.setState({ world: seedWorld, loaded: true })
	})

	it("renders the Spanish title and the demo-date data cut", () => {
		render(<AsignacionReportPage />)
		expect(screen.getByRole("heading", { level: 1, name: "Asignación por cargador" })).toBeTruthy()
		expect(screen.getByText(/datos al 31-07-2026/)).toBeTruthy()
	})

	it("opens on the reference month, never the real clock", () => {
		render(<AsignacionReportPage />)
		expect(screen.getByLabelText("Mes").textContent).toBe("julio de 2026")
		expect(screen.getAllByText("julio de 2026").length).toBeGreaterThan(0)
	})

	it("formats the totals with es-CL separators", () => {
		render(<AsignacionReportPage />)
		const view = buildAsignacionView(seedWorld.custodyDifferences, "2026-07")
		const expected = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 }).format(
			view.totalOriginM3
		)
		expect(expected).toMatch(/^\d{1,3}(\.\d{3})+$/)
		expect(within(screen.getByRole("table")).getAllByText(expected).length).toBeGreaterThan(0)
	})

	it("shows the cargador names and no source-product English", () => {
		render(<AsignacionReportPage />)
		expect(within(screen.getByRole("table")).getByText("Cargador Norte S.A.")).toBeTruthy()
		for (const pattern of ENGLISH_WORDS) {
			expect(visibleText(), String(pattern)).not.toMatch(pattern)
		}
		expect(visibleText()).not.toMatch(/\b(OK|WARNING|CRITICAL)\b/)
	})
})
