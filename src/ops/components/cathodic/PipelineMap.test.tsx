// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import seedData from "@/ops/lib/data/seed.json"
import { EquipmentType, type PipelineWorld } from "@/ops/lib/domain"
import { groupReadingsByKm } from "@/ops/lib/integrity/selectors"
import { useSelectionStore } from "@/ops/store/selectionStore"
import { shortStationName } from "@/ops/components/shared/stationName"
import { PipelineMap } from "./PipelineMap"

const seedWorld = seedData as unknown as PipelineWorld

afterEach(() => {
	cleanup()
	useSelectionStore.getState().clearSelection()
})

describe("PipelineMap", () => {
	it("draws every top-level station label once, every rectifier marker, and one marker per point", () => {
		const { container } = render(<PipelineMap world={seedWorld} selectedPointKey={null} />)

		const labels = Array.from(container.querySelectorAll("svg text")).map((n) => n.textContent)
		const topLevel = seedWorld.stations.filter((s) => !s.parentId)
		for (const station of topLevel) {
			const text = `${shortStationName(station.name)}· PK ${Math.round(station.km)}`
			expect(
				labels.filter((l) => l === text),
				text
			).toHaveLength(1)
		}

		const rectifiers = seedWorld.equipment.filter((e) => e.type === EquipmentType.RECTIFIER)
		expect(container.querySelectorAll("rect[transform^='rotate']")).toHaveLength(rectifiers.length)

		const pointCount = groupReadingsByKm(seedWorld.cathodicReadings).size
		expect(screen.getAllByRole("button", { name: /^Punto PK / })).toHaveLength(pointCount)
	})

	it("never overlaps two labels placed on the same row", () => {
		const { container } = render(<PipelineMap world={seedWorld} selectedPointKey={null} />)
		const rows = new Map<string, Array<{ x: number; anchor: string; chars: number }>>()
		for (const node of Array.from(container.querySelectorAll("svg text"))) {
			const y = node.getAttribute("y")
			const x = Number(node.getAttribute("x"))
			if (!y || Number.isNaN(x) || !node.getAttribute("text-anchor")) continue
			const label = node.textContent ?? ""
			// Axis numbers, band names and the PK caption live in their own rows or gutter.
			if (x < 124) continue
			rows.set(y, [
				...(rows.get(y) ?? []),
				{ x, anchor: node.getAttribute("text-anchor") as string, chars: label.length },
			])
		}
		for (const [, items] of rows) {
			const spans = items
				.map(({ x, anchor, chars }) => {
					const width = chars * 6.6
					const left = anchor === "middle" ? x - width / 2 : anchor === "end" ? x - width : x
					return [left, left + width] as const
				})
				.sort((a, b) => a[0] - b[0])
			for (let i = 1; i < spans.length; i++) {
				expect(spans[i][0], "labels overlap").toBeGreaterThanOrEqual(spans[i - 1][1])
			}
		}
	})

	it("draws 1:1: viewBox width equals the rendered width and no text is above 13 px or below 11 px", () => {
		const { container } = render(<PipelineMap world={seedWorld} selectedPointKey={null} />)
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

	it("describes points in Spanish and selects one on click and on Enter", () => {
		render(<PipelineMap world={seedWorld} selectedPointKey={null} />)
		const critical = screen.getByRole("button", { name: /Sin protección/ })
		expect(critical.getAttribute("aria-label")).toMatch(
			/^Punto PK \d+,\d · -\d,\d{3} V · Sin protección$/
		)
		expect(critical.getAttribute("tabindex")).toBe("0")

		fireEvent.click(critical)
		expect(useSelectionStore.getState().selectedEntityType).toBe("cathodic_point")
		const firstKey = useSelectionStore.getState().selectedEntityId

		useSelectionStore.getState().clearSelection()
		fireEvent.keyDown(critical, { key: "Enter" })
		expect(useSelectionStore.getState().selectedEntityId).toBe(firstKey)
	})

	it("marks the selected point as pressed", () => {
		const key = Array.from(groupReadingsByKm(seedWorld.cathodicReadings).keys())[0]
		render(<PipelineMap world={seedWorld} selectedPointKey={key} />)
		expect(screen.getAllByRole("button", { pressed: true })).toHaveLength(1)
	})
})
