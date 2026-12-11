// @vitest-environment jsdom
/**
 * CrudeMovementHero tests — the switch between the two drawings of the line.
 */

import { render, screen, fireEvent, cleanup } from "@testing-library/react"
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { useSimulationStore } from "@/ops/store/simulationStore"
import { useSelectionStore } from "@/ops/store/selectionStore"
import { INITIAL_CAPTURE_SLICE, useCaptureStore } from "@/ops/store/captureStore"
import { CrudeMovementHero } from "./CrudeMovementHero"

afterEach(cleanup)

const seedWorld = seedData as unknown as PipelineWorld

const ISOMETRIC_REGION = "Diagrama de movimiento de crudo"
const TECHNICAL_REGION = "Diagrama técnico de movimiento de crudo"

beforeEach(() => {
	useCaptureStore.setState(INITIAL_CAPTURE_SLICE)
	useSimulationStore.getState().init(seedWorld)
	useSelectionStore.getState().clearSelection()
})

describe("view switch", () => {
	it("shows the isometric view first, with the switch marking it", () => {
		render(<CrudeMovementHero world={seedWorld} />)
		expect(screen.getByRole("region", { name: ISOMETRIC_REGION })).toBeTruthy()
		expect(screen.queryByRole("region", { name: TECHNICAL_REGION })).toBeNull()
		expect(screen.getByRole("button", { name: "Isométrico" }).getAttribute("aria-pressed")).toBe(
			"true"
		)
		expect(screen.getByRole("button", { name: "Técnico" }).getAttribute("aria-pressed")).toBe(
			"false"
		)
	})

	it("switches to the technical view and back", () => {
		render(<CrudeMovementHero world={seedWorld} />)
		fireEvent.click(screen.getByRole("button", { name: "Técnico" }))
		expect(screen.getByRole("region", { name: TECHNICAL_REGION })).toBeTruthy()
		expect(screen.queryByRole("region", { name: ISOMETRIC_REGION })).toBeNull()
		expect(screen.getByRole("button", { name: "Técnico" }).getAttribute("aria-pressed")).toBe(
			"true"
		)

		fireEvent.click(screen.getByRole("button", { name: "Isométrico" }))
		expect(screen.getByRole("region", { name: ISOMETRIC_REGION })).toBeTruthy()
		expect(screen.queryByRole("region", { name: TECHNICAL_REGION })).toBeNull()
	})

	it("keeps the selection when the view changes", () => {
		render(<CrudeMovementHero world={seedWorld} />)
		fireEvent.click(screen.getByRole("button", { name: "Técnico" }))
		fireEvent.click(screen.getByRole("button", { name: /Tanque TK-E201/ }))
		const tankId = seedWorld.tanks.find((t) => t.tag === "TK-E201")!.id
		expect(useSelectionStore.getState().selectedEntityId).toBe(tankId)

		fireEvent.click(screen.getByRole("button", { name: "Isométrico" }))
		expect(useSelectionStore.getState().selectedEntityId).toBe(tankId)
	})
})
