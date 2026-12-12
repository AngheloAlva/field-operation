// @vitest-environment jsdom
/**
 * ReportNav: hidden on the index; on a report page it links back to the index
 * and steps through the catalog, wrapping around at both ends.
 */

import { describe, it, expect, vi, afterEach } from "vitest"
import { render, screen, cleanup } from "@testing-library/react"

const pathname = vi.hoisted(() => ({ value: "/reportes" }))
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }))

import { ReportNav } from "./ReportNav"

afterEach(cleanup)

describe("ReportNav", () => {
	it("renders nothing on the /reportes index", () => {
		pathname.value = "/reportes"
		const { container } = render(<ReportNav />)
		expect(container.innerHTML).toBe("")
	})

	it("links back to the index and to the neighbours of the first report", () => {
		pathname.value = "/reportes/asignacion"
		render(<ReportNav />)
		expect(screen.getByRole("link", { name: /Volver a Reportes/ }).getAttribute("href")).toBe(
			"/reportes"
		)
		expect(
			screen
				.getByRole("link", { name: "Reporte anterior: Balance y custodia del período" })
				.getAttribute("href")
		).toBe("/reportes/operacion")
		expect(
			screen
				.getByRole("link", { name: "Reporte siguiente: Presupuesto vs real" })
				.getAttribute("href")
		).toBe("/reportes/presupuesto")
		expect(screen.getByText("1/5")).toBeTruthy()
	})

	it("wraps from the last report to the first", () => {
		pathname.value = "/reportes/operacion"
		render(<ReportNav />)
		expect(
			screen.getByRole("link", { name: "Reporte siguiente: Asignación" }).getAttribute("href")
		).toBe("/reportes/asignacion")
	})
})
