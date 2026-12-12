// @vitest-environment jsdom
/**
 * Component tests for ShiftScreen, the operator's home (mejoras-ux.md,
 * Prioridad 2): what is due now, overdue hours, movements in course, shift
 * notes added in place, and progress towards the 07:00 close.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { render, screen, cleanup, within, fireEvent } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("next/navigation", () => ({
	useSearchParams: vi.fn(() => new URLSearchParams()),
	useRouter: vi.fn(() => ({ replace: vi.fn(), push: vi.fn() })),
	usePathname: vi.fn(() => "/sala-de-control"),
}))

import { ShiftScreen } from "./ShiftScreen"
import { hourlyCellId } from "./HourlyGrid"
import { HOUR_16, HOUR_18, resetDemoStores } from "./turnoTestKit"
import { HourlyField } from "@/ops/lib/turno/hourly"
import { CaptureRecordKind, useCaptureStore } from "@/ops/store/captureStore"
import { useTurnoStore } from "@/ops/store/turnoStore"
import { useOpsStore } from "@/ops/store/worldStore"

afterEach(cleanup)

function region(name: string): HTMLElement {
	return screen.getByRole("region", { name })
}

describe("ShiftScreen", () => {
	beforeEach(() => {
		resetDemoStores()
	})

	it("lists the registers of the hour in course, each with its state", () => {
		render(<ShiftScreen />)
		const now = within(region("Qué toca ahora"))
		const tasks = now.getAllByRole("button")
		expect(tasks.map((task) => task.textContent)).toEqual([
			expect.stringMatching(/Control horario de las 18:00.*Pendiente/),
			expect.stringMatching(/Lectura de estanques de las 18:00.*0 de 3.*Pendiente/),
			expect.stringMatching(/Horas de bombas del turno.*Pendiente/),
		])
	})

	it("one click on the hourly task goes straight to the row of the hour", async () => {
		const user = userEvent.setup()
		render(<ShiftScreen />)
		await user.click(screen.getByLabelText("Descripción de la novedad"))
		await user.click(
			within(region("Qué toca ahora")).getByRole("button", { name: /Control horario/ })
		)
		expect(document.activeElement?.id).toBe(hourlyCellId(HOUR_18, HourlyField.ORIGIN))
	})

	it("one click on the pump task opens its form in a dialog, never in the middle of the page", async () => {
		const user = userEvent.setup()
		render(<ShiftScreen />)
		expect(screen.queryByRole("form", { name: "Horas de bomba" })).toBeNull()
		await user.click(
			within(region("Qué toca ahora")).getByRole("button", { name: /Horas de bombas/ })
		)
		const dialog = screen.getByRole("dialog", { name: "Nuevo registro" })
		expect(within(dialog).getByRole("form", { name: "Horas de bomba" })).toBeTruthy()
		// The other form entries are one tab away, inside the same dialog
		expect(within(dialog).getByRole("tab", { name: "Lectura de estanque" })).toBeTruthy()
		expect(within(dialog).getByRole("tab", { name: "Movimiento" })).toBeTruthy()
	})

	it("shows the hour left without a row and takes the operator to it", async () => {
		const user = userEvent.setup()
		render(<ShiftScreen />)
		const overdue = within(region("Horas atrasadas"))
		expect(overdue.getByText(/16:00/)).toBeTruthy()
		await user.click(overdue.getByRole("button", { name: "Completar" }))
		expect(document.activeElement?.id).toBe(hourlyCellId(HOUR_16, HourlyField.ORIGIN))
	})

	it("marks the hourly task saved once the row of the hour is saved", async () => {
		const user = userEvent.setup()
		render(<ShiftScreen />)
		await user.click(document.getElementById(hourlyCellId(HOUR_18, HourlyField.ORIGIN))!)
		await user.keyboard("521{Tab}524{Tab}{Tab}6.050{Tab}60,2{Tab}34{Enter}")
		expect(
			within(region("Qué toca ahora")).getByRole("button", { name: /Control horario/ }).textContent
		).toMatch(/Guardado/)
	})

	it("keeps every form out of the page: only the hourly sheet and the quick note row take input", () => {
		render(<ShiftScreen />)
		const forms = screen.getAllByRole("form").map((form) => form.getAttribute("aria-label"))
		expect(forms).toEqual(["Agregar novedad"])
	})

	it("frames every block with the titled card: a header strip above its content", () => {
		render(<ShiftScreen />)
		for (const name of [
			"Qué toca ahora",
			"Horas atrasadas",
			"Control horario",
			"Movimientos en curso",
			"Novedades del turno",
			"Avance hacia el cierre",
			"Registros del turno",
		]) {
			const block = region(name)
			const strip = block.firstElementChild?.firstElementChild
			expect(strip?.className, name).toContain("border-b")
			expect(strip?.textContent, name).toContain(name)
		}
	})

	it("lists the movements in course with start and elapsed time", () => {
		render(<ShiftScreen />)
		const movements = within(region("Movimientos en curso"))
		expect(movements.getByText(/Carga a buque: TK-TERMCOSTA-02 → Muelle de embarque/)).toBeTruthy()
		expect(movements.getByText(/Transferencia: TK-E202 → TK-E203/)).toBeTruthy()
		expect(movements.getAllByRole("listitem")[1].textContent).toMatch(
			/Inicio 16:20 · 1 h 40 min en curso · programado 1\.800 m³/
		)
		expect(movements.getAllByRole("button", { name: "Registrar término" })).toHaveLength(2)
	})

	it("registers the end of a movement: it leaves the list and enters the ledger with its times", async () => {
		const user = userEvent.setup()
		render(<ShiftScreen />)
		const movements = within(region("Movimientos en curso"))
		await user.click(movements.getAllByRole("button", { name: "Registrar término" })[1])

		const form = within(screen.getByRole("form", { name: /Registrar término de Transferencia/ }))
		expect((form.getByLabelText("Hora de término") as HTMLInputElement).value).toBe("18:00")
		await user.type(form.getByLabelText("Volumen final (m³)"), "1.790")
		await user.click(form.getByRole("button", { name: "Guardar" }))

		expect(useTurnoStore.getState().openMovements.map((movement) => movement.id)).toEqual([
			"MOV-CURSO-1",
		])
		expect(movements.queryByText(/TK-E202 → TK-E203/)).toBeNull()
		expect(movements.getByRole("status").textContent).toMatch(/Término guardado: registro CAP-0001/)

		const record = useCaptureStore.getState().records.at(-1)!
		expect(record.kind).toBe(CaptureRecordKind.MOVEMENT)
		const movement = useOpsStore.getState().world?.movements.find((m) => m.id === record.id)
		expect(movement).toMatchObject({
			startedAt: "2026-07-31T16:20:00.000Z",
			endedAt: "2026-07-31T18:00:00.000Z",
		})
		// Tanks moved by the final volume
		const tanks = useOpsStore.getState().world!.tanks
		expect(tanks.find((tank) => tank.tag === "TK-E202")?.currentLevelM3).toBe(22_500 - 1790)
		expect(tanks.find((tank) => tank.tag === "TK-E203")?.currentLevelM3).toBe(15_000 + 1790)
	})

	it("adds a shift note in place with Enter, at the time given", async () => {
		const user = userEvent.setup()
		render(<ShiftScreen />)
		const notes = within(region("Novedades del turno"))
		// What the shift already wrote down is there
		expect(notes.getByText(/Alineación de múltiple para despacho desde TK-R101/)).toBeTruthy()

		fireEvent.change(notes.getByLabelText("Hora de la novedad"), { target: { value: "17:40" } })
		await user.click(notes.getByLabelText("Tipo de novedad"))
		await user.click(await screen.findByRole("option", { name: "Incidente" }))
		await user.type(
			notes.getByLabelText("Descripción de la novedad"),
			"Alarma de nivel alto en TK-E201, reconocida{Enter}"
		)

		const items = notes.getAllByRole("listitem")
		expect(items[0].textContent).toMatch(/17:40.*Incidente\..*Alarma de nivel alto en TK-E201/)
		expect((notes.getByLabelText("Descripción de la novedad") as HTMLInputElement).value).toBe("")
		const entry = useOpsStore.getState().world?.shiftLogEntries.at(-1)
		expect(entry).toMatchObject({
			timestamp: "2026-07-31T17:40:00.000Z",
			type: "INCIDENT",
			rosterId: "ROS-TURNO-1500",
		})
		expect(entry?.authorId).toBeUndefined()
	})

	it("shows what is missing to close the 07:00 report and links to it", () => {
		render(<ShiftScreen />)
		const close = within(region("Avance hacia el cierre"))
		expect(close.getByText("Cierra el 1 ago a las 07:00")).toBeTruthy()
		expect(close.getByText("10 de 24")).toBeTruthy()
		expect(close.getByText("Falta registrar: 16:00")).toBeTruthy()
		expect(close.getByText("2 movimientos sin término")).toBeTruthy()
		expect(close.getByRole("link", { name: "Ver informe del día" }).getAttribute("href")).toBe(
			"/informe-diario?rol=operador"
		)
	})

	it("asks a shift whose crew belongs to an earlier shift to declare its own, and shows nothing else", () => {
		const world = useOpsStore.getState().world!
		// The roster on record is the morning one (07:00 to 15:00), not the shift in course
		useCaptureStore.setState({ activeRoster: world.shiftRosters[0] })
		render(<ShiftScreen />)
		expect(region("Declarar dotación del turno")).toBeTruthy()
		expect(screen.queryByRole("region", { name: "Qué toca ahora" })).toBeNull()
	})
})
