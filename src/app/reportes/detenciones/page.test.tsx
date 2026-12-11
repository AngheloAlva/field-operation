// @vitest-environment jsdom
/**
 * Tests for /reportes/detenciones — stoppage events, per-month totals and the
 * responsible-side breakdown, always in Spanish (never the raw enum values).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, within, cleanup } from "@testing-library/react"

vi.mock("next/navigation", () => ({
	useSearchParams: vi.fn(() => new URLSearchParams()),
	useRouter: vi.fn(() => ({ replace: vi.fn() })),
	usePathname: vi.fn(() => "/reportes/detenciones"),
}))

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineStoppage, PipelineWorld } from "@/ops/lib/domain"
import { StoppageResponsible } from "@/ops/lib/domain"
import { useOpsStore } from "@/ops/store/worldStore"
import DetencionesPage from "./page"

const seedWorld = seedData as unknown as PipelineWorld

const pipelineStoppages: PipelineStoppage[] = [
	{
		id: "STP-1",
		period: "2026-05",
		startedAt: "2026-05-10T08:00:00.000Z",
		durationHours: 12.5,
		responsible: StoppageResponsible.OPERADOR,
		cause: "Corte de energía en estación intermedia",
	},
	{
		id: "STP-2",
		period: "2026-05",
		startedAt: "2026-05-20T19:00:00.000Z",
		durationHours: 4.5,
		responsible: StoppageResponsible.CARGADOR,
		cause: "Falla de válvula en terminal",
	},
	{
		id: "STP-3",
		period: "2026-03",
		startedAt: "2026-03-02T01:00:00.000Z",
		durationHours: 8,
		responsible: StoppageResponsible.OPERADOR,
		cause: "Mantenimiento programado de bombas",
	},
	{
		id: "STP-4",
		period: "2026-06",
		startedAt: "2026-06-01T04:00:00.000Z",
		durationHours: 3,
		responsible: StoppageResponsible.AMBOS,
		cause: "Clima adverso en alta montaña",
	},
]

afterEach(cleanup)

describe("DetencionesPage — fixture world", () => {
	beforeEach(() => {
		useOpsStore.setState({
			world: { pipelineStoppages } as unknown as PipelineWorld,
			loaded: true,
		})
	})

	it("renders the Spanish title and the demo-date data cut", () => {
		render(<DetencionesPage />)
		expect(screen.getByRole("heading", { level: 1, name: "Detenciones de línea" })).toBeTruthy()
		expect(screen.getByText(/datos al 31-07-2026/)).toBeTruthy()
	})

	it("totals count and hours per month, only for months with events", () => {
		render(<DetencionesPage />)
		const monthly = screen.getByRole("table", { name: /detenciones por mes/i })
		const march = within(monthly).getByText("mar 2026").closest("tr")
		const may = within(monthly).getByText("may 2026").closest("tr")
		expect(within(march as HTMLElement).getByText("8,0")).toBeTruthy()
		expect(within(may as HTMLElement).getByText("2")).toBeTruthy()
		expect(within(may as HTMLElement).getByText("17,0")).toBeTruthy()
		// Sparse months are omitted, never fabricated with zeros
		expect(within(monthly).queryByText("abr 2026")).toBeNull()
		const total = within(monthly)
			.getByText(/^total$/i)
			.closest("tr")
		expect(within(total as HTMLElement).getByText("4")).toBeTruthy()
		expect(within(total as HTMLElement).getByText("28,0")).toBeTruthy()
	})

	it("breaks stopped hours down by responsible side, in Spanish", () => {
		render(<DetencionesPage />)
		const breakdown = screen.getByRole("list", { name: /horas por responsable/i })
		const items = within(breakdown).getAllByRole("listitem")
		expect(items).toHaveLength(3)
		// Operador leads: 20,5 h → 73,2 % of the 28 stopped hours
		expect(within(items[0]).getByText("Operador")).toBeTruthy()
		expect(within(items[0]).getByText(/20,5/)).toBeTruthy()
		expect(within(items[0]).getByText(/73,2/)).toBeTruthy()
		expect(within(items[1]).getByText("Cargador")).toBeTruthy()
		expect(within(items[2]).getByText("Compartida")).toBeTruthy()
		expect(document.body.textContent).not.toMatch(/\b(OPERADOR|CARGADOR|AMBOS)\b/)
	})

	it("lists the events most recent first with responsible and cause", () => {
		render(<DetencionesPage />)
		const events = screen.getByRole("table", { name: /eventos de detención/i })
		const rows = within(events)
			.getAllByRole("row")
			.map((row) => row.textContent ?? "")
			.filter((text) => /\d{4}/.test(text))
		expect(rows[0]).toContain("Clima adverso en alta montaña")
		expect(rows[0]).toContain("01-06-2026 04:00")
		expect(rows[3]).toContain("Mantenimiento programado de bombas")
		expect(within(events).getByText("Falla de válvula en terminal")).toBeTruthy()
		expect(within(events).getByText("12,5")).toBeTruthy()
	})

	it("shows the empty state when there are no stoppages", () => {
		useOpsStore.setState({
			world: { pipelineStoppages: [] } as unknown as PipelineWorld,
			loaded: true,
		})
		render(<DetencionesPage />)
		expect(screen.getByText(/sin detenciones registradas/i)).toBeTruthy()
	})
})

describe("DetencionesPage — committed seed", () => {
	beforeEach(() => {
		useOpsStore.setState({ world: seedWorld, loaded: true })
	})

	it("lists every seeded stoppage, plus the two of the daily reports, with Spanish labels and no source words", () => {
		render(<DetencionesPage />)
		const events = screen.getByRole("table", { name: /eventos de detención/i })
		const rows = within(events).getAllByRole("row").slice(1)
		expect(rows).toHaveLength(seedWorld.pipelineStoppages.length + 2)
		const text = document.body.textContent ?? ""
		expect(text).not.toMatch(/\b(OPERADOR|CARGADOR|AMBOS|BOTH)\b/)
		expect(text).not.toMatch(new RegExp("\\bO" + "TA\\b"))
		expect(text).not.toMatch(new RegExp("\\bO" + "TC\\b"))
		expect(text).not.toMatch(new RegExp("Mission " + "Control", "i"))
	})
})

describe("DetencionesPage — demo world", () => {
	it("counts in July the stoppages of the daily reports", () => {
		useOpsStore.setState({ world: seedWorld, loaded: true })
		render(<DetencionesPage />)
		const monthly = screen.getByRole("table", { name: /detenciones por mes/i })
		const july = within(monthly).getByText("jul 2026").closest("tr")
		expect(within(july as HTMLElement).getByText("2")).toBeTruthy()
		expect(within(july as HTMLElement).getByText("5,7")).toBeTruthy()
	})
})
