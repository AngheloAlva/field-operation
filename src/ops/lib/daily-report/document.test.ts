import { describe, expect, it } from "vitest"

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { buildDailyReports } from "./build"
import { miscLines, operationalLines } from "./document"

const reports = buildDailyReports(seedData as unknown as PipelineWorld)
const demoDay = reports[reports.length - 1]

describe("formal document — A.1 Novedades operacionales", () => {
	it("writes a start and an end sentence per finished movement, figures inside", () => {
		const texts = operationalLines(demoDay).map((line) => line.text)
		expect(texts).toContain(
			"Se inicia recepción desde Cargador Norte S.A. hasta TK-R101 por: 6.340 m³, HI: 7.778 mm, T°: 59,0 °F, API: 34,0."
		)
		expect(texts).toContain(
			"Termina recepción desde Cargador Norte S.A. en TK-R101. Recibido: 6.333 m³, HF: 12.000 mm. Diferencia origen-destino: -7 m³ (-0,11 %)."
		)
	})

	it("leaves a movement still running at the close without an end sentence", () => {
		const texts = operationalLines(demoDay).map((line) => line.text)
		expect(texts.some((t) => t.startsWith("Se inicia carga a B/T Punta Brava"))).toBe(true)
		expect(texts.some((t) => t.startsWith("Termina carga a B/T Punta Brava"))).toBe(false)
		expect(texts.at(-1)).toBe(
			"Continúa carga a B/T Punta Brava al cierre. Entregado: 6.200 m³ de 24.000 m³."
		)
	})

	it("never doubles the period after a title that ends in an abbreviation", () => {
		for (const report of reports) {
			for (const line of operationalLines(report)) expect(line.text).not.toMatch(/\.\./)
		}
	})

	it("keeps the lines in time order inside the period", () => {
		for (const report of reports) {
			const lines = operationalLines(report)
			const times = lines.map((line) => line.at)
			expect(times).toEqual([...times].sort())
			expect(times[0] >= report.periodStart).toBe(true)
			expect(times.at(-1)! <= report.periodEnd).toBe(true)
		}
	})
})

describe("formal document — C. Varios", () => {
	it("writes visits as entry and exit text", () => {
		const texts = miscLines(demoDay).map((line) => line.text)
		expect(texts).toContain(
			"Ingresa personal de Mantención Litoral SpA (3 personas): reparación de la bomba de despacho. // 17:10 se retiran."
		)
		expect(texts.some((t) => t.endsWith("Permanecen en planta al cierre."))).toBe(true)
	})
})
