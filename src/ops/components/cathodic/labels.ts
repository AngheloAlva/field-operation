/**
 * Spanish (es-CL) display labels and formatters for the Protección catódica
 * module. One place for every enum → text mapping and every number/date
 * format, so raw values (OK, WARNING, CRITICAL, ↘) never reach the UI.
 */

import { AlertLevel, CATHODIC_OVERPROTECT } from "@/ops/lib/domain"
import { TrendFlag } from "@/ops/lib/integrity/selectors"

export const LOCALE = "es-CL"

/** Level of a cathodic point, as shown to the visitor. */
export const LEVEL_LABELS: Record<string, string> = {
	[AlertLevel.OK]: "Protegido",
	[AlertLevel.WARNING]: "En advertencia",
	[AlertLevel.CRITICAL]: "Sin protección",
}

/** Name of the zone a potential falls in (axis bands of the map). */
export const BAND_LABELS = {
	critical: "Sin protección",
	marginal: "Marginal",
	protected: "Protegido",
	overprotected: "Sobreprotección",
} as const

/** Trend flag computed by the integrity selectors → Spanish text. */
export const TREND_LABELS: Record<string, string> = {
	[TrendFlag.DEGRADING]: "Se degrada",
	[TrendFlag.NEUTRAL]: "Sin alerta",
}

/**
 * Label for a level. A WARNING caused by overprotection (potential at or below
 * -1,20 V) says so instead of calling the point "en advertencia".
 */
export function levelLabel(level: string, potentialV?: number): string {
	if (
		level === AlertLevel.WARNING &&
		potentialV !== undefined &&
		potentialV <= CATHODIC_OVERPROTECT
	) {
		return BAND_LABELS.overprotected
	}
	return LEVEL_LABELS[level] ?? level
}

export function trendLabel(flag: string): string {
	return TREND_LABELS[flag] ?? flag
}

/** "-0,904 V" — potential in volts, comma decimal. */
export function formatPotential(volts: number, digits = 3): string {
	return `${volts.toLocaleString(LOCALE, {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
	})} V`
}

/** "34,1" — pipeline kilometer with one decimal. */
export function formatKm(km: number): string {
	return km.toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

/** "31-07-2026" from an ISO date or timestamp (read as UTC, no real clock). */
export function formatDate(iso: string): string {
	const date = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso)
	return date.toLocaleDateString(LOCALE, {
		day: "2-digit",
		month: "2-digit",
		year: "numeric",
		timeZone: "UTC",
	})
}

/** "5 jul" for chart ticks. */
export function formatShortDate(epochMs: number): string {
	return new Date(epochMs).toLocaleDateString(LOCALE, {
		day: "numeric",
		month: "short",
		timeZone: "UTC",
	})
}

/** "86 %" */
export function formatPercent(ratio: number): string {
	return `${Math.round(ratio * 100).toLocaleString(LOCALE)} %`
}
