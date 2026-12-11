/**
 * Formatting for the daily report: Chilean Spanish, thousands with a point,
 * decimals with a comma, 24-hour clock. Dates read the UTC parts, like the
 * rest of the demo.
 */

import { formatDay, formatLongDate, formatTime } from "@/lib/labels"

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]

function formatter(digits: number, signed: boolean): Intl.NumberFormat {
	return new Intl.NumberFormat("es-CL", {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
		useGrouping: "always",
		signDisplay: signed ? "exceptZero" : "auto",
	})
}

/** "12.339" / "0,09". */
export function formatNumber(value: number, digits = 0): string {
	return formatter(digits, false).format(value)
}

/** "+74" / "-11" / "0": a change, with its sign. */
export function formatSigned(value: number, digits = 0): string {
	return formatter(digits, true).format(value)
}

export function formatM3(value: number): string {
	return `${formatNumber(value)} m³`
}

export function formatPct(value: number, digits = 1): string {
	return `${formatNumber(value, digits)} %`
}

export function formatMm(value: number): string {
	return `${formatNumber(value)} mm`
}

export function formatTempF(value: number): string {
	return `${formatNumber(value, 1)} °F`
}

export function formatHours(value: number): string {
	return `${formatNumber(value, 1)} h`
}

/** "5 h 20 min", "8 h" or "45 min". */
export function formatDuration(minutes: number): string {
	const total = Math.round(minutes)
	const hours = Math.floor(total / 60)
	const rest = total % 60
	if (hours === 0) return `${rest} min`
	return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

/** "viernes 31 de julio de 2026" from an ISO date. */
export function formatFullDate(iso: string): string {
	return `${WEEKDAYS[new Date(`${iso.slice(0, 10)}T00:00:00.000Z`).getUTCDay()]} ${formatLongDate(iso)}`
}

/** "viernes 31 jul" from an ISO date or datetime. */
export function formatWeekday(iso: string): string {
	const weekday = WEEKDAYS[new Date(`${iso.slice(0, 10)}T00:00:00.000Z`).getUTCDay()]
	return `${weekday} ${formatDay(iso)}`
}

/** "30 jul 07:00". */
export function formatStamp(iso: string): string {
	return `${formatDay(iso)} ${formatTime(iso)}`
}

/** "30 jul 07:00 a 31 jul 07:00". */
export function formatPeriod(startIso: string, endIso: string): string {
	return `${formatStamp(startIso)} a ${formatStamp(endIso)}`
}

export { formatDay, formatTime }
