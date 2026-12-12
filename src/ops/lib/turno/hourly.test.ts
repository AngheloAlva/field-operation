/**
 * Unit tests for the hourly control model: operational day, cell parsing and
 * formatting, cell warnings, calculated columns and the demo rows.
 */

import { describe, it, expect } from "vitest"
import {
	DEMO_MISSING_HOUR,
	HourlyField,
	calculateHourly,
	demoHourlyRows,
	draftFromInput,
	elapsedHours,
	formatHourlyCell,
	hourlyCellWarning,
	hourlyRowWarnings,
	inputFromDraft,
	levelM3ToMm,
	levelMmToM3,
	operationalDayHours,
	operationalDayStart,
	parseHourlyCell,
} from "./hourly"
import type { HourlyControlInput } from "./hourly"
import type { PipelineWorld, Tank } from "@/ops/lib/domain"

const TANK = {
	id: "TNK-1",
	tag: "TK-E201",
	capacityM3: 50_000,
	currentLevelM3: 27_500,
	heightMm: 11_000,
	apiGravity: 34,
	temperatureF: 60,
} as Tank

function row(hour: number, overrides: Partial<HourlyControlInput> = {}): HourlyControlInput {
	return {
		hourIso: `2026-07-31T${String(hour).padStart(2, "0")}:00:00.000Z`,
		originM3: 520,
		destinationM3: 522,
		tankId: "TNK-1",
		levelMm: 6000,
		temperatureF: 60,
		apiGravity: 34,
		...overrides,
	}
}

describe("operational day", () => {
	it("starts at 07:00 of the same day from 07:00 on, and of the day before earlier", () => {
		expect(operationalDayStart("2026-07-31T18:02:00.000Z")).toBe("2026-07-31T07:00:00.000Z")
		expect(operationalDayStart("2026-07-31T07:00:00.000Z")).toBe("2026-07-31T07:00:00.000Z")
		expect(operationalDayStart("2026-08-01T03:30:00.000Z")).toBe("2026-07-31T07:00:00.000Z")
	})

	it("has one row per hour from 07:00 to 06:00 of the next day", () => {
		const hours = operationalDayHours("2026-07-31T07:00:00.000Z")
		expect(hours).toHaveLength(24)
		expect(hours[0]).toBe("2026-07-31T07:00:00.000Z")
		expect(hours[23]).toBe("2026-08-01T06:00:00.000Z")
	})

	it("counts the hour in course among the elapsed hours", () => {
		const hours = elapsedHours("2026-07-31T18:02:00.000Z")
		expect(hours).toHaveLength(12)
		expect(hours.at(-1)).toBe("2026-07-31T18:00:00.000Z")
	})
})

describe("level and volume", () => {
	it("converts a gauged level to volume and back", () => {
		expect(levelMmToM3(TANK, 6050)).toBeCloseTo(27_500, 6)
		expect(levelM3ToMm(TANK, 27_500)).toBeCloseTo(6050, 6)
	})
})

describe("parseHourlyCell", () => {
	it("reads es-CL numbers: point for thousands, comma for decimals", () => {
		expect(parseHourlyCell(HourlyField.ORIGIN, "1.234,5")).toBe(1234.5)
		expect(parseHourlyCell(HourlyField.LEVEL, "6.050")).toBe(6050)
		expect(parseHourlyCell(HourlyField.TEMPERATURE, "60,4")).toBe(60.4)
		expect(parseHourlyCell(HourlyField.ORIGIN, "520")).toBe(520)
	})

	it.each(["", "abc", "12a", "-5", "1,2,3", "5 m3"])("does not accept %j", (raw) => {
		expect(parseHourlyCell(HourlyField.ORIGIN, raw)).toBeNull()
	})
})

describe("formatHourlyCell and drafts", () => {
	it("formats with a point for thousands and a comma for decimals", () => {
		expect(formatHourlyCell(HourlyField.LEVEL, 6050)).toBe("6.050")
		expect(formatHourlyCell(HourlyField.ORIGIN, 1234.5)).toBe("1.234,5")
		expect(formatHourlyCell(HourlyField.TEMPERATURE, 60.4)).toBe("60,4")
	})

	it("round-trips a row through its draft", () => {
		const input = row(18, { originM3: 1234.5, levelMm: 6050, temperatureF: 60.4 })
		expect(inputFromDraft(input.hourIso, draftFromInput(input))).toEqual(input)
	})

	it("is not a row while a cell is empty", () => {
		const draft = { ...draftFromInput(row(18)), apiGravity: "" }
		expect(inputFromDraft(row(18).hourIso, draft)).toBeNull()
	})
})

describe("hourlyCellWarning", () => {
	it("flags an hourly volume above the usual maximum", () => {
		expect(hourlyCellWarning(HourlyField.ORIGIN, 1500, TANK, undefined)).toMatch(/máximo 900 m³/)
		expect(hourlyCellWarning(HourlyField.ORIGIN, 520, TANK, undefined)).toBeNull()
	})

	it("flags a volume identical to the hour before", () => {
		const previous = row(17, { originM3: 520 })
		expect(hourlyCellWarning(HourlyField.ORIGIN, 520, TANK, previous)).toMatch(/hora anterior/)
		expect(hourlyCellWarning(HourlyField.ORIGIN, 521, TANK, previous)).toBeNull()
	})

	it("flags a level above the tank height or identical to the hour before", () => {
		expect(hourlyCellWarning(HourlyField.LEVEL, 11_500, TANK, undefined)).toMatch(/11\.000 mm/)
		expect(hourlyCellWarning(HourlyField.LEVEL, 6000, TANK, row(17))).toMatch(/hora anterior/)
		expect(hourlyCellWarning(HourlyField.LEVEL, 6114, TANK, row(17))).toBeNull()
	})

	it("flags temperature and API out of range, but not for repeating", () => {
		expect(hourlyCellWarning(HourlyField.TEMPERATURE, 150, TANK, undefined)).toMatch(/40 y 120/)
		expect(hourlyCellWarning(HourlyField.API, 60, TANK, undefined)).toMatch(/15 y 45/)
		expect(hourlyCellWarning(HourlyField.TEMPERATURE, 60, TANK, row(17))).toBeNull()
		expect(hourlyCellWarning(HourlyField.API, 34, TANK, row(17))).toBeNull()
	})

	it("collects the warnings of a row by cell", () => {
		const warnings = hourlyRowWarnings(row(18, { originM3: 1500, apiGravity: 60 }), TANK, undefined)
		expect(Object.keys(warnings).sort()).toEqual(["apiGravity", "originM3"])
	})
})

describe("calculateHourly", () => {
	it("derives the hour difference, the running difference and the tank volume", () => {
		const rows = [
			row(8, { originM3: 523, destinationM3: 524, levelMm: 6050 }),
			row(7, { originM3: 514, destinationM3: 512, levelMm: 5935 }),
		]
		const calculated = calculateHourly(rows, [TANK])
		expect(calculated.get(rows[1].hourIso)).toMatchObject({ hourDiffM3: -2, accumulatedDiffM3: -2 })
		expect(calculated.get(rows[0].hourIso)).toMatchObject({ hourDiffM3: 1, accumulatedDiffM3: -1 })
		expect(calculated.get(rows[0].hourIso)?.tankVolumeM3).toBeCloseTo(27_500, 6)
	})

	it("leaves a column empty while the cells it depends on are empty, and skips it in the running sum", () => {
		const rows = [
			row(7, { originM3: 514, destinationM3: 512 }),
			{ ...row(8), destinationM3: null, levelMm: null },
			row(9, { originM3: 520, destinationM3: 523 }),
		]
		const calculated = calculateHourly(rows, [TANK])
		expect(calculated.get(rows[1].hourIso)).toEqual({
			hourDiffM3: null,
			accumulatedDiffM3: null,
			tankVolumeM3: null,
		})
		expect(calculated.get(rows[2].hourIso)?.accumulatedDiffM3).toBe(1)
	})
})

describe("demoHourlyRows", () => {
	const world = { tanks: [TANK] } as unknown as PipelineWorld
	const rows = demoHourlyRows(world, "2026-07-31")

	it("covers 07:00 to 17:00 and leaves one hour blank", () => {
		expect(rows).toHaveLength(10)
		expect(rows[0].hourIso).toBe("2026-07-31T07:00:00.000Z")
		expect(rows.at(-1)?.hourIso).toBe("2026-07-31T17:00:00.000Z")
		const missing = `2026-07-31T${DEMO_MISSING_HOUR}:00:00.000Z`
		expect(rows.some((entry) => entry.hourIso === missing)).toBe(false)
	})

	it("ends one hour of reception below the tank's current stock", () => {
		const last = rows.at(-1)!
		expect(levelMmToM3(TANK, last.levelMm)).toBeCloseTo(
			TANK.currentLevelM3 - last.destinationM3,
			-1
		)
	})

	it("raises no warning on its own rows", () => {
		rows.forEach((entry, index) => {
			expect(hourlyRowWarnings(entry, TANK, rows[index - 1])).toEqual({})
		})
	})
})
