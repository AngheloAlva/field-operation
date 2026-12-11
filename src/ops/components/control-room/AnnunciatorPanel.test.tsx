// @vitest-environment jsdom
/**
 * AnnunciatorPanel tests — one cell per line station, rolling up the tanks of
 * the facilities inside it, so the tally agrees with the status rail.
 */

import { render, screen, cleanup } from "@testing-library/react"
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { useSimulationStore } from "@/ops/store/simulationStore"
import { useSelectionStore } from "@/ops/store/selectionStore"
import { AnnunciatorPanel } from "./AnnunciatorPanel"

afterEach(cleanup)

const seedWorld = seedData as unknown as PipelineWorld

beforeEach(() => {
	useSimulationStore.getState().init(seedWorld)
	useSelectionStore.getState().clearSelection()
})

describe("station roll-up", () => {
	it("counts the tank yard inside Terminal Costa in the terminal cell", () => {
		render(<AnnunciatorPanel world={seedWorld} />)
		// TK-TERMCOSTA-02 (tank yard, a facility of Terminal Costa) sits at 88 %.
		const cell = screen.getByRole("button", { name: /^Terminal Costa,/ })
		expect(cell.getAttribute("aria-label")).toBe("Terminal Costa, estado precaución, llenado 88%")
		expect(cell.textContent).toContain("6 TK")
		expect(screen.getByRole("region", { name: "Anunciador de estaciones" }).textContent).toContain(
			"1 PRECAUCIÓN"
		)
	})

	it("keeps a station without facilities on its own tanks", () => {
		render(<AnnunciatorPanel world={seedWorld} />)
		const cell = screen.getByRole("button", { name: /Portezuelo,/ })
		expect(cell.getAttribute("aria-label")).toContain("estado nominal, llenado 69%")
		expect(cell.textContent).toContain("2 TK")
	})
})
