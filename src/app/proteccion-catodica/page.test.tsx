// @vitest-environment jsdom
/**
 * Render test for /proteccion-catodica: Spanish UI only, es-CL numbers, and the
 * map / table / detail panels sharing one selection.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react"

vi.mock("next/navigation", () => ({
	useSearchParams: vi.fn(() => new URLSearchParams()),
	useRouter: vi.fn(() => ({ replace: vi.fn() })),
	usePathname: vi.fn(() => "/proteccion-catodica"),
}))

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { groupReadingsByKm } from "@/ops/lib/integrity/selectors"
import { useOpsStore } from "@/ops/store/worldStore"
import { useSelectionStore } from "@/ops/store/selectionStore"
import ProteccionCatodicaPage from "./page"

const seedWorld = seedData as unknown as PipelineWorld

beforeEach(() => {
	useOpsStore.setState({ world: seedWorld, loaded: true })
	useSelectionStore.getState().clearSelection()
})

afterEach(cleanup)

describe("ProteccionCatodicaPage", () => {
	it("renders the Spanish title and the demo-date data cut", () => {
		render(<ProteccionCatodicaPage />)
		expect(screen.getByRole("heading", { level: 1, name: "Protección catódica" })).toBeTruthy()
		expect(screen.getByText(/datos al 31-07-2026/)).toBeTruthy()
	})

	it("shows no English enum values as visible text", () => {
		render(<ProteccionCatodicaPage />)
		for (const value of ["OK", "WARNING", "CRITICAL"]) {
			expect(screen.queryByText(value), value).toBeNull()
		}
		expect(document.body.textContent).not.toMatch(/\b(OK|WARNING|CRITICAL|DEGRADING)\b/)
	})

	it("shows readings with a comma decimal and the V unit", () => {
		render(<ProteccionCatodicaPage />)
		const table = screen.getByRole("table")
		const cells = within(table).getAllByText(/^-\d,\d{3} V$/)
		expect(cells.length).toBe(groupReadingsByKm(seedWorld.cathodicReadings).size)
		expect(within(table).queryByText(/\d\.\d{3} V/)).toBeNull()
	})

	it("marks the simulated percentage of protected points", () => {
		render(<ProteccionCatodicaPage />)
		expect(screen.getByText("Resultado simulado")).toBeTruthy()
	})

	it("selecting a table row opens the detail with cross-module links", () => {
		render(<ProteccionCatodicaPage />)
		expect(screen.getByText(/Selecciona un punto/)).toBeTruthy()
		fireEvent.click(screen.getAllByRole("button", { name: /^Ver historial del punto PK/ })[0])
		expect(screen.queryByText(/Selecciona un punto/)).toBeNull()
		expect(screen.getByRole("link", { name: "Ver en Sala de control" })).toBeTruthy()
		expect(screen.getByRole("link", { name: "Ver en Mantenimiento" })).toBeTruthy()
		expect(screen.queryByRole("link", { name: "Ver en Protección catódica" })).toBeNull()
	})
})
