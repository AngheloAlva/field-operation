import { describe, expect, it } from "vitest"

import { explainFlag, FLAG_EXPLANATIONS } from "@/lib/domain/explain"
import type { FlagType } from "@/lib/domain/types"

const ALL_FLAG_TYPES: FlagType[] = [
	"OUT_OF_GEOFENCE",
	"POOR_GPS_ACCURACY",
	"IMPOSSIBLE_SPEED",
	"OUT_OF_ORDER",
	"MOCK_LOCATION",
	"DUPLICATE_PHOTO",
	"TOO_FAST",
	"MISSED_CHECKPOINT",
]

describe("explainFlag — plain-language integrity flag explanations (§6.2)", () => {
	it("passes the flag detail through as the evidence, verbatim", () => {
		const detail = "«KP 052» → «KP 104»: 52 km en 12 min (≈260 km/h) por camino de montaña."
		expect(explainFlag({ type: "IMPOSSIBLE_SPEED", detail }).evidence).toBe(detail)
	})

	it("covers every flag type", () => {
		for (const type of ALL_FLAG_TYPES) {
			expect(FLAG_EXPLANATIONS[type]).toBeDefined()
		}
	})

	it.each(ALL_FLAG_TYPES)("%s: title and explanation are plain Spanish, no raw codes", (type) => {
		const { title, explanation } = explainFlag({ type, detail: "x" })
		// Non-empty prose.
		expect(title.length).toBeGreaterThan(10)
		expect(explanation.length).toBeGreaterThan(40)
		// No raw engine codes leak into supervisor-facing text.
		expect(title).not.toMatch(/[A-Z]{2,}_[A-Z]/)
		expect(explanation).not.toMatch(/[A-Z]{2,}_[A-Z]/)
		// Complete sentences.
		expect(explanation.endsWith(".")).toBe(true)
	})

	it("gives each flag type a distinct headline", () => {
		const titles = ALL_FLAG_TYPES.map((type) => explainFlag({ type, detail: "x" }).title)
		expect(new Set(titles).size).toBe(ALL_FLAG_TYPES.length)
	})

	it("explains an impossible speed as evidence that the movement cannot have happened", () => {
		const { title, explanation } = explainFlag({ type: "IMPOSSIBLE_SPEED", detail: "x" })
		expect(title).toBe("Desplazamiento físicamente imposible")
		expect(explanation).toContain("no alcanza")
	})

	it("explains a mock location as deliberate GPS falsification", () => {
		const { title } = explainFlag({ type: "MOCK_LOCATION", detail: "x" })
		expect(title).toBe("Ubicación falsificada por el dispositivo")
	})

	it("explains a duplicate photo as a reused image, not a new capture", () => {
		const { title } = explainFlag({ type: "DUPLICATE_PHOTO", detail: "x" })
		expect(title).toBe("Fotografía reutilizada de otra ronda")
	})

	it("explains a missed checkpoint as a stretch left unpatrolled", () => {
		const { title, explanation } = explainFlag({ type: "MISSED_CHECKPOINT", detail: "x" })
		expect(title).toBe("Punto de control sin visita")
		expect(explanation).toContain("sin")
	})
})
