// @vitest-environment jsdom
/**
 * Terreno briefing: a stop whose checkpoint is near a low cathodic protection
 * reading shows the attention badge; other stops do not.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, within } from "@testing-library/react"

vi.mock("next/navigation", () => ({
	useSearchParams: vi.fn(() => new URLSearchParams()),
	useRouter: vi.fn(() => ({ replace: vi.fn(), push: vi.fn() })),
	usePathname: vi.fn(() => "/terreno"),
}))

vi.mock("@/components/terrain/sim-map", () => ({ SimMap: () => null }))

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { useOpsStore } from "@/ops/store/worldStore"
import { useSimulationStore } from "@/lib/store/simulation"
import { FieldSimulation } from "./field-simulation"

const seedWorld = seedData as unknown as PipelineWorld

beforeEach(() => {
	vi.stubGlobal("requestAnimationFrame", () => 0)
	vi.stubGlobal("cancelAnimationFrame", () => {})
	useOpsStore.setState({ world: seedWorld, loaded: true })
	useSimulationStore.getState().reset()
})

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

function stopItem(label: string): HTMLElement {
	const item = screen.getByText(label).closest("li")
	if (!item) throw new Error(`No list item for ${label}`)
	return item
}

describe("FieldSimulation attention badge", () => {
	it("flags the stop near a critical reading with the potential and a focus link", () => {
		render(<FieldSimulation />)
		const link = within(stopItem("KP 034 · Portezuelo")).getByRole("link", {
			name: "Protección catódica baja: -0,746 V en PK 34,0",
		})
		expect(link.getAttribute("href")).toBe("/proteccion-catodica?focus=34%3ASEG-0002")
		expect(link.getAttribute("data-level")).toBe("CRITICAL")
	})

	it("flags a stop near a warning reading with the warning tone", () => {
		render(<FieldSimulation />)
		const link = within(stopItem("KP 043 · Faja")).getByRole("link", {
			name: /Protección catódica baja: -0,846 V en PK 45,0/,
		})
		expect(link.getAttribute("data-level")).toBe("WARNING")
	})

	it("does not flag stops away from low readings", () => {
		render(<FieldSimulation />)
		expect(within(stopItem("KP 000 · Paso Alto")).queryByRole("link")).toBeNull()
		expect(within(stopItem("KP 039 · Faja")).queryByRole("link")).toBeNull()
	})
})
