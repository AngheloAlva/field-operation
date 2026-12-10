// @vitest-environment jsdom
/**
 * SelectionDock tests — the detail of the current selection, docked to the
 * bottom of the viewport. Covers: nothing selected renders nothing, a tank
 * shows its live level, a station shows its state and tanks, the custody
 * valve explains itself, and the dock closes by button and by Escape.
 */

import { render, screen, fireEvent, act, cleanup } from "@testing-library/react"
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { CANONICAL_STATION_TAGS, CUSTODY_MANIFOLD_TAG } from "@/ops/lib/data/canonical"
import { useSimulationStore } from "@/ops/store/simulationStore"
import { useSelectionStore, EntityType } from "@/ops/store/selectionStore"
import { SelectionDock } from "./SelectionDock"

afterEach(cleanup)

const seedWorld = seedData as unknown as PipelineWorld
const tankR101 = seedWorld.tanks.find((t) => t.tag === "TK-R101")!
const terminal = seedWorld.stations.find((s) => s.tag === CANONICAL_STATION_TAGS.ENTREGA)!
const valve = seedWorld.equipment.find((e) => e.tag === CUSTODY_MANIFOLD_TAG)!

function select(id: string, type: EntityType) {
	act(() => useSelectionStore.getState().selectEntity(id, type))
}

beforeEach(() => {
	useSimulationStore.getState().init(seedWorld)
	useSelectionStore.getState().clearSelection()
})

describe("SelectionDock", () => {
	it("renders nothing while nothing is selected", () => {
		const { container } = render(<SelectionDock world={seedWorld} />)
		expect(container.firstChild).toBeNull()
	})

	it("shows the selected tank with its live level", () => {
		render(<SelectionDock world={seedWorld} />)
		select(tankR101.id, EntityType.TANK)
		const dock = screen.getByRole("complementary", { name: "Detalle de la selección" })
		expect(dock.textContent).toContain("TK-R101")
		expect(dock.textContent).toContain("60%")
		expect(dock.textContent).toContain("18.000 de 30.000 m³")

		act(() => useSimulationStore.getState().applyCapturedLevels({ [tankR101.id]: 30000 }))
		expect(dock.textContent).toContain("100%")
		expect(dock.textContent).toContain("Alarma de nivel alto")
	})

	it("shows the selected station with its state and its tanks", () => {
		render(<SelectionDock world={seedWorld} />)
		select(terminal.id, EntityType.STATION)
		const dock = screen.getByRole("complementary", { name: "Detalle de la selección" })
		expect(dock.textContent).toContain("Terminal Costa")
		expect(dock.textContent).toContain("Equipo bloqueado")
		for (const tank of seedWorld.tanks.filter((t) => t.stationId === terminal.id)) {
			expect(dock.textContent, tank.tag).toContain(tank.tag)
		}
		expect(screen.getByRole("link", { name: "Ver en Mantenimiento" })).toBeTruthy()
	})

	it("explains the custody valve", () => {
		render(<SelectionDock world={seedWorld} />)
		select(valve.id, EntityType.EQUIPMENT)
		const dock = screen.getByRole("complementary", { name: "Detalle de la selección" })
		expect(dock.textContent).toContain(CUSTODY_MANIFOLD_TAG)
		expect(dock.textContent).toContain("Válvula de custodia")
		expect(dock.textContent).toMatch(/Recepción \(15 °C\) a Entrega \(60 °F\)/)
	})

	it("closes with its button and clears the selection", () => {
		render(<SelectionDock world={seedWorld} />)
		select(tankR101.id, EntityType.TANK)
		fireEvent.click(screen.getByRole("button", { name: "Cerrar detalle" }))
		expect(useSelectionStore.getState().selectedEntityId).toBeNull()
		expect(screen.queryByRole("complementary")).toBeNull()
	})

	it("closes with Escape", () => {
		render(<SelectionDock world={seedWorld} />)
		select(tankR101.id, EntityType.TANK)
		fireEvent.keyDown(window, { key: "Escape" })
		expect(useSelectionStore.getState().selectedEntityId).toBeNull()
	})
})
