// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { AnomalyTray } from "./anomaly-tray"
import { TOUR_START_EXECUTION_ID } from "@/components/tour/tour-store"

afterEach(cleanup)

describe("AnomalyTray", () => {
	it("tags the impossible-speed anomaly as the place to start, and only that one", () => {
		render(<AnomalyTray />)
		const tags = screen.getAllByText("Empieza aquí")
		expect(tags).toHaveLength(1)
		expect(tags[0].closest("a")?.getAttribute("href")).toBe(
			`/ejecuciones/${TOUR_START_EXECUTION_ID}`
		)
	})

	it("lists the place to start first, so it is the first thing to click", () => {
		render(<AnomalyTray />)
		const first = screen.getAllByRole("link")[0]
		expect(first.getAttribute("href")).toBe(`/ejecuciones/${TOUR_START_EXECUTION_ID}`)
		expect(first.textContent).toContain("Empieza aquí")
	})
})
