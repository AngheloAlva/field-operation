// @vitest-environment jsdom
/**
 * TankReadingForm tests (MV-11) — flagship capture flow.
 * Acceptance (§6.4): validation AT ENTRY (block vs warn with a clear WHY),
 * saved without a prompt, live propagation to the world.
 */

import { render, screen, fireEvent, cleanup } from "@testing-library/react"
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { TankReadingForm } from "./TankReadingForm"
import {
	resetCaptureStores,
	declareStandardRoster,
	STANDARD_ROSTER_ID,
} from "./captureTestFixtures"
import { useOpsStore } from "@/ops/store/worldStore"
import { useCaptureStore } from "@/ops/store/captureStore"
import { useSimulationStore } from "@/ops/store/simulationStore"

afterEach(cleanup)

function levelInput(): HTMLInputElement {
	return screen.getByLabelText(/nivel medido/i) as HTMLInputElement
}

function confirmButton(): HTMLButtonElement {
	return screen.getByRole("button", { name: /^guardar$/i }) as HTMLButtonElement
}

describe("TankReadingForm", () => {
	beforeEach(() => {
		resetCaptureStores()
		declareStandardRoster()
	})

	it("hard-blocks an impossible level (above capacity) with a clear WHY and disables confirm", () => {
		render(<TankReadingForm />)
		// TK-R101 capacity is 30 000 m³
		fireEvent.change(levelInput(), { target: { value: "40000" } })

		expect(screen.getByText(/supera la capacidad/i)).toBeTruthy()
		expect(screen.getByText(/físicamente imposible/i)).toBeTruthy()
		expect(confirmButton().disabled).toBe(true)
	})

	it("soft-warns an unusual level (beyond tolerance) but keeps confirm enabled", () => {
		render(<TankReadingForm />)
		// Book level is 18 000 m³ — 25 000 differs ~38.9% (warn, not block)
		fireEvent.change(levelInput(), { target: { value: "25000" } })

		expect(screen.getByText(/supera la tolerancia/i)).toBeTruthy()
		expect(confirmButton().disabled).toBe(false)
	})

	it("keeps confirm disabled while no level is typed", () => {
		render(<TankReadingForm />)
		expect(confirmButton().disabled).toBe(true)
	})

	it("accepts 24.421 m³ at 32 °F when it equals the live stock and explains the derived preview", () => {
		useSimulationStore.getState().applyCapturedLevels({ "TNK-1": 24_421 })
		render(<TankReadingForm />)
		fireEvent.change(levelInput(), { target: { value: "24.421" } })
		fireEvent.change(screen.getByLabelText(/temperatura/i), { target: { value: "32" } })

		expect(screen.queryByText(/supera la tolerancia/i)).toBeNull()
		expect(screen.getByText("Vista previa viva")).toBeTruthy()
		expect(screen.getByText(/Volumen a 15 °C/i)).toBeTruthy()
		expect(screen.getByText(/Descuadre estimado/i)).toBeTruthy()
		expect(confirmButton().disabled).toBe(false)
	})

	it("saves a valid reading without any prompt and propagates it to the world live", () => {
		render(<TankReadingForm />)
		fireEvent.change(levelInput(), { target: { value: "18100" } })
		fireEvent.click(confirmButton())

		// Success feedback names the record; nobody is asked to identify
		expect(screen.getByText(/CAP-0001 guardado/)).toBeTruthy()

		expect(screen.queryByRole("dialog")).toBeNull()

		// Live propagation: the in-memory world already carries the new level
		const tank = useOpsStore.getState().world?.tanks.find((t) => t.id === "TNK-1")
		expect(tank?.currentLevelM3).toBe(18_100)

		// Ledger: the record is stamped with shift roster + workstation + timestamp
		const record = useCaptureStore.getState().records[0]
		expect(record.captureMeta.rosterId).toBe(STANDARD_ROSTER_ID)
		expect(record.captureMeta.workstationId).toBe("WST-0585")
		expect(record.captureMeta.enteredAt).toBeTruthy()
	})

	it("rejects the commit attempt when no roster session exists", () => {
		useCaptureStore.setState({ workstationId: null, activeRoster: null })
		render(<TankReadingForm />)
		fireEvent.change(levelInput(), { target: { value: "18100" } })
		fireEvent.click(confirmButton())
		expect(screen.getByText(/declare la dotación del turno/i)).toBeTruthy()
	})
})
