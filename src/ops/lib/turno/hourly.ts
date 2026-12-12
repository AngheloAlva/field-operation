/**
 * Hourly control ("control horario") — the sheet the operator fills once per
 * hour of the operational day (07:00 to 07:00): volume measured at origin,
 * volume received at destination, receiving tank, its level, temperature and
 * API gravity. Everything else on a row is calculated.
 *
 * Pure functions only: parsing, formatting, cell warnings, calculated columns
 * and the deterministic rows the demo opens with.
 */

import type { PipelineWorld, Tank } from "@/ops/lib/domain"
import { parseDecimalInput, parseVolumeInput } from "@/ops/lib/capture/preview"
import { addHoursIso, hourStartIso } from "@/ops/lib/clock"

// ============================================================================
// TYPES
// ============================================================================

/** The six values an operator enters for one hour. */
export interface HourlyControlInput {
	/** ISO 8601 start of the hour the row belongs to. */
	hourIso: string
	/** Volume measured at origin during the hour (m³). */
	originM3: number
	/** Volume received at destination during the hour (m³). */
	destinationM3: number
	/** Receiving tank. */
	tankId: string
	/** Gauged level of the receiving tank (mm). */
	levelMm: number
	temperatureF: number
	apiGravity: number
}

/** Numeric cells of a row, in keyboard order. The tank cell sits between them. */
export const HourlyField = {
	ORIGIN: "originM3",
	DESTINATION: "destinationM3",
	TANK: "tankId",
	LEVEL: "levelMm",
	TEMPERATURE: "temperatureF",
	API: "apiGravity",
} as const
export type HourlyField = (typeof HourlyField)[keyof typeof HourlyField]

/** Cells in the order Tab walks them. */
export const HOURLY_FIELDS: readonly HourlyField[] = [
	HourlyField.ORIGIN,
	HourlyField.DESTINATION,
	HourlyField.TANK,
	HourlyField.LEVEL,
	HourlyField.TEMPERATURE,
	HourlyField.API,
]

export type NumericHourlyField = Exclude<HourlyField, typeof HourlyField.TANK>

/** What the operator is typing: every cell as text, the tank as an id. */
export type HourlyDraft = Record<HourlyField, string>

/** Calculated columns of one row; null while the cells they depend on are empty. */
export interface HourlyCalculated {
	/** Destination minus origin for the hour (m³). */
	hourDiffM3: number | null
	/** Running sum of the hour differences since 07:00 (m³). */
	accumulatedDiffM3: number | null
	/** Volume of the receiving tank at the gauged level (m³). */
	tankVolumeM3: number | null
}

/** What the calculated columns need from a row; cells still empty are null. */
export interface HourlyCalcSource {
	hourIso: string
	originM3: number | null
	destinationM3: number | null
	tankId: string
	levelMm: number | null
}

export const HOURS_PER_DAY = 24
/** The operational day runs from 07:00 to 07:00. */
export const OPERATIONAL_DAY_START_HOUR = 7

/** Above this the hourly volume is out of the line's usual range (warning). */
export const HOURLY_VOLUME_MAX_M3 = 900
export const TEMPERATURE_RANGE_F = { min: 40, max: 120 } as const
export const API_RANGE = { min: 15, max: 45 } as const

// ============================================================================
// OPERATIONAL DAY
// ============================================================================

/** 07:00 of the operational day that contains the instant. */
export function operationalDayStart(iso: string): string {
	const sevenToday = `${iso.slice(0, 10)}T${String(OPERATIONAL_DAY_START_HOUR).padStart(2, "0")}:00:00.000Z`
	return Date.parse(iso) >= Date.parse(sevenToday) ? sevenToday : addHoursIso(sevenToday, -24)
}

/** The 24 hour starts of the operational day, 07:00 first. */
export function operationalDayHours(dayStartIso: string): string[] {
	return Array.from({ length: HOURS_PER_DAY }, (_, index) => addHoursIso(dayStartIso, index))
}

/** Hours of the operational day that have already started, the one in course included. */
export function elapsedHours(nowIso: string): string[] {
	const current = hourStartIso(nowIso)
	return operationalDayHours(operationalDayStart(nowIso)).filter(
		(hour) => Date.parse(hour) <= Date.parse(current)
	)
}

// ============================================================================
// LEVEL ↔ VOLUME
// ============================================================================

/**
 * Volume at a gauged level. The demo has no strapping tables, so the tank is
 * treated as a plain cylinder: volume grows linearly with the level.
 */
export function levelMmToM3(tank: Tank, levelMm: number): number {
	return (levelMm / tank.heightMm) * tank.capacityM3
}

/** Level that corresponds to a volume (inverse of levelMmToM3). */
export function levelM3ToMm(tank: Tank, volumeM3: number): number {
	return (volumeM3 / tank.capacityM3) * tank.heightMm
}

// ============================================================================
// PARSING AND FORMATTING
// ============================================================================

const FRACTION_DIGITS: Record<NumericHourlyField, number> = {
	originM3: 1,
	destinationM3: 1,
	levelMm: 0,
	temperatureF: 1,
	apiGravity: 1,
}

/**
 * Parse one numeric cell. Returns null for anything that is not a
 * non-negative number in the es-CL format ("1.234,5"); the grid does not
 * accept such a value.
 */
export function parseHourlyCell(field: NumericHourlyField, raw: string): number | null {
	const text = raw.trim()
	if (!/^\d[\d.,]*$/.test(text)) return null
	const value =
		field === HourlyField.TEMPERATURE || field === HourlyField.API
			? parseDecimalInput(text)
			: parseVolumeInput(text)
	return value === null || value < 0 ? null : value
}

/** "1.234,5": thousands with a point, decimals with a comma. */
export function formatHourlyCell(field: NumericHourlyField, value: number): string {
	return value.toLocaleString("es-CL", {
		maximumFractionDigits: FRACTION_DIGITS[field],
		useGrouping: "always",
	})
}

export function emptyDraft(tankId = ""): HourlyDraft {
	return {
		originM3: "",
		destinationM3: "",
		tankId,
		levelMm: "",
		temperatureF: "",
		apiGravity: "",
	}
}

export function draftFromInput(input: HourlyControlInput): HourlyDraft {
	return {
		originM3: formatHourlyCell(HourlyField.ORIGIN, input.originM3),
		destinationM3: formatHourlyCell(HourlyField.DESTINATION, input.destinationM3),
		tankId: input.tankId,
		levelMm: formatHourlyCell(HourlyField.LEVEL, input.levelMm),
		temperatureF: formatHourlyCell(HourlyField.TEMPERATURE, input.temperatureF),
		apiGravity: formatHourlyCell(HourlyField.API, input.apiGravity),
	}
}

/** The row as numbers, or null while any cell is empty or unparseable. */
export function inputFromDraft(hourIso: string, draft: HourlyDraft): HourlyControlInput | null {
	const originM3 = parseHourlyCell(HourlyField.ORIGIN, draft.originM3)
	const destinationM3 = parseHourlyCell(HourlyField.DESTINATION, draft.destinationM3)
	const levelMm = parseHourlyCell(HourlyField.LEVEL, draft.levelMm)
	const temperatureF = parseHourlyCell(HourlyField.TEMPERATURE, draft.temperatureF)
	const apiGravity = parseHourlyCell(HourlyField.API, draft.apiGravity)
	if (
		originM3 === null ||
		destinationM3 === null ||
		levelMm === null ||
		temperatureF === null ||
		apiGravity === null ||
		draft.tankId === ""
	) {
		return null
	}
	return {
		hourIso,
		originM3,
		destinationM3,
		tankId: draft.tankId,
		levelMm,
		temperatureF,
		apiGravity,
	}
}

export function sameHourlyValues(a: HourlyControlInput, b: HourlyControlInput): boolean {
	return (
		a.originM3 === b.originM3 &&
		a.destinationM3 === b.destinationM3 &&
		a.tankId === b.tankId &&
		a.levelMm === b.levelMm &&
		a.temperatureF === b.temperatureF &&
		a.apiGravity === b.apiGravity
	)
}

// ============================================================================
// CELL WARNINGS — unusual values are flagged, never refused
// ============================================================================

function formatWhole(value: number): string {
	return value.toLocaleString("es-CL", { maximumFractionDigits: 0, useGrouping: "always" })
}

/**
 * Short explanation of why a value looks wrong, or null when it looks fine.
 * A warning never prevents saving: out of range, or identical to the hour
 * before for a measurement that should move every hour.
 */
export function hourlyCellWarning(
	field: NumericHourlyField,
	value: number,
	tank: Tank | undefined,
	previous: HourlyControlInput | undefined
): string | null {
	switch (field) {
		case HourlyField.ORIGIN:
		case HourlyField.DESTINATION:
			if (value > HOURLY_VOLUME_MAX_M3) {
				return `Sobre lo habitual: máximo ${formatWhole(HOURLY_VOLUME_MAX_M3)} m³ por hora.`
			}
			if (previous && value > 0 && value === previous[field]) {
				return "Igual a la hora anterior: revise la lectura."
			}
			return null
		case HourlyField.LEVEL:
			if (tank && value > tank.heightMm) {
				return `Sobre la altura del estanque: ${formatWhole(tank.heightMm)} mm.`
			}
			if (previous && previous.tankId === tank?.id && value === previous.levelMm) {
				return "Igual a la hora anterior: revise la lectura."
			}
			return null
		case HourlyField.TEMPERATURE:
			return value < TEMPERATURE_RANGE_F.min || value > TEMPERATURE_RANGE_F.max
				? `Fuera de rango: entre ${TEMPERATURE_RANGE_F.min} y ${TEMPERATURE_RANGE_F.max} °F.`
				: null
		case HourlyField.API:
			return value < API_RANGE.min || value > API_RANGE.max
				? `Fuera de rango: entre ${API_RANGE.min} y ${API_RANGE.max} °API.`
				: null
	}
}

const NUMERIC_FIELDS: readonly NumericHourlyField[] = [
	HourlyField.ORIGIN,
	HourlyField.DESTINATION,
	HourlyField.LEVEL,
	HourlyField.TEMPERATURE,
	HourlyField.API,
]

/** Warnings of a whole row, by cell. */
export function hourlyRowWarnings(
	input: HourlyControlInput,
	tank: Tank | undefined,
	previous: HourlyControlInput | undefined
): Partial<Record<NumericHourlyField, string>> {
	const warnings: Partial<Record<NumericHourlyField, string>> = {}
	for (const field of NUMERIC_FIELDS) {
		const warning = hourlyCellWarning(field, input[field], tank, previous)
		if (warning) warnings[field] = warning
	}
	return warnings
}

// ============================================================================
// CALCULATED COLUMNS
// ============================================================================

/**
 * Calculated columns for every row given, keyed by hourIso. `rows` may come
 * in any order and half filled: the running difference follows the clock and
 * skips the hours whose volumes are not both in yet.
 */
export function calculateHourly(
	rows: readonly HourlyCalcSource[],
	tanks: readonly Tank[]
): Map<string, HourlyCalculated> {
	const ordered = [...rows].sort((a, b) => Date.parse(a.hourIso) - Date.parse(b.hourIso))
	const result = new Map<string, HourlyCalculated>()
	let accumulated = 0
	for (const row of ordered) {
		const hourDiffM3 =
			row.originM3 !== null && row.destinationM3 !== null ? row.destinationM3 - row.originM3 : null
		if (hourDiffM3 !== null) accumulated += hourDiffM3
		const tank = tanks.find((candidate) => candidate.id === row.tankId)
		result.set(row.hourIso, {
			hourDiffM3,
			accumulatedDiffM3: hourDiffM3 === null ? null : accumulated,
			tankVolumeM3: tank && row.levelMm !== null ? levelMmToM3(tank, row.levelMm) : null,
		})
	}
	return result
}

// ============================================================================
// DEMO ROWS — what the sheet already holds when the demo opens at 18:00
// ============================================================================

/** Tank that receives the line at the terminal in the demo. */
export const DEMO_RECEIVING_TANK_TAG = "TK-E201"

/** Hour of the demo day left blank on purpose, so "Horas atrasadas" has something to show. */
export const DEMO_MISSING_HOUR = 16

const DEMO_FIRST_HOUR = OPERATIONAL_DAY_START_HOUR
const DEMO_LAST_HOUR = 17

/** Volume received per hour, 07:00 first (m³). */
const DEMO_DESTINATION_M3 = [512, 524, 518, 530, 521, 515, 527, 519, 523, 522, 526]
/** Destination minus origin per hour (m³): the measurement difference of the hour. */
const DEMO_HOUR_DIFF_M3 = [-2, 1, 3, -1, 2, -3, 1, 0, 2, 1, -1]
const DEMO_TEMPERATURE_F = [59.6, 59.8, 60.1, 60.4, 60.7, 60.9, 61, 60.8, 60.5, 60.3, 60.2]

export function demoReceivingTank(world: PipelineWorld): Tank | undefined {
	return world.tanks.find((tank) => tank.tag === DEMO_RECEIVING_TANK_TAG) ?? world.tanks[0]
}

/**
 * Rows of the demo day from 07:00 to 17:00, minus the missing hour. Levels
 * walk back from the tank's current stock, so the 18:00 reading the visitor
 * enters lands on the level the rest of the demo already shows.
 */
export function demoHourlyRows(world: PipelineWorld, demoDate: string): HourlyControlInput[] {
	const tank = demoReceivingTank(world)
	if (!tank) return []

	const count = DEMO_LAST_HOUR - DEMO_FIRST_HOUR + 1
	// Stock at the end of each hour: the hour in course (18:00) will receive about one more hour.
	const volumes = new Array<number>(count)
	let volume = tank.currentLevelM3 - DEMO_DESTINATION_M3[count - 1]
	for (let index = count - 1; index >= 0; index--) {
		volumes[index] = volume
		volume -= DEMO_DESTINATION_M3[index]
	}

	const rows: HourlyControlInput[] = []
	for (let index = 0; index < count; index++) {
		const hour = DEMO_FIRST_HOUR + index
		if (hour === DEMO_MISSING_HOUR) continue
		rows.push({
			hourIso: `${demoDate}T${String(hour).padStart(2, "0")}:00:00.000Z`,
			originM3: DEMO_DESTINATION_M3[index] - DEMO_HOUR_DIFF_M3[index],
			destinationM3: DEMO_DESTINATION_M3[index],
			tankId: tank.id,
			levelMm: Math.round(levelM3ToMm(tank, volumes[index])),
			temperatureF: DEMO_TEMPERATURE_F[index],
			apiGravity: tank.apiGravity,
		})
	}
	return rows
}
