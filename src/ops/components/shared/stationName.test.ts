import { describe, it, expect } from "vitest"
import { shortStationName } from "./stationName"

describe("shortStationName", () => {
	it("strips the generic facility prefix", () => {
		expect(shortStationName("Estación Cabecera Paso Alto")).toBe("Paso Alto")
		expect(shortStationName("Estación de Bombeo Vega Central")).toBe("Vega Central")
		expect(shortStationName("Estación de Bombeo Río Claro")).toBe("Río Claro")
	})
	it("keeps names without a prefix", () => {
		expect(shortStationName("Terminal Costa")).toBe("Terminal Costa")
	})
})
