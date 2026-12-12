// @vitest-environment jsdom
/**
 * TankReadingForm tests (MV-11) — flagship capture flow.
 * Acceptance (§6.4): validation AT ENTRY (block vs warn with a clear WHY),
 * saved without a prompt, live propagation to the world.
 */

import { render, screen, fireEvent, cleanup, within } from "@testing-library/react"
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { TankReadingForm } from "./TankReadingForm"
import {
	resetCaptureStores,
	declareStandardRoster,
	STANDARD_ROSTER_ID,
} from "./captureTestFixtures"
import { useOpsStore } from "@/ops/store/worldStore"
import { resetDemoClock } from "@/ops/lib/clock"
import { useCaptureStore } from "@/ops/store/captureStore"
import { useSimulationStore } from "@/ops/store/simulationStore"

afterEach(cleanup)

function levelInput(): HTMLInputElement {
	return screen.getByLabelText("Nivel (mm)") as HTMLInputElement
}

function confirmButton(): HTMLButtonElement {
	return screen.getByRole("button", { name: /^guardar$/i }) as HTMLButtonElement
}

describe("TankReadingForm", () => {
	beforeEach(() => {
		resetDemoClock()
		resetCaptureStores()
		declareStandardRoster()
	})

	it("hard-blocks an impossible level (above capacity) with a clear WHY and disables confirm", () => {
		render(<TankReadingForm />)
		// TK-R101 is 9 000 mm tall and holds 30 000 m³: 12 000 mm would be 40 000 m³
		fireEvent.change(levelInput(), { target: { value: "12000" } })

		expect(screen.getByText(/supera la capacidad/i)).toBeTruthy()
		expect(screen.getByText(/físicamente imposible/i)).toBeTruthy()
		expect(confirmButton().disabled).toBe(true)
	})

	it("soft-warns an unusual level (beyond tolerance) but keeps confirm enabled", () => {
		render(<TankReadingForm />)
		// Book level is 18 000 m³ — 7 500 mm is 25 000 m³, ~38.9% away (warn, not block)
		fireEvent.change(levelInput(), { target: { value: "7500" } })

		expect(screen.getByText(/supera la tolerancia/i)).toBeTruthy()
		expect(confirmButton().disabled).toBe(false)
	})

	it("keeps confirm disabled while no level is typed", () => {
		render(<TankReadingForm />)
		expect(confirmButton().disabled).toBe(true)
	})

	it("takes the level in mm and shows the calculated volume and the change from the last reading", () => {
		useSimulationStore.getState().applyCapturedLevels({ "TNK-1": 24_420 })
		render(<TankReadingForm />)
		// 7 326 mm of 9 000 mm on a 30 000 m³ tank is 24 420 m³: the live stock
		fireEvent.change(levelInput(), { target: { value: "7.326" } })
		fireEvent.change(screen.getByLabelText(/temperatura/i), { target: { value: "32" } })

		expect(screen.queryByText(/supera la tolerancia/i)).toBeNull()
		const preview = within(screen.getByRole("region", { name: "Resultado" }))
		expect(preview.getByText("Volumen calculado").nextElementSibling?.textContent).toBe("24.420 m³")
		expect(
			preview.getByText("Variación respecto de la lectura anterior").nextElementSibling?.textContent
		).toBe("+0 m³")
		expect(confirmButton().disabled).toBe(false)
	})

	it("keeps the conversions and the mismatch behind «Ver cálculo», not in the main preview", () => {
		render(<TankReadingForm />)
		const details = screen.getByText("Ver cálculo").closest("details")!
		expect(details.open).toBe(false)
		for (const label of [
			"Volumen a 15 °C",
			"Volumen a 60 °F",
			"Descuadre estimado",
			"Base térmica",
		]) {
			expect(within(details).getByText(label)).toBeTruthy()
		}
	})

	it("reserves the preview from the start, so typing adds no block above the save button", () => {
		render(<TankReadingForm />)
		const form = screen.getByRole("form", { name: "Lectura de estanque" })
		const before = Array.from(form.children).map((child) => child.tagName)
		expect(
			within(screen.getByRole("region", { name: "Resultado" })).getByText("Volumen calculado")
				.nextElementSibling?.textContent
		).toBe("—")

		fireEvent.change(levelInput(), { target: { value: "5430" } })
		expect(Array.from(form.children).map((child) => child.tagName)).toEqual(before)
	})

	it("carries no «ingresado» or «calculado» tags on its fields", () => {
		render(<TankReadingForm />)
		fireEvent.change(levelInput(), { target: { value: "5430" } })
		expect(document.body.textContent).not.toMatch(/ingresado|ƒ calc/i)
	})

	it("stamps the record with the time of the reading: now by default, editable for a late entry", () => {
		render(<TankReadingForm />)
		const time = screen.getByLabelText("Hora del registro") as HTMLInputElement
		expect(time.value).toBe("18:00")
		fireEvent.change(time, { target: { value: "17:10" } })
		fireEvent.change(levelInput(), { target: { value: "5430" } })
		fireEvent.click(confirmButton())
		const record = useCaptureStore.getState().records[0]
		expect(record.kind === "TANK_READING" && record.values.at).toBe("2026-07-31T17:10:00.000Z")
	})

	it("saves a valid reading without any prompt and propagates it to the world live", () => {
		render(<TankReadingForm />)
		// 5 430 mm on TK-R101 is 18 100 m³
		fireEvent.change(levelInput(), { target: { value: "5430" } })
		fireEvent.click(confirmButton())

		// Success feedback names the record; nobody is asked to identify
		expect(screen.getByText(/CAP-0001 guardado/)).toBeTruthy()

		expect(screen.queryByRole("dialog")).toBeNull()

		// Live propagation: the in-memory world already carries the new level
		const tank = useOpsStore.getState().world?.tanks.find((t) => t.id === "TNK-1")
		expect(tank?.currentLevelM3).toBeCloseTo(18_100, 6)

		// Ledger: the record is stamped with shift roster + workstation + timestamp
		const record = useCaptureStore.getState().records[0]
		expect(record.captureMeta.rosterId).toBe(STANDARD_ROSTER_ID)
		expect(record.captureMeta.workstationId).toBe("WST-0585")
		expect(record.captureMeta.enteredAt).toBeTruthy()
	})

	it("rejects the commit attempt when no roster session exists", () => {
		useCaptureStore.setState({ workstationId: null, activeRoster: null })
		render(<TankReadingForm />)
		fireEvent.change(levelInput(), { target: { value: "5430" } })
		fireEvent.click(confirmButton())
		expect(screen.getByText(/declare la dotación del turno/i)).toBeTruthy()
	})
})
