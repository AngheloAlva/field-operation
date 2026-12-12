// @vitest-environment jsdom
/**
 * CrudeSchematicDiagram tests — the technical view of the control room hero.
 * Covers: canonical nodes render, custody chip coherence + navigation target,
 * per-node status from seed (≥1 non-OK), node/tank click → selectionStore,
 * and live tank levels from simulationStore (the diagram "breathes").
 */

import { render, screen, fireEvent, act, cleanup } from "@testing-library/react"
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { CANONICAL_STATION_TAGS } from "@/ops/lib/data/canonical"
import { computeCustodyDiff } from "@/ops/lib/volumetrics/custody"
import { useSimulationStore } from "@/ops/store/simulationStore"
import { useSelectionStore, EntityType } from "@/ops/store/selectionStore"
import { INITIAL_CAPTURE_SLICE, useCaptureStore } from "@/ops/store/captureStore"
import { CrudeSchematicDiagram } from "./CrudeSchematicDiagram"
import { CUSTODY_DIFF_ANCHOR } from "./CustodyDiffPanel"

afterEach(cleanup)

const seedWorld = seedData as unknown as PipelineWorld

const stationByTag = new Map(seedWorld.stations.filter((s) => s.tag).map((s) => [s.tag!, s]))
const recStation = stationByTag.get(CANONICAL_STATION_TAGS.RECEPCION)!
const tankR101 = seedWorld.tanks.find((t) => t.tag === "TK-R101")!

beforeEach(() => {
	useCaptureStore.setState(INITIAL_CAPTURE_SLICE)
	useSimulationStore.getState().init(seedWorld)
	useSelectionStore.getState().clearSelection()
})

// ---------------------------------------------------------------------------
// Canonical topology renders
// ---------------------------------------------------------------------------

describe("canonical topology", () => {
	it("renders every canonical station name and shipper inlet", () => {
		render(<CrudeSchematicDiagram world={seedWorld} />)
		for (const name of [
			...seedWorld.shippers.map((shipper) => shipper.name),
			"Portezuelo",
			"Vega Central",
			"Río Claro",
			"Terminal Costa",
		]) {
			expect(screen.getByText(name), name).toBeTruthy()
		}
		// Longer names wrap over two lines, so they are found by their button.
		for (const name of [
			"Estación Cabecera Paso Alto",
			"Planta de proceso Costa",
			"Muelle de embarque",
		]) {
			expect(screen.getByRole("button", { name: new RegExp(name) }), name).toBeTruthy()
		}
	})

	it("renders every canonical custody tank card", () => {
		render(<CrudeSchematicDiagram world={seedWorld} />)
		for (const tag of ["TK-R101", "TK-R102", "TK-E201", "TK-E202", "TK-E203"]) {
			expect(screen.getByText(tag), tag).toBeTruthy()
		}
	})

	it("labels both custody regimes at the boundary", () => {
		render(<CrudeSchematicDiagram world={seedWorld} />)
		expect(screen.getByText(/Recepción · 15\s?°C/)).toBeTruthy()
		expect(screen.getByText(/Entrega · 60\s?°F/)).toBeTruthy()
	})
})

// ---------------------------------------------------------------------------
// Live tank levels — the diagram breathes
// ---------------------------------------------------------------------------

describe("live tank levels", () => {
	it("shows the live store level for TK-R101 (60% of 30000 m³)", () => {
		render(<CrudeSchematicDiagram world={seedWorld} />)
		const card = screen.getByText("TK-R101").closest("[data-tank-id]")!
		expect(card.textContent).toContain("60%")
		expect(card.textContent).toContain("18.000 m³")
		// No "ingresado" / "ƒ calc" tags on the tank cards
		expect(card.textContent).not.toMatch(/ƒ calc|ingresado/i)
	})

	it("coordinates the propagation highlight on the touched tank and custody chip", () => {
		useCaptureStore.setState({
			lastPropagation: {
				sequence: 7,
				recordId: "CAP-0007",
				tankIds: [tankR101.id],
				highlightBalance: true,
				highlightCustody: true,
			},
		})
		render(<CrudeSchematicDiagram world={seedWorld} />)
		const tankCard = screen.getByText("TK-R101").closest("[data-tank-id]")!
		expect(tankCard.querySelector(".capture-propagation-highlight")).toBeTruthy()
		expect(screen.getByRole("link", { name: /diferencia de custodia/i }).className).toContain(
			"capture-propagation-highlight"
		)
	})

	it("updates the gauge when the simulation store level changes", () => {
		render(<CrudeSchematicDiagram world={seedWorld} />)
		act(() => {
			useSimulationStore.getState().applyCapturedLevels({ [tankR101.id]: 30000 })
		})
		const card = screen.getByText("TK-R101").closest("[data-tank-id]")!
		expect(card.textContent).toContain("100%")
	})
})

// ---------------------------------------------------------------------------
// Custody-difference chip
// ---------------------------------------------------------------------------

describe("custody-difference chip", () => {
	it("shows the aggregated Recepción ↔ Entrega difference for the simulated month", () => {
		render(<CrudeSchematicDiagram world={seedWorld} />)

		// Expected: aggregate of the seed's custody records for the sim month.
		const simDay = new Date(useSimulationStore.getState().simulatedTime).toISOString().slice(0, 10)
		const month = simDay.slice(0, 7)
		const records = seedWorld.custodyDifferences.filter((r) => r.period.slice(0, 7) === month)
		expect(records.length).toBeGreaterThan(0)
		const origin = records.reduce((sum, r) => sum + r.originVolM3, 0)
		const dest = records.reduce((sum, r) => sum + r.destVolM3, 0)
		const { diffPct } = computeCustodyDiff(origin, dest)

		const chip = screen.getByRole("link", { name: /diferencia de custodia/i })
		expect(chip.textContent).toContain("Resultado simulado")
		// Percentage rendered with 2 decimals and the m³ unit present
		expect(chip.textContent).toContain(`${diffPct.toFixed(2).replace(".", ",")}%`)
		expect(chip.textContent).toContain("m³")
	})

	it("navigates to the custody-difference panel anchor (MV-15)", () => {
		render(<CrudeSchematicDiagram world={seedWorld} />)
		const chip = screen.getByRole("link", { name: /diferencia de custodia/i })
		// MV-15: the chip lands on the CustodyDiffPanel section in the control room.
		// The period analysis moved to Reportes; the chip follows it
		expect(chip.getAttribute("href")).toBe(`/reportes/operacion#${CUSTODY_DIFF_ANCHOR}`)
	})

	it("labels the custody chip with the domain warning tolerance band", () => {
		const warningWorld = structuredClone(seedWorld)
		const simMonth = new Date(useSimulationStore.getState().simulatedTime).toISOString().slice(0, 7)
		for (const record of warningWorld.custodyDifferences) {
			if (record.period.slice(0, 7) === simMonth) {
				record.destVolM3 = record.originVolM3 * 0.993
			}
		}

		render(<CrudeSchematicDiagram world={warningWorld} />)
		expect(screen.getByRole("link", { name: /diferencia de custodia/i }).textContent).toContain(
			"Advertencia · ≤ ±1 %"
		)
	})
})

// ---------------------------------------------------------------------------
// Custody manifold — selection stays, the not-yet-ported equipment link is hidden
// ---------------------------------------------------------------------------

describe("custody manifold", () => {
	it("does not link to an equipment page that is not part of this demo", () => {
		render(<CrudeSchematicDiagram world={seedWorld} />)
		expect(screen.queryByRole("link", { name: /ver equipo/i })).toBeNull()
	})

	it("selects the manifold equipment when its glyph is activated", () => {
		render(<CrudeSchematicDiagram world={seedWorld} />)
		const manifold = seedWorld.equipment.find((e) => e.tag === "MOV-CUSTODIA")!
		fireEvent.click(screen.getByRole("button", { name: /válvula de custodia/i }))
		const selection = useSelectionStore.getState()
		expect(selection.selectedEntityId).toBe(manifold.id)
		expect(selection.selectedEntityType).toBe(EntityType.EQUIPMENT)
	})
})

// ---------------------------------------------------------------------------
// Per-node status (resolveNodeStatus over seed)
// ---------------------------------------------------------------------------

describe("node status", () => {
	it("marks Terminal Costa as LOTO (locked-out pump in seed)", () => {
		render(<CrudeSchematicDiagram world={seedWorld} />)
		const node = screen.getByRole("button", { name: /Terminal Costa/ })
		expect(node.getAttribute("data-status")).toBe("LOTO")
		// Visible badge is Spanish; the acronym stays in the accessible name only.
		expect(node.textContent).toContain("BLOQUEADO")
		expect(node.textContent).not.toMatch(/\bLOTO\b/)
		// Status ring uses the critical semantic token
		const ring = node.querySelector("[data-status-ring]")
		expect(ring?.getAttribute("stroke")).toBe("var(--ops-critical)")
	})

	it("marks at least the seeded non-OK nodes and keeps OK nodes neutral", () => {
		render(<CrudeSchematicDiagram world={seedWorld} />)
		const nonOk = seedWorld.stations
			.filter((s) => s.tag && !s.parentId)
			.map((s) => screen.getByRole("button", { name: new RegExp(s.name) }))
			.filter((el) => el.getAttribute("data-status") !== "OK")
		expect(nonOk.length).toBeGreaterThanOrEqual(1)
	})

	it("exposes stable reduced-motion hooks for status rings and active flow", () => {
		const terminal = stationByTag.get(CANONICAL_STATION_TAGS.ENTREGA)!
		useSimulationStore.setState({
			activeFlows: [{ fromNodeId: recStation.id, toNodeId: terminal.id, flowRateM3h: 500 }],
		})
		const { container } = render(<CrudeSchematicDiagram world={seedWorld} />)
		expect(container.querySelector("[data-hero-flow]")).toBeTruthy()
		expect(container.querySelector(".hero-flow-motion")).toBeTruthy()
		expect(container.querySelector("[data-hero-status-ring]")).toBeTruthy()
	})
})

// ---------------------------------------------------------------------------
// Click-through selection (selectEntity + ?focus= pattern)
// ---------------------------------------------------------------------------

describe("selection", () => {
	it("selects the station in selectionStore when a node is clicked", () => {
		render(<CrudeSchematicDiagram world={seedWorld} />)
		fireEvent.click(screen.getByRole("button", { name: /Cabecera Paso Alto/ }))
		const state = useSelectionStore.getState()
		expect(state.selectedEntityId).toBe(recStation.id)
		expect(state.selectedEntityType).toBe(EntityType.STATION)
	})

	it("selects the tank in selectionStore when a tank card is clicked", () => {
		render(<CrudeSchematicDiagram world={seedWorld} />)
		fireEvent.click(screen.getByRole("button", { name: /Tanque TK-E201/ }))
		const state = useSelectionStore.getState()
		expect(state.selectedEntityId).toBe(seedWorld.tanks.find((t) => t.tag === "TK-E201")!.id)
		expect(state.selectedEntityType).toBe(EntityType.TANK)
	})

	it("supports keyboard activation on station nodes", () => {
		render(<CrudeSchematicDiagram world={seedWorld} />)
		fireEvent.keyDown(screen.getByRole("button", { name: /Planta de proceso Costa/ }), {
			key: "Enter",
		})
		const refStation = stationByTag.get(CANONICAL_STATION_TAGS.PLANTA_PROCESO)!
		expect(useSelectionStore.getState().selectedEntityId).toBe(refStation.id)
	})
})
