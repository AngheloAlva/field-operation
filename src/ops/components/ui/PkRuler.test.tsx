// @vitest-environment jsdom
import { render, screen, cleanup } from "@testing-library/react"
import { describe, expect, it, afterEach } from "vitest"
import seedData from "@/ops/lib/data/seed.json"
import type { Pipeline, PipelineWorld, Station } from "@/ops/lib/domain"
import { buildCollisionFreeStationLabels } from "@/ops/lib/diagrams/stationLabels"
import { PkRuler } from "./PkRuler"

afterEach(cleanup)

const seedWorld = seedData as unknown as PipelineWorld

const pipeline: Pipeline = {
	id: "PL-1",
	name: "Oleoducto de prueba",
	diameterInches: 16,
	totalLengthKm: 270,
	segments: [],
}

function station(id: string, name: string, km: number): Station {
	return {
		id,
		name,
		km,
		kind: "SOURCE",
		pipelineId: pipeline.id,
	}
}

describe("buildCollisionFreeStationLabels", () => {
	it("places each label at the x its caller gives the station (not only km-linear layouts)", () => {
		const xById: Record<string, number> = { a: 100, b: 400 }
		const placements = buildCollisionFreeStationLabels(
			[station("a", "Estación A", 0), station("b", "Estación B", 200)],
			(s) => xById[s.id]
		)
		expect(placements.map((p) => [p.stationId, p.x])).toEqual([
			["a", 100],
			["b", 400],
		])
	})

	it("assigns overlapping endpoint labels to separate lanes without hiding any station", () => {
		const stations = [
			station("alfa", "Estación Alfa", 0.3),
			station("beta", "Estación Beta", 0.7),
			station("gamma", "Estación Gamma", 1.1),
			station("puerto", "Estación Beta", 2),
		]

		const placements = buildCollisionFreeStationLabels(stations, (s) => s.km * 4)

		expect(placements.map((placement) => placement.stationId)).toEqual([
			"alfa",
			"beta",
			"gamma",
			"puerto",
		])
		expect(new Set(placements.map((placement) => placement.lane)).size).toBe(stations.length)
	})

	it("keeps label intervals disjoint within each lane", () => {
		const placements = buildCollisionFreeStationLabels(
			[
				station("a", "Estación A", 0),
				station("b", "Estación B", 3),
				station("c", "Estación C", 30),
			],
			(s) => s.km * 4
		)

		for (const lane of new Set(placements.map((placement) => placement.lane))) {
			const inLane = placements.filter((placement) => placement.lane === lane)
			for (let index = 1; index < inLane.length; index += 1) {
				expect(inLane[index - 1].right).toBeLessThanOrEqual(inLane[index].left)
			}
		}
	})

	it("grows endpoint labels inward while retaining centered intervals for central labels", () => {
		const [left, center, right] = buildCollisionFreeStationLabels(
			[
				station("left", "Terminal occidental de transferencia", 0),
				station("center", "Estación central", 50),
				station("right", "Terminal oriental de transferencia", 100),
			],
			(s) => s.km * 10,
			{ left: 0, right: 1000 }
		)

		expect(left).toMatchObject({ x: 0, textAnchor: "start" })
		expect(left.x - left.left).toBe(4)
		expect(center).toMatchObject({ x: 500, textAnchor: "middle" })
		expect(center.left + center.right).toBe(center.x * 2)
		expect(right).toMatchObject({ x: 1000, textAnchor: "end" })
		expect(right.right - right.x).toBe(4)
	})
})

describe("PkRuler collision-free station labels", () => {
	it("preserves the compact two-line label and original ruler height by default", () => {
		const { container } = render(
			<PkRuler pipeline={pipeline} stations={[station("source", "Fuente", 0)]} />
		)

		expect(container.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 760 68")
		expect(container.querySelector("svg g text")?.querySelector("tspan")).toBeNull()
		expect(screen.getByText("pk0")).not.toBeNull()
	})

	it("anchors long endpoint labels inward while leaving central labels centered", () => {
		const stations = [
			station("left", "Terminal occidental de transferencia", 0),
			station("center", "Estación central", 135),
			station("right", "Terminal oriental de transferencia", 270),
		]

		render(<PkRuler pipeline={pipeline} stations={stations} stationLabelLayout="collision-free" />)

		expect(
			screen
				.getByRole("group", { name: "Terminal occidental de transferencia · pk 0" })
				.querySelector("text")
				?.getAttribute("text-anchor")
		).toBe("start")
		expect(
			screen
				.getByRole("group", { name: "Estación central · pk 135" })
				.querySelector("text")
				?.getAttribute("text-anchor")
		).toBe("middle")
		expect(
			screen
				.getByRole("group", { name: "Terminal oriental de transferencia · pk 270" })
				.querySelector("text")
				?.getAttribute("text-anchor")
		).toBe("end")
	})

	it("keeps each marker focusable with its full station detail available by title", () => {
		const stations = [station("alfa", "Estación Alfa", 0.3), station("beta", "Estación Beta", 0.7)]

		render(<PkRuler pipeline={pipeline} stations={stations} stationLabelLayout="collision-free" />)

		const marker = screen.getByRole("group", { name: "Estación Alfa · pk 0" })
		expect(marker.getAttribute("tabindex")).toBe("0")
		expect(marker.querySelector("title")?.textContent).toBe("Estación Alfa · pk 0")

		const label = marker.querySelector("text")
		expect(label?.textContent).toBe("Alfa· PK 0")
		expect(label?.querySelector("tspan")?.textContent).toBe("· PK 0")
		expect(marker.closest("svg")?.getAttribute("viewBox")).toBe("0 0 760 82")
	})

	it("keeps every seeded station discoverable when the endpoint cluster needs multiple lanes", () => {
		render(
			<PkRuler
				pipeline={seedWorld.pipeline}
				stations={seedWorld.stations.filter((s) => !s.parentId)}
				stationLabelLayout="collision-free"
			/>
		)

		for (const station of seedWorld.stations.filter((s) => !s.parentId)) {
			const marker = screen.getByRole("group", {
				name: `${station.name} · pk ${Math.round(station.km)}`,
			})
			expect(marker.getAttribute("tabindex")).toBe("0")
		}
	})
})

describe("PkRuler on phones", () => {
	it("never draws the SVG narrower than its viewBox, so text is never scaled down", () => {
		const { container } = render(
			<PkRuler pipeline={pipeline} stations={[station("a", "Estación A", 0)]} />
		)
		const svg = container.querySelector("svg")!
		const viewBoxWidth = Number(svg.getAttribute("viewBox")!.split(" ")[2])
		expect(viewBoxWidth).toBeGreaterThanOrEqual(700)
		expect(svg.getAttribute("width")).toBe(String(viewBoxWidth))
	})
	it("draws 1:1: viewBox width equals the rendered width and no text is above 13 px or below 11 px", () => {
		const { container } = render(
			<PkRuler
				pipeline={seedWorld.pipeline}
				stations={seedWorld.stations.filter((s) => !s.parentId)}
				stationLabelLayout="collision-free"
			/>
		)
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
