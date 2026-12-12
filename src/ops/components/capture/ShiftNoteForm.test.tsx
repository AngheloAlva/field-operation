// @vitest-environment jsdom
/**
 * ShiftNoteForm tests (MV-11) — structured shift note stamped with
 * actor + workstation + timestamp.
 */

import { render, screen, fireEvent, cleanup } from "@testing-library/react"
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { ShiftNoteForm } from "./ShiftNoteForm"
import {
	resetCaptureStores,
	declareStandardRoster,
	chooseOption,
	STANDARD_ROSTER_ID,
} from "./captureTestFixtures"
import { useOpsStore } from "@/ops/store/worldStore"

afterEach(cleanup)

function descriptionInput(): HTMLTextAreaElement {
	return screen.getByLabelText(/descripción/i) as HTMLTextAreaElement
}

function registerButton(): HTMLButtonElement {
	return screen.getByRole("button", { name: /^guardar$/i }) as HTMLButtonElement
}

describe("ShiftNoteForm", () => {
	beforeEach(() => {
		resetCaptureStores()
		declareStandardRoster()
	})

	it("keeps the register button disabled while the description is empty", () => {
		render(<ShiftNoteForm />)
		expect(registerButton().disabled).toBe(true)
	})

	it("blocks a whitespace-only description with a clear message", () => {
		render(<ShiftNoteForm />)
		fireEvent.change(descriptionInput(), { target: { value: "   " } })
		expect(screen.getByText(/no puede quedar vacía/i)).toBeTruthy()
		expect(registerButton().disabled).toBe(true)
	})

	it("commits a structured note stamped with actor + workstation + timestamp", async () => {
		render(<ShiftNoteForm />)
		await chooseOption(/tipo de novedad/i, "Incidente")
		fireEvent.change(descriptionInput(), {
			target: { value: "Vibración anómala en bomba P-201, se detuvo y avisó a mantención." },
		})
		await chooseOption(/estación asociada/i, "Estación Cabecera Paso Alto")
		fireEvent.click(registerButton())

		// Feedback carries the stamp: actor + workstation
		const status = screen.getByRole("status")
		expect(status.textContent).toMatch(/guardada/)
		expect(status.textContent).toMatch(/SALA-OPS-PC1/)

		// The note reached the in-memory world's shift log, fully stamped
		const entries = useOpsStore.getState().world?.shiftLogEntries ?? []
		expect(entries.length).toBe(1)
		expect(entries[0].type).toBe("INCIDENT")
		expect(entries[0].stationId).toBe("STA-1")
		expect(entries[0].rosterId).toBe(STANDARD_ROSTER_ID)
		expect(entries[0].workstationId).toBe("WST-0585")
		expect(entries[0].timestamp).toBeTruthy()
	})
})
