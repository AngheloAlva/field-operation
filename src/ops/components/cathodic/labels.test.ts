import { describe, it, expect } from "vitest"
import { AlertLevel } from "@/ops/lib/domain"
import { TrendFlag } from "@/ops/lib/integrity/selectors"
import {
	BAND_LABELS,
	LEVEL_LABELS,
	TREND_LABELS,
	formatDate,
	formatKm,
	formatPercent,
	formatPotential,
	levelLabel,
	trendLabel,
} from "./labels"

describe("cathodic labels", () => {
	it("maps every AlertLevel to a Spanish label that is not the raw value", () => {
		for (const level of Object.values(AlertLevel)) {
			expect(LEVEL_LABELS[level], level).toBeTruthy()
			expect(LEVEL_LABELS[level]).not.toBe(level)
		}
		expect(LEVEL_LABELS[AlertLevel.OK]).toBe("Protegido")
		expect(LEVEL_LABELS[AlertLevel.CRITICAL]).toBe("Sin protección")
	})

	it("maps every trend flag to Spanish text", () => {
		for (const flag of Object.values(TrendFlag)) {
			expect(TREND_LABELS[flag], flag).toBeTruthy()
		}
		expect(trendLabel(TrendFlag.DEGRADING)).toBe("Se degrada")
	})

	it("calls an overprotected warning by its name", () => {
		expect(levelLabel(AlertLevel.WARNING, -1.417)).toBe(BAND_LABELS.overprotected)
		expect(levelLabel(AlertLevel.WARNING, -0.812)).toBe("En advertencia")
		expect(levelLabel(AlertLevel.OK, -0.9)).toBe("Protegido")
	})

	it("formats numbers and dates for es-CL", () => {
		expect(formatPotential(-0.9)).toBe("-0,900 V")
		expect(formatPotential(-0.916, 2)).toBe("-0,92 V")
		expect(formatKm(34)).toBe("34,0")
		expect(formatDate("2026-07-31")).toBe("31-07-2026")
		expect(formatDate("2026-07-31T12:00:00.000Z")).toBe("31-07-2026")
		expect(formatPercent(0.857)).toBe("86 %")
	})
})
