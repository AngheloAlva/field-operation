// @vitest-environment jsdom
/**
 * Tests for /reportes/operacion: the analysis blocks moved out of Sala de
 * control (mejoras-ux.md, Prioridad 7).
 */

import { describe, it, expect, afterEach } from "vitest"
import { render, screen, cleanup } from "@testing-library/react"
import OperacionReportPage from "./page"
import { CUSTODY_DIFF_ANCHOR } from "@/ops/components/control-room/CustodyDiffPanel"

afterEach(cleanup)

describe("OperacionReportPage", () => {
	it("holds the hourly balance, the compliance per cargador and the custody transfer", () => {
		render(<OperacionReportPage />)
		expect(
			screen.getByRole("heading", { level: 1, name: "Balance y custodia del período" })
		).toBeTruthy()
		expect(screen.getAllByText("Balance horario").length).toBeGreaterThan(0)
		expect(screen.getAllByText("Cumplimiento por cargador").length).toBeGreaterThan(0)
		expect(screen.getByText(/Diferencia de custodia Recepción ↔ Entrega/)).toBeTruthy()
	})

	it("keeps the anchor the custody chip of the line diagram links to", () => {
		render(<OperacionReportPage />)
		expect(document.getElementById(CUSTODY_DIFF_ANCHOR)).not.toBeNull()
	})
})
