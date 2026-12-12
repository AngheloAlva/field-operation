// @vitest-environment jsdom
/**
 * Integration tests for /sala-de-control.
 *
 * Covers:
 *   1. With the crew declared, the page opens on the Turno tab and shows the
 *      registers of the hour in course without opening any panel.
 *   2. Panorama keeps one picture of the line plus the annunciator; the period
 *      analysis and the converter are gone from it.
 *   3. A link that carries ?focus= lands on Panorama.
 *   4. THE SEAM: a capture commit republishes the world through
 *      worldStore.loadWorld, which re-fires the page's init(world) effect.
 *      The init guard must soft-sync (keep captured levels + the
 *      reference instant) instead of wiping the live session.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, act, cleanup, within } from "@testing-library/react"

// ---------------------------------------------------------------------------
// Mock next/navigation — useFocusSync needs searchParams/router/pathname
// ---------------------------------------------------------------------------

const searchParams = vi.hoisted(() => ({ current: new URLSearchParams() }))

vi.mock("next/navigation", () => ({
	useSearchParams: vi.fn(() => searchParams.current),
	useRouter: vi.fn(() => ({ replace: vi.fn() })),
	usePathname: vi.fn(() => "/sala-de-control"),
}))

// ---------------------------------------------------------------------------
// Imports (after mocks)
// ---------------------------------------------------------------------------

import { useSimulationStore } from "@/ops/store/simulationStore"
import { useCaptureStore, INITIAL_CAPTURE_SLICE, CommitStatus } from "@/ops/store/captureStore"
import { useOpsStore } from "@/ops/store/worldStore"
import { resetDemoStores } from "@/ops/components/turno/turnoTestKit"
import ControlRoomPage from "./page"

afterEach(cleanup)

const TANK_ID = "TNK-0068" // tag TK-E201

beforeEach(() => {
	searchParams.current = new URLSearchParams()
	resetDemoStores()
})

function openPanorama() {
	fireEvent.click(screen.getByRole("tab", { name: "Panorama" }))
}

describe("ControlRoomPage — Turno", () => {
	it("opens on the Turno tab with the registers of the hour in course, no panel to open", () => {
		render(<ControlRoomPage />)

		expect(screen.getByRole("tab", { name: "Turno" }).getAttribute("aria-selected")).toBe("true")
		const now = screen.getByRole("region", { name: "Qué toca ahora" })
		expect(within(now).getByText("Control horario de las 18:00")).toBeTruthy()
		expect(within(now).getByText("Lectura de estanques de las 18:00")).toBeTruthy()
		expect(within(now).getByText("Horas de bombas del turno")).toBeTruthy()
		expect(screen.queryByRole("dialog")).toBeNull()
		expect(screen.queryByRole("button", { name: /captura de datos/i })).toBeNull()
		// The diagram of the line is on the other tab
		expect(screen.queryByRole("region", { name: /diagrama de movimiento de crudo/i })).toBeNull()
	})

	it("shows the crew declaration, and nothing else, when no roster is declared", () => {
		useCaptureStore.setState(INITIAL_CAPTURE_SLICE)
		render(<ControlRoomPage />)

		expect(screen.getByRole("region", { name: "Declarar dotación del turno" })).toBeTruthy()
		expect(screen.queryByRole("region", { name: "Qué toca ahora" })).toBeNull()
		expect(screen.queryByRole("table")).toBeNull()

		fireEvent.click(screen.getByRole("button", { name: "Declarar turno" }))
		expect(screen.getByRole("region", { name: "Qué toca ahora" })).toBeTruthy()
	})
})

describe("ControlRoomPage — Panorama", () => {
	it("keeps one picture of the line (the hero with its Isométrico / Técnico switch) and the annunciator", () => {
		render(<ControlRoomPage />)
		openPanorama()
		const overview = within(screen.getByRole("tabpanel", { name: "Panorama" }))

		expect(overview.getByRole("region", { name: /diagrama de movimiento de crudo/i })).toBeTruthy()
		expect(overview.getByRole("button", { name: "Isométrico" })).toBeTruthy()
		expect(overview.getByRole("button", { name: "Técnico" })).toBeTruthy()
		expect(overview.getByText(/anunciador de estaciones/i)).toBeTruthy()
		// The per-km schematic repeated the same line: gone
		expect(overview.queryByText("Esquemático técnico por km")).toBeNull()
	})

	it("leaves the period analysis to Reportes and carries no loose converter", () => {
		render(<ControlRoomPage />)
		openPanorama()
		const overview = within(screen.getByRole("tabpanel", { name: "Panorama" }))
		for (const label of [
			"Balance horario",
			"Cumplimiento por cargador",
			"Transferencia de custodia",
			"Conversión",
		]) {
			expect(overview.queryByText(label)).toBeNull()
		}
	})

	it("links to the daily report of the day", () => {
		render(<ControlRoomPage />)
		openPanorama()
		const overview = screen.getByRole("tabpanel", { name: "Panorama" })
		expect(
			within(overview).getByRole("link", { name: "Ver informe del día" }).getAttribute("href")
		).toBe("/informe-diario?rol=operador")
	})

	it("opens on Panorama when the link carries a focused entity", () => {
		searchParams.current = new URLSearchParams(`focus=${TANK_ID}`)
		render(<ControlRoomPage />)
		expect(screen.getByRole("tab", { name: "Panorama" }).getAttribute("aria-selected")).toBe("true")
		expect(screen.getByRole("region", { name: /diagrama de movimiento de crudo/i })).toBeTruthy()
	})

	it("a capture commit does NOT wipe the live session (init guard seam)", async () => {
		render(<ControlRoomPage />)

		const timeBefore = useSimulationStore.getState().simulatedTime
		expect(timeBefore).toBeGreaterThan(0)

		// A TK-E201 reading republishes the world (new reference) → the page's
		// init effect re-fires while mounted — the exact seam the page guards.
		await act(async () => {
			const result = useCaptureStore
				.getState()
				.commitTankReading({ tankId: TANK_ID, levelM3: 28_000 })
			expect(result.status).toBe(CommitStatus.COMMITTED)
		})

		const state = useSimulationStore.getState()
		// Captured level is live…
		expect(state.tankLevels[TANK_ID]).toBe(28_000)
		// …and the session survived the world republish: no re-init wipe
		expect(state.simulatedTime).toBe(timeBefore)
		// The sim adopted the derived world (schedules see the capture)
		expect(state._world).toBe(useOpsStore.getState().world)
	})
})
