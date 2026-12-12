// @vitest-environment jsdom
/**
 * Component tests for HourlyGrid: the hourly control as a keyboard-driven
 * sheet. Rules under test (mejoras-ux.md, Prioridad 3): one row per hour of
 * the operational day, the hour in course focused, a whole hour entered with
 * the keyboard alone, calculations without pressing a button, cell-level
 * validation that never moves the layout, and rows that save themselves.
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { render, screen, cleanup, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { HourlyGrid, hourlyCellId } from "./HourlyGrid"
import { HOUR_16, HOUR_17, HOUR_18, resetDemoStores } from "./turnoTestKit"
import { HourlyField, levelMmToM3 } from "@/ops/lib/turno/hourly"
import {
	CaptureRecordKind,
	SaveState,
	effectiveHourlyRows,
	useCaptureStore,
} from "@/ops/store/captureStore"
import { useOpsStore } from "@/ops/store/worldStore"

afterEach(cleanup)

function cell(hourIso: string, field: HourlyField): HTMLInputElement {
	return document.getElementById(hourlyCellId(hourIso, field)) as HTMLInputElement
}

function rowOf(hourIso: string): HTMLElement {
	return document.querySelector(`tr[data-hour="${hourIso}"]`) as HTMLElement
}

function savedRow(hourIso: string) {
	return effectiveHourlyRows(useCaptureStore.getState().records).find(
		(record) => record.values.hourIso === hourIso
	)
}

/** The six values of an hour typed with the keyboard alone, starting from the focused first cell. */
async function typeHour(user: ReturnType<typeof userEvent.setup>) {
	await user.keyboard("521{Tab}524{Tab}{Tab}6.050{Tab}60,2{Tab}34")
}

describe("HourlyGrid", () => {
	beforeEach(() => {
		resetDemoStores()
	})

	it("shows one row per hour of the operational day, 07:00 to 06:00, with the earlier hours filled", () => {
		render(<HourlyGrid />)
		const hours = screen.getAllByRole("rowheader").map((header) => header.textContent)
		expect(hours).toHaveLength(24)
		expect(hours[0]).toBe("07:00")
		expect(hours[23]).toBe("06:00")
		expect(cell("2026-07-31T07:00:00.000Z", HourlyField.DESTINATION).value).toBe("512")
		expect(within(rowOf(HOUR_17)).getByText(/Guardado/)).toBeTruthy()
	})

	it("highlights the hour in course and gives it the focus on open", () => {
		render(<HourlyGrid />)
		expect(rowOf(HOUR_18).getAttribute("aria-current")).toBe("time")
		expect(document.activeElement).toBe(cell(HOUR_18, HourlyField.ORIGIN))
		expect(within(rowOf(HOUR_18)).getByText("Pendiente")).toBeTruthy()
	})

	it("marks an hour that went by without a row as late and keeps future hours closed", () => {
		render(<HourlyGrid />)
		expect(within(rowOf(HOUR_16)).getByText("Atrasado")).toBeTruthy()
		expect(cell("2026-07-31T19:00:00.000Z", HourlyField.ORIGIN)).toBeNull()
	})

	it("registers a whole hour with the keyboard alone: it saves itself and its calculations appear", async () => {
		const user = userEvent.setup()
		render(<HourlyGrid />)

		await typeHour(user)
		// Calculated columns are already there, before anything is saved
		const row = within(rowOf(HOUR_18))
		expect(row.getByText("+3")).toBeTruthy()
		expect(row.getByText("27.500")).toBeTruthy()
		expect(savedRow(HOUR_18)).toBeUndefined()

		// Enter leaves the row: it saves on its own, no button involved
		await user.keyboard("{Enter}")
		const saved = savedRow(HOUR_18)
		expect(saved?.kind).toBe(CaptureRecordKind.HOURLY_CONTROL)
		expect(saved?.values).toMatchObject({
			originM3: 521,
			destinationM3: 524,
			levelMm: 6050,
			temperatureF: 60.2,
			apiGravity: 34,
		})
		expect(saved?.captureMeta.rosterId).toBe("ROS-TURNO-1500")
		expect(row.getByText(/Guardado/)).toBeTruthy()
		expect(screen.queryByRole("button")).toBeNull()
		expect(useCaptureStore.getState().saveState).toBe(SaveState.SAVING)

		// The gauged level is now the stock of the receiving tank
		const tank = useOpsStore.getState().world?.tanks.find((t) => t.tag === "TK-E201")
		expect(tank?.currentLevelM3).toBeCloseTo(levelMmToM3(tank!, 6050), 6)
	})

	it("saves a complete row when Tab leaves it too", async () => {
		const user = userEvent.setup()
		render(<HourlyGrid />)
		await user.click(cell(HOUR_16, HourlyField.ORIGIN))
		await user.keyboard("521{Tab}522{Tab}{Tab}5.822{Tab}60,3{Tab}34{Tab}")
		expect(savedRow(HOUR_16)?.values.levelMm).toBe(5822)
		expect(document.activeElement).toBe(cell(HOUR_17, HourlyField.ORIGIN))
	})

	it("moves between cells with the arrows and down a row with Enter", async () => {
		const user = userEvent.setup()
		render(<HourlyGrid />)
		await user.keyboard("{ArrowUp}")
		expect(document.activeElement).toBe(cell(HOUR_17, HourlyField.ORIGIN))
		await user.keyboard("{ArrowRight}{ArrowRight}")
		expect(document.activeElement).toBe(cell(HOUR_17, HourlyField.DESTINATION))
		await user.keyboard("{ArrowDown}")
		expect(document.activeElement).toBe(cell(HOUR_18, HourlyField.DESTINATION))
		await user.keyboard("{ArrowUp}{Enter}")
		expect(document.activeElement).toBe(cell(HOUR_18, HourlyField.DESTINATION))
	})

	it("picks the receiving tank from a list, without leaving the row or saving it half-filled", async () => {
		const user = userEvent.setup()
		render(<HourlyGrid />)
		const tankCell = cell(HOUR_18, HourlyField.TANK)
		const before = tankCell.textContent

		await user.click(tankCell)
		const options = await screen.findAllByRole("option")
		const other = options.find((option) => option.textContent !== before)!
		const chosen = other.textContent
		await user.click(other)

		expect(tankCell.textContent).toBe(chosen)
		// Focus went to the list and came back: the row was not taken as left
		expect(savedRow(HOUR_18)).toBeUndefined()
		expect(screen.queryByRole("alert")).toBeNull()
	})

	it("does not accept a value in the wrong format and says why, keeping the cell as it was", async () => {
		const user = userEvent.setup()
		render(<HourlyGrid />)
		await user.keyboard("52x{Tab}")
		expect(cell(HOUR_18, HourlyField.ORIGIN).value).toBe("")
		expect(screen.getByRole("alert").textContent).toMatch(/No se aceptó «52x»/)
	})

	it("marks an out-of-range value in its cell, explains it, moves nothing and still saves", async () => {
		const user = userEvent.setup()
		render(<HourlyGrid />)
		const feedback = document.getElementById("hourly-grid-feedback") as HTMLElement
		const feedbackClass = feedback.className
		const rowCount = screen.getAllByRole("row").length

		await user.keyboard("521{Tab}524{Tab}{Tab}11.500")
		const level = cell(HOUR_18, HourlyField.LEVEL)
		expect(level.hasAttribute("data-warning")).toBe(true)
		expect(level.title).toMatch(/Sobre la altura del estanque: 11\.000 mm/)
		expect(feedback.textContent).toMatch(/18:00 · Nivel: Sobre la altura del estanque/)

		// The explanation lives in a line of fixed height: no row or block is added
		expect(feedback.className).toBe(feedbackClass)
		expect(feedback.className).toContain("h-14")
		expect(screen.getAllByRole("row")).toHaveLength(rowCount)

		// A warning does not prevent saving
		await user.keyboard("{Tab}60,2{Tab}34{Enter}")
		expect(savedRow(HOUR_18)?.values.levelMm).toBe(11_500)
		expect(savedRow(HOUR_18)?.warnings).toHaveLength(1)
	})

	it("flags a reading identical to the hour before", async () => {
		const user = userEvent.setup()
		render(<HourlyGrid />)
		const previous = cell(HOUR_17, HourlyField.DESTINATION).value
		await user.keyboard(`521{Tab}${previous}{Tab}`)
		expect(cell(HOUR_18, HourlyField.DESTINATION).title).toMatch(/Igual a la hora anterior/)
	})

	it("asks for a short reason before changing a saved hour, and keeps the previous value", async () => {
		const user = userEvent.setup()
		render(<HourlyGrid />)
		const before = savedRow(HOUR_17)!

		await user.click(cell(HOUR_17, HourlyField.ORIGIN))
		await user.keyboard("530{Enter}")
		// Nothing changed yet: the correction waits for its reason
		expect(savedRow(HOUR_17)?.id).toBe(before.id)
		const reason = screen.getByLabelText(/Motivo de la corrección de las 17:00/)
		expect(document.activeElement).toBe(reason)
		expect(within(rowOf(HOUR_17)).getByText("Falta el motivo")).toBeTruthy()

		await user.keyboard("Error de digitación{Enter}")
		const after = savedRow(HOUR_17)!
		expect(after.id).not.toBe(before.id)
		expect(after.values.originM3).toBe(530)
		expect(after.captureMeta).toMatchObject({
			supersedesId: before.id,
			reason: "Error de digitación",
			rosterId: "ROS-TURNO-1500",
			previousValue: { values: before.values },
		})
		expect(within(rowOf(HOUR_17)).getByText(/Corregido/)).toBeTruthy()
	})

	it("discards a pending correction with Escape", async () => {
		const user = userEvent.setup()
		render(<HourlyGrid />)
		const before = savedRow(HOUR_17)!
		await user.click(cell(HOUR_17, HourlyField.ORIGIN))
		await user.keyboard("530{Enter}{Escape}")
		expect(savedRow(HOUR_17)?.id).toBe(before.id)
		expect(cell(HOUR_17, HourlyField.ORIGIN).value).toBe("527")
		expect(screen.queryByLabelText(/Motivo de la corrección/)).toBeNull()
	})
})
