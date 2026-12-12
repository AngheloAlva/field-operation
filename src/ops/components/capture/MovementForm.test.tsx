// @vitest-environment jsdom
/**
 * MovementForm tests (MV-11) — movement capture with validation at entry.
 */

import { render, screen, fireEvent, cleanup, within } from "@testing-library/react"
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { MovementForm } from "./MovementForm"
import {
	resetCaptureStores,
	declareStandardRoster,
	chooseOption,
	STANDARD_ROSTER_ID,
} from "./captureTestFixtures"
import { useOpsStore } from "@/ops/store/worldStore"

afterEach(cleanup)

function volumeInput(): HTMLInputElement {
	return screen.getByLabelText(/volumen/i) as HTMLInputElement
}

function confirmButton(): HTMLButtonElement {
	return screen.getByRole("button", { name: /^guardar$/i }) as HTMLButtonElement
}

describe("MovementForm", () => {
	beforeEach(() => {
		resetCaptureStores()
		declareStandardRoster()
	})

	it("defaults origin and destination to the first two tanks", () => {
		render(<MovementForm />)
		expect(screen.getByLabelText("Origen").textContent).toMatch(/TK-R101/)
		expect(screen.getByLabelText("Destino").textContent).toMatch(/TK-E201/)
	})

	it("shows the stocks after the movement and keeps the conversions behind «Ver cálculo»", () => {
		render(<MovementForm />)
		const preview = within(screen.getByRole("region", { name: "Resultado" }))
		// Reserved from the start: the rows are there before anything is typed
		expect(preview.getByText("Stock de origen después").nextElementSibling?.textContent).toBe("—")

		fireEvent.change(volumeInput(), { target: { value: "1.000" } })
		fireEvent.change(screen.getByLabelText(/temperatura observada/i), { target: { value: "70" } })
		expect(preview.getByText("Stock de origen después").nextElementSibling?.textContent).toBe(
			"17.000 m³"
		)
		expect(preview.getByText("Stock de destino después").nextElementSibling?.textContent).toBe(
			"28.500 m³"
		)
		const details = screen.getByText("Ver cálculo").closest("details")!
		expect(details.open).toBe(false)
		expect(within(details).getByText("Volumen a 15 °C")).toBeTruthy()
		expect(within(details).getByText("Descuadre estimado")).toBeTruthy()
	})

	it("hard-blocks a movement that would overfill the destination tank", () => {
		render(<MovementForm />)
		// TK-E201 holds 27 500 of 50 000 m³ — 30 000 more would overfill it
		// (and TK-R101 only holds 18 000, so origin stock also blocks).
		fireEvent.change(volumeInput(), { target: { value: "30000" } })

		expect(screen.getByText(/sobrellenaría el estanque/i)).toBeTruthy()
		expect(screen.getByText(/no puede despachar/i)).toBeTruthy()
		expect(confirmButton().disabled).toBe(true)
	})

	it("hard-blocks origin equal to destination", async () => {
		render(<MovementForm />)
		await chooseOption("Destino", /TK-R101/)
		fireEvent.change(volumeInput(), { target: { value: "1000" } })

		expect(screen.getByText(/no pueden ser el mismo nodo/i)).toBeTruthy()
		expect(confirmButton().disabled).toBe(true)
	})

	it("saves a valid movement without any prompt and moves both tank levels live", () => {
		render(<MovementForm />)
		fireEvent.change(volumeInput(), { target: { value: "5000" } })
		expect(confirmButton().disabled).toBe(false)
		fireEvent.click(confirmButton())

		expect(screen.getByText(/CAP-0001 guardado/)).toBeTruthy()

		const world = useOpsStore.getState().world
		expect(world?.movements.length).toBe(1)
		expect(world?.movements[0].captureMeta?.rosterId).toBe(STANDARD_ROSTER_ID)
		expect(world?.tanks.find((t) => t.id === "TNK-1")?.currentLevelM3).toBe(13_000)
		expect(world?.tanks.find((t) => t.id === "TNK-2")?.currentLevelM3).toBe(32_500)
	})
})
