// @vitest-environment jsdom
/**
 * Render test for /linea: Spanish UI only, es-CL numbers, the five corridor
 * stations with Terminal Costa's facilities nested under it, and the links
 * into the other operations modules.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, cleanup, within } from "@testing-library/react"

vi.mock("next/navigation", () => ({
	useSearchParams: vi.fn(() => new URLSearchParams()),
	useRouter: vi.fn(() => ({ replace: vi.fn() })),
	usePathname: vi.fn(() => "/linea"),
}))

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { useOpsStore } from "@/ops/store/worldStore"
import LineaPage from "./page"

const seedWorld = seedData as unknown as PipelineWorld
const topLevelStations = seedWorld.stations.filter((station) => !station.parentId)

beforeEach(() => {
	useOpsStore.setState({ world: seedWorld, loaded: true })
})

afterEach(cleanup)

describe("LineaPage", () => {
	it("renders the Spanish title and the demo-date data cut", () => {
		render(<LineaPage />)
		expect(screen.getByRole("heading", { level: 1, name: "Vista de la línea" })).toBeTruthy()
		expect(screen.getByText(/datos al 31-07-2026/)).toBeTruthy()
	})

	it("shows no English enum values or source wording as visible text", () => {
		render(<LineaPage />)
		expect(document.body.textContent).not.toMatch(
			/\b(OK|WARNING|CRITICAL|PERMIT|LOTO|ALERT|PLANNED|IN_PROGRESS|ON_HOLD|COMPLETED)\b/
		)
		expect(document.body.textContent).not.toMatch(/\boverview\b/i)
	})

	it("lists every top-level station linked to the control room, with facilities nested", () => {
		render(<LineaPage />)
		const panel = screen.getByRole("list", { name: /^Instalaciones de Terminal Costa/ })
		const facilities = seedWorld.stations.filter((station) => station.parentId)
		expect(facilities.length).toBeGreaterThan(0)
		for (const facility of facilities) {
			expect(within(panel).getByText(facility.name)).toBeTruthy()
		}
		for (const station of topLevelStations) {
			const links = screen.getAllByRole("link", { name: station.name })
			expect(links[0].getAttribute("href")).toBe(`/sala-de-control?focus=${station.id}`)
		}
	})

	it("formats the latest cathodic reading with a comma decimal and the V unit", () => {
		render(<LineaPage />)
		expect(screen.getAllByText(/^-\d,\d{3} V$/).length).toBe(1)
		expect(screen.queryByText(/-\d\.\d{3} V/)).toBeNull()
	})

	it("counts work orders by status and links to Mantenimiento", () => {
		render(<LineaPage />)
		const inProgress = seedWorld.workOrders.filter((order) => order.status === "IN_PROGRESS")
		const planned = seedWorld.workOrders.filter((order) => order.status === "PLANNED")
		const activeRow = screen.getByText("Activas (en progreso + planificadas)").parentElement!
		expect(within(activeRow).getByText(String(inProgress.length + planned.length))).toBeTruthy()
		expect(screen.getByRole("link", { name: "Ver en Mantenimiento" }).getAttribute("href")).toBe(
			"/mantenimiento"
		)
	})
})
