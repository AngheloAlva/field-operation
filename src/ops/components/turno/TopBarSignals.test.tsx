// @vitest-environment jsdom
/**
 * Component tests for TopBarSignals (mejoras-ux.md, Prioridad 4): local time,
 * shift in course with its crew, and a save status that changes when a
 * record is saved.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { render, screen, cleanup, act } from "@testing-library/react"
import { TopBarSignals } from "./TopBarSignals"
import { HOUR_18, resetDemoStores } from "./turnoTestKit"
import { INITIAL_CAPTURE_SLICE, SAVE_FEEDBACK_MS, useCaptureStore } from "@/ops/store/captureStore"

afterEach(() => {
	cleanup()
	vi.useRealTimers()
})

describe("TopBarSignals", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		resetDemoStores()
	})

	it("shows the local time in 24 h, never as UTC", () => {
		render(<TopBarSignals />)
		expect(screen.getByText("18:00", { selector: "time" })).toBeTruthy()
		expect(document.body.textContent).not.toMatch(/UTC/)
	})

	it("shows the shift in course and the size of its crew, with the names on hover", () => {
		render(<TopBarSignals />)
		const shift = screen.getByText(/4 operadores/).closest("p")
		expect(shift?.textContent).toBe("Turno 15:00 a 23:00 · 4 operadores")
		expect(shift?.title).toBe("María Soto, Juan Pérez, Carla Muñoz, Diego Herrera")
	})

	it("says so when the shift has no crew declared", () => {
		useCaptureStore.setState(INITIAL_CAPTURE_SLICE)
		render(<TopBarSignals />)
		expect(screen.getByText(/sin dotación declarada/)).toBeTruthy()
	})

	it("goes from nothing to save, to Guardando…, to Guardado with the time, when a record is saved", () => {
		render(<TopBarSignals />)
		const status = screen.getByRole("status")
		expect(status.textContent).toBe("Sin cambios por guardar")

		act(() => {
			useCaptureStore.getState().commitHourlyControl({
				hourIso: HOUR_18,
				originM3: 521,
				destinationM3: 524,
				tankId: "TNK-0068",
				levelMm: 6050,
				temperatureF: 60.2,
				apiGravity: 34,
			})
		})
		expect(status.textContent).toBe("Guardando…")

		act(() => {
			vi.advanceTimersByTime(SAVE_FEEDBACK_MS)
		})
		expect(status.textContent).toBe("Guardado 18:00")
	})
})
