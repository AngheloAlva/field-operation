// @vitest-environment jsdom
/**
 * LatestRounds panel: Spanish status, link to each execution, empty state.
 */

import { describe, it, expect, afterEach } from "vitest"
import { render, screen, cleanup, within } from "@testing-library/react"
import type { StationRound } from "@/integration/rounds"
import { LatestRounds } from "./LatestRounds"

afterEach(cleanup)

const round: StationRound = {
	executionId: "exe-0293",
	scannedAt: "2026-07-30T06:55:00.000Z",
	checkpointId: "cp-1",
	checkpointCode: "CP-131",
	checkpointLabel: "Hito KP 131",
	assigneeId: "per-1",
	status: "COMPLETED",
}

const people = new Map([["per-1", "Marta Rojas"]])

describe("LatestRounds", () => {
	it("titles the panel with the short station name", () => {
		render(<LatestRounds stationName="Río Claro" rounds={[round]} people={people} />)
		expect(screen.getByText("Últimas rondas en Río Claro")).toBeTruthy()
	})

	it("links each round to its execution with Spanish status, time, point and person", () => {
		render(<LatestRounds stationName="Río Claro" rounds={[round]} people={people} />)
		const link = screen.getByRole("link", { name: /exe-0293/ })
		expect(link.getAttribute("href")).toBe("/ejecuciones/exe-0293")
		const row = within(link)
		expect(row.getByText("Completada")).toBeTruthy()
		expect(row.getByText(/30 jul · 06:55/)).toBeTruthy()
		expect(row.getByText(/Hito KP 131/)).toBeTruthy()
		expect(row.getByText(/Marta Rojas/)).toBeTruthy()
		expect(link.textContent).not.toMatch(/COMPLETED/)
	})

	it("falls back to the person id when the name is unknown", () => {
		render(<LatestRounds stationName="Río Claro" rounds={[round]} people={new Map()} />)
		expect(screen.getByText(/per-1/)).toBeTruthy()
	})

	it("shows the empty state when no round passed there", () => {
		render(<LatestRounds stationName="Río Claro" rounds={[]} people={people} />)
		expect(screen.getByText("Sin rondas registradas en esta estación")).toBeTruthy()
		expect(screen.queryByRole("link")).toBeNull()
	})
})
