// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const push = vi.fn()
let pathname = "/linea"
vi.mock("next/navigation", () => ({
	useRouter: () => ({ push }),
	usePathname: () => pathname,
}))

import { GuidedTour, TourButton } from "./guided-tour"
import { isPatrolPath } from "@/lib/features"
import {
	OPERATION_TOUR_STEPS,
	PATROL_TOUR_STEPS,
	TOUR_SEEN_KEY,
	TOUR_STEPS,
	useTourStore,
} from "./tour-store"

beforeEach(() => {
	window.localStorage.clear()
	push.mockClear()
	pathname = "/linea"
	useTourStore.setState({ open: false, step: 0 })
})
afterEach(cleanup)

describe("GuidedTour", () => {
	it("opens by itself on the first visit, at step 1", () => {
		render(<GuidedTour />)
		const tour = screen.getByRole("dialog", { name: TOUR_STEPS[0].title })
		expect(tour.textContent).toContain(`Paso 1 de ${TOUR_STEPS.length}`)
	})

	it("stays closed once the visitor has dismissed it", () => {
		window.localStorage.setItem(TOUR_SEEN_KEY, "1")
		render(<GuidedTour />)
		expect(screen.queryByRole("dialog")).toBeNull()
	})

	it("Siguiente moves to the next step and opens its screen", () => {
		render(<GuidedTour />)
		fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
		expect(screen.getByRole("dialog", { name: TOUR_STEPS[1].title })).toBeTruthy()
		expect(push).toHaveBeenCalledWith(TOUR_STEPS[1].href)
	})

	it("closing hides it and remembers the choice; the ? button reopens it at step 1", () => {
		render(
			<>
				<TourButton />
				<GuidedTour />
			</>
		)
		fireEvent.click(screen.getByRole("button", { name: "Cerrar recorrido" }))
		expect(screen.queryByRole("dialog")).toBeNull()
		expect(window.localStorage.getItem(TOUR_SEEN_KEY)).toBe("1")

		fireEvent.click(screen.getByRole("button", { name: "Abrir recorrido guiado" }))
		expect(screen.getByRole("dialog", { name: TOUR_STEPS[0].title })).toBeTruthy()
	})

	it("the last step offers Terminar, which closes the tour", () => {
		act(() => useTourStore.setState({ open: true, step: TOUR_STEPS.length - 1 }))
		window.localStorage.setItem(TOUR_SEEN_KEY, "1")
		render(<GuidedTour />)
		fireEvent.click(screen.getByRole("button", { name: "Terminar" }))
		expect(screen.queryByRole("dialog")).toBeNull()
	})
})

describe("TOUR_STEPS", () => {
	it("skips every patrol route while patrol is hidden", () => {
		expect(TOUR_STEPS).toBe(OPERATION_TOUR_STEPS)
		expect(TOUR_STEPS[0].href).toBe("/linea")
		for (const step of TOUR_STEPS) {
			expect(isPatrolPath(step.href.split("?")[0])).toBe(false)
			expect(`${step.title} ${step.body}`).not.toMatch(/patrull|ronda|hallazgo|torre de control/i)
		}
	})
})

describe("PATROL_TOUR_STEPS", () => {
	it("follows the README script on the patrol side", () => {
		const hrefs = PATROL_TOUR_STEPS.map((step) => step.href)
		expect(hrefs).toContain("/torre-de-control")
		expect(hrefs).toContain("/ejecuciones/exe-0278")
		expect(hrefs).toContain("/integridad")
		expect(hrefs).toContain("/ejecuciones/exe-0293")
	})

	it("covers the operations side and ends with the finding becoming a work order", () => {
		const hrefs = PATROL_TOUR_STEPS.map((step) => step.href)
		expect(hrefs[0]).toBe("/linea")
		expect(hrefs.indexOf("/solicitudes")).toBeGreaterThan(hrefs.indexOf("/ejecuciones/exe-0293"))
		expect(hrefs.at(-1)).toBe("/mantenimiento?tab=ordenes")
	})
})
