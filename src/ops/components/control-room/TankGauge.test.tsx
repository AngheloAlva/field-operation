// @vitest-environment jsdom
import { render, screen, cleanup } from "@testing-library/react"
import { describe, expect, it, afterEach } from "vitest"
import { TankGauge } from "./TankGauge"

afterEach(cleanup)

describe("TankGauge", () => {
	it("shows the operational m³ value without source tags", () => {
		render(<TankGauge tankId="TNK-1" level={18_000} capacity={30_000} label="TK-R101" />)
		expect(screen.getByText("18.000 m³")).toBeTruthy()
		expect(screen.queryByLabelText("Calculado por el sistema")).toBeNull()
		expect(document.body.textContent).not.toMatch(/ƒ calc|ingresado/i)
	})

	it("exposes stable hooks for fill transition and alarm pulse reduction", () => {
		const { container } = render(
			<TankGauge tankId="TNK-1" level={28_500} capacity={30_000} label="TK-R101" />
		)
		expect(container.querySelector(".tank-gauge-fill-motion")).toBeTruthy()
		expect(container.querySelector(".tank-gauge-alarm-pulse")).toBeTruthy()
	})
})
