// @vitest-environment jsdom
import { render, screen, cleanup } from "@testing-library/react"
import { describe, expect, it, vi, afterEach } from "vitest"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"

vi.mock("@/ops/store/simulationStore", () => ({
	selectTankLevel: () => () => 0,
	useActiveFlows: () => [],
	useSimulationStore: (selector: (state: { isRunning: boolean }) => unknown) =>
		selector({ isRunning: false }),
}))

vi.mock("@/ops/store/selectionStore", () => ({
	EntityType: { STATION: "STATION", TANK: "TANK" },
	useSelectionStore: (
		selector: (state: { selectedEntityId: null; selectEntity: () => void }) => unknown
	) => selector({ selectedEntityId: null, selectEntity: () => undefined }),
}))

vi.mock("./TankGauge", () => ({
	TankGauge: ({ label }: { label: string }) => <div>{label}</div>,
}))

import { FlowDiagram } from "./FlowDiagram"
import { shortStationName } from "@/ops/components/shared/stationName"

afterEach(cleanup)

const seedWorld = seedData as unknown as PipelineWorld
// Only stations on the KP axis are drawn; facilities inside a terminal are not.
const axisStations = seedWorld.stations.filter((station) => !station.parentId)

describe("FlowDiagram dense station labels", () => {
	it("keeps every seeded endpoint marker focusable with inline PK labels in separate lanes", () => {
		const { container } = render(<FlowDiagram world={seedWorld} />)
		const svg = container.querySelector("svg")

		expect(svg?.querySelector("title")?.textContent).toBe("Diagrama de flujo del oleoducto")

		for (const station of axisStations) {
			const marker = screen.getByRole("button", {
				name: `${station.name} · pk ${Math.round(station.km)}`,
			})
			expect(marker.getAttribute("tabindex")).toBe("0")
			expect(marker.querySelector("title")?.textContent).toBe(
				`${station.name} · pk ${Math.round(station.km)}`
			)
		}

		const labels = axisStations.map((station) => {
			const label = Array.from(container.querySelectorAll("text")).find(
				(node) =>
					node.textContent === `${shortStationName(station.name)}· PK ${Math.round(station.km)}`
			)
			expect(label?.querySelector("tspan")?.textContent).toBe(`· PK ${Math.round(station.km)}`)
			return label
		})

		const endpointLabels = labels.slice(0, 4)
		// Neighbouring labels that would collide are pushed to different lanes.
		expect(
			new Set(endpointLabels.map((label) => label?.getAttribute("y"))).size
		).toBeGreaterThanOrEqual(2)
		expect(endpointLabels[0]?.getAttribute("text-anchor")).toBe("start")
	})
})

describe("FlowDiagram on phones", () => {
	it("keeps the pipe SVG at least as wide as its viewBox so 11px text is never scaled down", () => {
		const { container } = render(<FlowDiagram world={seedWorld} />)
		const svg = container.querySelector("svg[viewBox]")!
		const viewBoxWidth = Number(svg.getAttribute("viewBox")!.split(" ")[2])
		expect((svg as SVGSVGElement).style.getPropertyValue("--svg-min-w")).toBe(`${viewBoxWidth}px`)
	})
})
