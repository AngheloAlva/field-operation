// @vitest-environment jsdom
/**
 * Checkpoint → equipment direction of the shared places: a checkpoint at a
 * station links to that station's equipment in Mantenimiento.
 */

import { describe, it, expect, afterEach } from "vitest"
import { render, screen, cleanup } from "@testing-library/react"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { generateSeed } from "@/lib/seed/generate"
import { StationEquipmentLink } from "./StationEquipmentLink"

afterEach(cleanup)

const world = seedData as unknown as PipelineWorld
const patrol = generateSeed()
const byCode = (code: string) => patrol.checkpoints.find((cp) => cp.code === code)!

describe("StationEquipmentLink", () => {
	it("links a station checkpoint to the station's equipment in Mantenimiento", () => {
		const station = world.stations.find((s) => s.name.endsWith("Río Claro"))!
		render(<StationEquipmentLink checkpoint={byCode("CP-131")} />)
		const link = screen.getByRole("link", { name: "Equipos de Río Claro" })
		expect(link.getAttribute("href")).toBe(`/mantenimiento?focus=${station.id}`)
	})

	it("renders nothing for a checkpoint between stations", () => {
		const { container } = render(<StationEquipmentLink checkpoint={byCode("CP-100")} />)
		expect(container.textContent).toBe("")
	})

	it("links the asset checkpoints of Terminal Costa to that station", () => {
		const asset = patrol.checkpoints.find(
			(cp) => cp.code.startsWith("CP-EQ") && cp.siteId === "site-terminal-costa"
		)
		if (!asset) return
		render(<StationEquipmentLink checkpoint={asset} />)
		expect(screen.getByRole("link", { name: "Equipos de Terminal Costa" })).toBeTruthy()
	})
})
