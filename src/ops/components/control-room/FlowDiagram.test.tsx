// @vitest-environment jsdom
import { render, screen, cleanup } from "@testing-library/react"
import { describe, expect, it, vi, afterEach } from "vitest"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"

vi.mock("@/ops/store/simulationStore", () => ({
	selectTankLevel: () => () => 0,
	useActiveFlows: () => [],
	useSimulationStore: (selector: (state: Record<string, never>) => unknown) => selector({}),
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
	it("never draws the pipe SVG narrower than its viewBox, so text is never scaled down", () => {
		const { container } = render(<FlowDiagram world={seedWorld} />)
		const svg = container.querySelector("svg[viewBox]")!
		const viewBoxWidth = Number(svg.getAttribute("viewBox")!.split(" ")[2])
		expect(viewBoxWidth).toBeGreaterThanOrEqual(700)
		expect(svg.getAttribute("width")).toBe(String(viewBoxWidth))
	})
	it("draws 1:1: viewBox width equals the rendered width and no text is above 13 px or below 11 px", () => {
		const { container } = render(<FlowDiagram world={seedWorld} />)
		const svg = container.querySelector("svg[viewBox]")!
		const viewBoxWidth = Number(svg.getAttribute("viewBox")!.split(" ")[2])
		expect(svg.getAttribute("width")).toBe(String(viewBoxWidth))
		expect(svg.getAttribute("preserveAspectRatio")).toBeNull()
		const sizes = Array.from(svg.querySelectorAll("text, tspan"))
			.map((node) => node.getAttribute("font-size"))
			.filter((size): size is string => size !== null)
			.map(Number)
		expect(sizes.length).toBeGreaterThan(0)
		for (const size of sizes) {
			expect(size).toBeGreaterThanOrEqual(11)
			expect(size).toBeLessThanOrEqual(13)
		}
		for (const text of Array.from(svg.querySelectorAll("text"))) {
			expect(text.getAttribute("font-size"), text.textContent ?? "").not.toBeNull()
		}
	})
})
