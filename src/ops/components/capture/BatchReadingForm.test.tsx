// @vitest-environment jsdom
import { fireEvent, render, screen, cleanup } from "@testing-library/react"
import { beforeEach, describe, expect, it, afterEach } from "vitest"
import { useCaptureStore, CaptureRecordKind } from "@/ops/store/captureStore"
import { useOpsStore } from "@/ops/store/worldStore"
import { BatchReadingForm } from "./BatchReadingForm"
import { declareStandardRoster, MARIA, resetCaptureStores } from "./captureTestFixtures"

afterEach(cleanup)

describe("BatchReadingForm", () => {
	beforeEach(() => {
		resetCaptureStores()
		declareStandardRoster()
	})

	it("derives custody volumes, barrels and new stocks before confirmation", () => {
		render(<BatchReadingForm />)
		fireEvent.change(screen.getByLabelText(/flujómetro inicial/i), {
			target: { value: "120.000" },
		})
		fireEvent.change(screen.getByLabelText(/flujómetro final/i), { target: { value: "121.250" } })
		fireEvent.change(screen.getByLabelText(/temperatura \(°F\)/i), { target: { value: "70" } })
		fireEvent.change(screen.getByLabelText(/gravedad api/i), { target: { value: "35" } })

		expect(screen.getByText("Cálculo automático del lote")).toBeTruthy()
		expect(screen.getByText(/GSV a 15 °C/i)).toBeTruthy()
		expect(screen.getByText(/BRLS/i)).toBeTruthy()
		expect(
			screen.getByRole("button", { name: /confirmar lote con pin/i }).hasAttribute("disabled")
		).toBe(false)
	})

	it("commits through the existing movement ledger and updates both stocks", () => {
		render(<BatchReadingForm />)
		fireEvent.change(screen.getByLabelText(/flujómetro inicial/i), { target: { value: "120000" } })
		fireEvent.change(screen.getByLabelText(/flujómetro final/i), { target: { value: "121250" } })
		fireEvent.change(screen.getByLabelText(/temperatura \(°F\)/i), { target: { value: "70" } })
		fireEvent.change(screen.getByLabelText(/gravedad api/i), { target: { value: "35" } })
		fireEvent.click(screen.getByRole("button", { name: /confirmar lote con pin/i }))
		fireEvent.change(screen.getByLabelText("PIN"), { target: { value: MARIA.pin } })
		fireEvent.click(screen.getByRole("button", { name: "Confirmar" }))

		const record = useCaptureStore.getState().records[0]
		expect(record.kind).toBe(CaptureRecordKind.MOVEMENT)
		expect(
			useOpsStore.getState().world?.tanks.find((tank) => tank.id === "TNK-1")?.currentLevelM3
		).toBe(16750)
		expect(
			useOpsStore.getState().world?.tanks.find((tank) => tank.id === "TNK-2")?.currentLevelM3
		).toBe(28750)
	})
})
