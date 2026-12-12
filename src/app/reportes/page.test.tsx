// @vitest-environment jsdom
/**
 * /reportes index: Spanish heading and one link per catalog entry, in order.
 */

import { describe, it, expect, afterEach } from "vitest"
import { render, screen, cleanup } from "@testing-library/react"
import { REPORT_CARDS } from "@/ops/components/reports/reportCatalog"
import ReportesPage from "./page"

afterEach(cleanup)

describe("ReportesPage", () => {
	it("renders the Spanish heading and the demo-date data cut", () => {
		render(<ReportesPage />)
		expect(screen.getByRole("heading", { level: 1, name: "Reportes" })).toBeTruthy()
		expect(screen.getByText(/datos al 31-07-2026/)).toBeTruthy()
	})

	it("links the daily report first, then every catalog report in order", () => {
		render(<ReportesPage />)
		const nav = screen.getByRole("navigation", { name: "Páginas de reporte" })
		const hrefs = Array.from(nav.querySelectorAll("a")).map((a) => a.getAttribute("href"))
		expect(screen.getByRole("heading", { level: 2, name: "Informe diario" })).toBeTruthy()
		expect(hrefs).toEqual([
			"/informe-diario",
			"/reportes/asignacion",
			"/reportes/presupuesto",
			"/reportes/diferencias",
			"/reportes/detenciones",
			"/reportes/operacion",
		])
		expect(REPORT_CARDS.map((card) => card.title)).toEqual([
			"Asignación",
			"Presupuesto vs real",
			"Diferencias de custodia",
			"Detenciones de línea",
			"Balance y custodia del período",
		])
	})
})
