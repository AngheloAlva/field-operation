// @vitest-environment jsdom
/**
 * AmendmentTrail tests (MV-11) — visible amendment chain + UI amend flow.
 * Acceptance (§6.4): a correction creates a NEW record referencing the old
 * one (never overwrites) and the trace is visible.
 */

import { render, screen, fireEvent, cleanup } from "@testing-library/react"
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { AmendmentTrail } from "./AmendmentTrail"
import {
	resetCaptureStores,
	declareStandardRoster,
	STANDARD_SHIFT_LABEL,
} from "./captureTestFixtures"
import { useCaptureStore, CommitStatus } from "@/ops/store/captureStore"
import { useOpsStore } from "@/ops/store/worldStore"

afterEach(cleanup)

/** Commit a baseline tank reading (CAP-0001, level 20 000). */
function commitBaselineReading() {
	const result = useCaptureStore
		.getState()
		.commitTankReading(
			{ tankId: "TNK-1", levelM3: 20_000 },
			{ enteredAt: "2026-06-12T20:30:00.000Z" }
		)
	if (result.status !== CommitStatus.COMMITTED) throw new Error("fixture commit failed")
	return result.record
}

describe("AmendmentTrail", () => {
	beforeEach(() => {
		resetCaptureStores()
		declareStandardRoster()
	})

	it("shows a single-record chain as the record in force", () => {
		commitBaselineReading()
		render(<AmendmentTrail recordId="CAP-0001" />)

		expect(screen.getByText("CAP-0001")).toBeTruthy()
		expect(screen.getByText("VIGENTE")).toBeTruthy()
		// The record belongs to the shift; the crew is written out in the detail
		expect(screen.getByText(STANDARD_SHIFT_LABEL)).toBeTruthy()
		expect(screen.getByText("María Soto, Juan Pérez")).toBeTruthy()
	})

	it("renders the full chain with the superseded record and its previous value", () => {
		commitBaselineReading()
		const amend = useCaptureStore
			.getState()
			.amendRecord("CAP-0001", { levelM3: 21_000 }, "Lectura mal digitada", {
				enteredAt: "2026-06-12T21:00:00.000Z",
			})
		expect(amend.status).toBe(CommitStatus.COMMITTED)

		// Queried by ANY member of the chain — here the original.
		render(<AmendmentTrail recordId="CAP-0001" />)

		expect(screen.getByText("REEMPLAZADO")).toBeTruthy()
		expect(screen.getByText("VIGENTE")).toBeTruthy()
		expect(screen.getByText(/Corrige a CAP-0001/)).toBeTruthy()
		// The audit trail keeps the previous value visible
		expect(screen.getByText(/antes: TK-R101: nivel 20.000 m³/)).toBeTruthy()
		// …and the reason given for the correction
		expect(screen.getByText(/motivo: Lectura mal digitada/)).toBeTruthy()
	})

	it("amends from the UI: the correction creates a new record referencing the old one", () => {
		commitBaselineReading()
		render(<AmendmentTrail recordId="CAP-0001" />)

		fireEvent.click(screen.getByRole("button", { name: /corregir registro vigente/i }))

		// The tank reading form opens prefilled with the effective values
		// 20 000 m³ on TK-R101 is 6 000 mm; 6 300 mm corrects it to 21 000 m³
		const level = screen.getByLabelText("Nivel (mm)") as HTMLInputElement
		expect(level.value).toBe("6.000")

		fireEvent.change(level, { target: { value: "6300" } })
		// A correction cannot be saved without a reason
		const saveButton = screen.getByRole("button", { name: /guardar corrección/i })
		expect((saveButton as HTMLButtonElement).disabled).toBe(true)
		fireEvent.change(screen.getByLabelText(/motivo de la corrección/i), {
			target: { value: "Error de digitación" },
		})
		fireEvent.click(screen.getByRole("button", { name: /guardar corrección/i }))

		// Ledger semantics: TWO records — the original untouched + the amendment
		const records = useCaptureStore.getState().records
		expect(records.length).toBe(2)
		expect(records[0].id).toBe("CAP-0001")
		expect(records[0].kind === "TANK_READING" && records[0].values.levelM3).toBe(20_000)
		expect(records[1].id).toBe("CAP-0002")
		expect(records[1].captureMeta.supersedesId).toBe("CAP-0001")
		expect(records[1].captureMeta.reason).toBe("Error de digitación")

		// The trail now shows the chain with the new record in force
		expect(screen.getByText("CAP-0002")).toBeTruthy()
		expect(screen.getByText("REEMPLAZADO")).toBeTruthy()

		// And the world reflects the corrected level live
		const tank = useOpsStore.getState().world?.tanks.find((t) => t.id === "TNK-1")
		expect(tank?.currentLevelM3).toBeCloseTo(21_000, 6)
	})
})
