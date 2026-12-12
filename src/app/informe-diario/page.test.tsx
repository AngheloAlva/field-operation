// @vitest-environment jsdom
/**
 * /informe-diario: opens on the demo day with every block, follows the date
 * in the URL, lets the head of the control room review the report and shows
 * the formal document with sections A to E.
 */

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

let search = new URLSearchParams()
const replace = vi.fn((url: string) => {
	search = new URLSearchParams(url.split("?")[1] ?? "")
})
vi.mock("next/navigation", () => ({
	useSearchParams: () => search,
	useRouter: () => ({ replace, push: replace }),
	usePathname: () => "/informe-diario",
}))

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { ReportRole, useDailyReportStore } from "@/ops/store/dailyReportStore"
import { useOpsStore } from "@/ops/store/worldStore"
import { useCaptureStore } from "@/ops/store/captureStore"
import { useTurnoStore } from "@/ops/store/turnoStore"
import { HOUR_16, resetDemoStores } from "@/ops/components/turno/turnoTestKit"
import InformeDiarioPage from "./page"

const world = seedData as unknown as PipelineWorld
const initialStore = useDailyReportStore.getState()

const BLOCKS = [
	"Resumen del día",
	"Requiere atención",
	"Stock al cierre",
	"Novedades operacionales",
	"Trabajos ejecutados",
	"Personal en planta",
	"Materiales de consumo",
	"Observaciones",
	"Tendencia de la semana",
]

beforeEach(() => {
	search = new URLSearchParams()
	replace.mockClear()
	useDailyReportStore.setState(initialStore, true)
	useOpsStore.setState({ world, loaded: true })
})

afterEach(cleanup)

describe("/informe-diario on the demo day", () => {
	it("opens on the demo day with its period and every block", () => {
		render(<InformeDiarioPage />)
		expect(screen.getByRole("heading", { level: 1, name: "Informe diario" })).toBeTruthy()
		expect(screen.getByText("30 jul 07:00 a 31 jul 07:00")).toBeTruthy()
		expect(screen.getByLabelText("Fecha del informe").textContent).toBe(
			"viernes 31 de julio de 2026"
		)
		for (const block of BLOCKS) expect(screen.getByRole("region", { name: block })).toBeTruthy()
	})

	it("shows the report closed by the operator and waiting for review", () => {
		render(<InformeDiarioPage />)
		const steps = within(screen.getByRole("list", { name: "Estado del informe" }))
		expect(steps.getByText("En curso")).toBeTruthy()
		expect(steps.getByText("Diego Herrera · 31 jul 07:12")).toBeTruthy()
		expect(steps.getByText("Pendiente de revisión")).toBeTruthy()
		expect(
			steps.getByText("Cerrado por el operador").closest("li")!.getAttribute("aria-current")
		).toBe("step")
	})

	it("summarises the day with Chilean number formatting and the previous-day comparison", () => {
		render(<InformeDiarioPage />)
		const summary = within(screen.getByRole("region", { name: "Resumen del día" }))
		expect(summary.getByText("12.339")).toBeTruthy()
		expect(summary.getByText("100,6 %")).toBeTruthy()
		expect(summary.getByText("357.063")).toBeTruthy()
		// The measurement difference keeps its secondary text to one short line
		const secondary = summary.getByText("-11 m³ · mes -0,10 %")
		expect(secondary.className).toContain("whitespace-nowrap")
		expect(summary.getByText("+74 m³ vs. día anterior")).toBeTruthy()
	})

	it("lists what needs attention, each item pointing at its detail", () => {
		render(<InformeDiarioPage />)
		const attention = within(screen.getByRole("region", { name: "Requiere atención" }))
		const links = attention.getAllByRole("link")
		expect(links).toHaveLength(2)
		expect(attention.getByText("Equipo fuera de servicio")).toBeTruthy()
		expect(attention.getByText("Observación abierta hace 7 días")).toBeTruthy()
		for (const link of links) {
			const anchor = link.getAttribute("href")!.slice(1)
			expect(document.getElementById(anchor)).not.toBeNull()
		}
	})

	it("shows the stock at the close as one compact table, a row per tank", () => {
		render(<InformeDiarioPage />)
		const stock = within(screen.getByRole("region", { name: "Stock al cierre" }))
		expect(stock.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
			"Estanque",
			"Estación",
			"Nivel",
			"Temperatura",
			"Volumen",
			"Llenado",
			"Variación",
		])
		expect(stock.getAllByRole("rowheader")).toHaveLength(world.tanks.length)
		expect(stock.getAllByRole("meter")).toHaveLength(world.tanks.length)
		const row = within(stock.getByRole("rowheader", { name: "TK-R101" }).closest("tr")!)
		expect(row.getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
			"Paso Alto",
			"12.000 mm",
			"59,0 °F",
			"18.000 m³",
			"60 %",
			"+6.333 m³",
		])
	})

	it("collapses each log entry to one line and shows the detail on opening it", () => {
		render(<InformeDiarioPage />)
		const log = within(screen.getByRole("region", { name: "Novedades operacionales" }))
		expect(log.getAllByText("Recepción desde Cargador Norte S.A.")).toHaveLength(1)

		const entry = log.getByText("Recepción desde Cargador Norte S.A.").closest("details")!
		expect(entry.open).toBe(false)
		// The line carries time, category, title and the main figure
		const line = entry.querySelector("summary")!.textContent ?? ""
		expect(line).toMatch(/^\d{2}:\d{2}/)
		expect(line).toContain("Recepción")
		expect(line).toMatch(/[\d.]+ m³/)

		fireEvent.click(entry.querySelector("summary")!)
		entry.open = true
		fireEvent(entry, new Event("toggle"))
		expect(within(entry).getAllByText("Nivel inicial").length).toBeGreaterThan(0)
	})

	it("opens the entries that need attention and keeps the rest collapsed", () => {
		search = new URLSearchParams("fecha=2026-07-27")
		render(<InformeDiarioPage />)
		const log = screen.getByRole("region", { name: "Novedades operacionales" })
		const entries = Array.from(log.querySelectorAll("details"))
		const flagged = entries.filter((entry) => entry.textContent?.includes("Requiere atención"))
		expect(flagged.length).toBeGreaterThan(0)
		expect(flagged.every((entry) => entry.open)).toBe(true)
		const rest = entries.filter((entry) => !flagged.includes(entry))
		expect(rest.length).toBeGreaterThan(0)
		expect(rest.every((entry) => !entry.open)).toBe(true)
	})

	it("links each work order to Mantenimiento", () => {
		render(<InformeDiarioPage />)
		const works = within(screen.getByRole("region", { name: "Trabajos ejecutados" }))
		expect(works.getByRole("link", { name: "OT-TERMCOSTA-0005" }).getAttribute("href")).toBe(
			"/mantenimiento?tab=ordenes&ot=OT-TERMCOSTA-0005"
		)
	})

	it("counts the external people who came in", () => {
		render(<InformeDiarioPage />)
		const people = within(screen.getByRole("region", { name: "Personal en planta" }))
		expect(people.getByText("9")).toBeTruthy()
		expect(people.getByText("En planta al cierre")).toBeTruthy()
	})
})

describe("/informe-diario log filters", () => {
	it("filters by category and by text, and can clear both", () => {
		render(<InformeDiarioPage />)
		const log = within(screen.getByRole("region", { name: "Novedades operacionales" }))
		fireEvent.click(log.getByRole("button", { name: /^Calibración/ }))
		expect(log.queryByText("Recepción desde Cargador Norte S.A.")).toBeNull()
		expect(log.getByText(/Calibración del medidor de recepción FT-101/)).toBeTruthy()

		fireEvent.click(log.getByRole("button", { name: /^Todas/ }))
		fireEvent.change(log.getByRole("searchbox"), { target: { value: "punta brava" } })
		expect(log.getByText("Carga a B/T Punta Brava")).toBeTruthy()
		expect(log.queryByText("Recepción desde Cargador Norte S.A.")).toBeNull()

		fireEvent.change(log.getByRole("searchbox"), { target: { value: "nada que exista" } })
		fireEvent.click(log.getByRole("button", { name: "Ver todas" }))
		expect(log.getByText("Recepción desde Cargador Norte S.A.")).toBeTruthy()
	})
})

describe("/informe-diario date navigation", () => {
	it("moves to the previous day through the URL and updates every block", () => {
		const { rerender } = render(<InformeDiarioPage />)
		fireEvent.click(screen.getByRole("button", { name: "Día anterior" }))
		expect(replace).toHaveBeenCalledWith("/informe-diario?fecha=2026-07-30", { scroll: false })
		rerender(<InformeDiarioPage />)
		expect(screen.getByText("29 jul 07:00 a 30 jul 07:00")).toBeTruthy()
		expect(
			within(screen.getByRole("region", { name: "Resumen del día" })).getByText("12.265")
		).toBeTruthy()
		expect(screen.getByText("Revisado por jefatura", { selector: "span.text-xs" })).toBeTruthy()
		expect(screen.queryByRole("button", { name: "Marcar como revisado" })).toBeNull()
	})

	it("has no later day than the demo day and no earlier day than the first", async () => {
		render(<InformeDiarioPage />)
		expect(
			(screen.getByRole("button", { name: "Día siguiente" }) as HTMLButtonElement).disabled
		).toBe(true)
		cleanup()
		search = new URLSearchParams("fecha=2026-07-25")
		render(<InformeDiarioPage />)
		expect(
			(screen.getByRole("button", { name: "Día anterior" }) as HTMLButtonElement).disabled
		).toBe(true)
		await userEvent.setup().click(screen.getByLabelText("Fecha del informe"))
		expect(await screen.findAllByRole("option")).toHaveLength(7)
	})

	it("says so when a day has nothing to call out", () => {
		search = new URLSearchParams("fecha=2026-07-25")
		render(<InformeDiarioPage />)
		expect(screen.getByText("Sin novedades que requieran atención")).toBeTruthy()
	})

	it("calls out the unplanned stoppage and the custody difference on the bad day", () => {
		search = new URLSearchParams("fecha=2026-07-27")
		render(<InformeDiarioPage />)
		const attention = within(screen.getByRole("region", { name: "Requiere atención" }))
		expect(attention.getByText("Detención no programada de 3,7 h")).toBeTruthy()
		expect(
			attention.getByText(/Diferencia de medición de -0,87 % sobre la tolerancia/)
		).toBeTruthy()
	})
})

describe("/informe-diario review", () => {
	it("lets jefatura mark the report as reviewed, with name and time", () => {
		render(<InformeDiarioPage />)
		fireEvent.click(screen.getByRole("button", { name: "Marcar como revisado" }))
		const steps = within(screen.getByRole("list", { name: "Estado del informe" }))
		expect(steps.getByText("Patricia Lagos · 31 jul 08:45")).toBeTruthy()
		expect(screen.queryByRole("button", { name: "Marcar como revisado" })).toBeNull()
		expect(screen.queryByText(/pendiente de revisión/i)).toBeNull()
	})

	it("does not offer the review to the operator", () => {
		render(<InformeDiarioPage />)
		fireEvent.click(screen.getByRole("button", { name: "Operador" }))
		expect(screen.queryByRole("button", { name: "Marcar como revisado" })).toBeNull()
		act(() => useDailyReportStore.getState().markReviewed("2026-07-31"))
		expect(useDailyReportStore.getState().reviews).toEqual({})
		fireEvent.click(screen.getByRole("button", { name: "Jefatura" }))
		expect(screen.getByRole("button", { name: "Marcar como revisado" })).toBeTruthy()
	})

	it("goes back to pending when the stores are rebuilt, as «Reiniciar demo» does", () => {
		render(<InformeDiarioPage />)
		fireEvent.click(screen.getByRole("button", { name: "Marcar como revisado" }))
		cleanup()
		// «Reiniciar demo» reloads the page: nothing is persisted, so the store starts over.
		expect(window.localStorage.length + window.sessionStorage.length).toBe(0)
		useDailyReportStore.setState(initialStore, true)
		render(<InformeDiarioPage />)
		expect(screen.getByRole("button", { name: "Marcar como revisado" })).toBeTruthy()
	})
})

describe("/informe-diario formal document", () => {
	it("opens from «Ver como documento» through the URL", () => {
		render(<InformeDiarioPage />)
		fireEvent.click(screen.getByRole("button", { name: "Ver como documento" }))
		expect(replace).toHaveBeenCalledWith("/informe-diario?vista=documento", { scroll: false })
	})

	it("keeps title, period, sections A to E in order and the signatures", () => {
		search = new URLSearchParams("vista=documento")
		render(<InformeDiarioPage />)
		const sheet = within(screen.getByRole("article"))
		expect(
			sheet.getByRole("heading", { level: 1, name: "Informe diario de operaciones" })
		).toBeTruthy()
		expect(
			sheet.getByText("Período: del 30 de julio de 2026, 07:00 h, al 31 de julio de 2026, 07:00 h")
		).toBeTruthy()
		expect(sheet.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
			"A. Novedades",
			"B. Trabajos ejecutados",
			"C. Varios",
			"D. Materiales de consumo para operaciones",
			"E. Observaciones",
		])
		expect(
			sheet.getByRole("heading", { level: 3, name: "A.1 Novedades operacionales" })
		).toBeTruthy()
		expect(sheet.getByText("Operador que cierra · 31 jul 07:12")).toBeTruthy()
		expect(sheet.getByText("Pendiente de revisión")).toBeTruthy()
	})

	it("«Descargar PDF» opens the document and the print dialog", () => {
		vi.useFakeTimers()
		const print = vi.fn()
		window.print = print
		const { rerender } = render(<InformeDiarioPage />)
		fireEvent.click(screen.getByRole("button", { name: "Descargar PDF" }))
		rerender(<InformeDiarioPage />)
		expect(screen.getByRole("article")).toBeTruthy()
		act(() => vi.runAllTimers())
		expect(print).toHaveBeenCalledTimes(1)
		vi.useRealTimers()
	})

	it("carries the review made on screen into the signature block", () => {
		act(() => useDailyReportStore.getState().markReviewed("2026-07-31"))
		search = new URLSearchParams("vista=documento")
		render(<InformeDiarioPage />)
		expect(within(screen.getByRole("article")).getByText("Patricia Lagos")).toBeTruthy()
		expect(useDailyReportStore.getState().role).toBe(ReportRole.HEAD)
	})
})

describe("/informe-diario operator view", () => {
	beforeEach(() => {
		resetDemoStores()
	})

	it("opens in the operator's view when the link says so, and as jefatura otherwise", () => {
		render(<InformeDiarioPage />)
		expect(screen.queryByRole("region", { name: /qué falta para cerrarlo/ })).toBeNull()
		cleanup()

		search = new URLSearchParams("rol=operador")
		render(<InformeDiarioPage />)
		expect(screen.getByRole("button", { name: "Operador" }).getAttribute("aria-pressed")).toBe(
			"true"
		)
		expect(screen.getByRole("region", { name: /qué falta para cerrarlo/ })).toBeTruthy()
	})

	it("shows, above the report, what is missing to close it and keeps «Cerrar informe» off", () => {
		search = new URLSearchParams("rol=operador")
		render(<InformeDiarioPage />)
		const panel = screen.getByRole("region", { name: /qué falta para cerrarlo/ })
		// Above everything else on the page
		expect(
			panel.compareDocumentPosition(screen.getByRole("heading", { level: 1 })) &
				Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy()
		const close = within(panel)
		expect(close.getByText(/Período 31 jul 07:00 a 1 ago 07:00/)).toBeTruthy()
		expect(close.getByText(/1 hora sin registrar/).textContent).toContain("16:00")
		expect(close.getByText("2 movimientos sin término")).toBeTruthy()
		expect(
			(close.getByRole("button", { name: "Cerrar informe" }) as HTMLButtonElement).disabled
		).toBe(true)
		expect(close.getByRole("link", { name: "Completar en Turno" }).getAttribute("href")).toBe(
			"/sala-de-control"
		)
	})

	it("closes the report in the name of a member of the crew, without any PIN", async () => {
		// Nothing pending: the late hour is filled and both movements are finished
		act(() => {
			useCaptureStore.getState().commitHourlyControl({
				hourIso: HOUR_16,
				originM3: 521,
				destinationM3: 522,
				tankId: "TNK-0068",
				levelMm: 5822,
				temperatureF: 60.3,
				apiGravity: 34,
			})
			for (const movement of useTurnoStore.getState().openMovements) {
				useTurnoStore
					.getState()
					.finishMovement(movement.id, { endedAt: "2026-07-31T17:50:00.000Z", volumeM3: 900 })
			}
		})
		search = new URLSearchParams("rol=operador")
		render(<InformeDiarioPage />)
		const close = within(screen.getByRole("region", { name: /qué falta para cerrarlo/ }))
		expect(close.getByText("Todas las horas transcurridas están registradas")).toBeTruthy()
		expect(close.getByText("Sin movimientos abiertos")).toBeTruthy()

		const button = close.getByRole("button", { name: "Cerrar informe" }) as HTMLButtonElement
		// Still off: the signed document needs a name
		expect(button.disabled).toBe(true)
		const user = userEvent.setup()
		const signer = close.getByLabelText("Cierra el informe")
		expect(signer.textContent).toBe("Elija quién firma")
		await user.click(signer)
		// Only the crew of the shift can sign
		const options = await screen.findAllByRole("option")
		expect(options.map((option) => option.textContent)).toEqual([
			"María Soto",
			"Juan Pérez",
			"Carla Muñoz",
			"Diego Herrera",
		])
		await user.click(options[2])
		fireEvent.click(button)

		expect(close.getByRole("status").textContent).toMatch(/Cerrado por Carla Muñoz · 31 jul 18:0\d/)
		expect(useDailyReportStore.getState().currentClose?.name).toBe("Carla Muñoz")
		expect(document.body.textContent).not.toMatch(/\bPIN\b/)
		expect(screen.queryByRole("dialog")).toBeNull()
	})

	it("goes back to open when the stores are rebuilt, as «Reiniciar demo» does", () => {
		act(() => useDailyReportStore.getState().closeCurrentReport("Carla Muñoz"))
		expect(useDailyReportStore.getState().currentClose).not.toBeNull()
		useDailyReportStore.setState(initialStore, true)
		expect(useDailyReportStore.getState().currentClose).toBeNull()
	})
})
