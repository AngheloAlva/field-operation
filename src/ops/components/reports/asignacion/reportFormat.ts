/**
 * Spanish (es-CL) formatters and shared pieces for the custody-based reports
 * (Asignación, Diferencias de custodia). One place for number formats, month
 * labels, the default month and the tolerance-band tones.
 */

import { DEMO_TODAY } from "@/lib/seed/random"
import type { ComplianceBand } from "@/ops/lib/volumetrics/compliance"

const LOCALE = "es-CL"

export const M3_FORMAT = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 })
export const PCT_FORMAT = new Intl.NumberFormat(LOCALE, {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2,
})
export const SHARE_FORMAT = new Intl.NumberFormat(LOCALE, {
	minimumFractionDigits: 1,
	maximumFractionDigits: 1,
})
export const TOL_FORMAT = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1 })

/** Month the reports open on: the demo date's month. */
export const REFERENCE_MONTH = DEMO_TODAY.slice(0, 7)

/** Month to show: the visitor's pick, else the reference month, else the latest. */
export function resolveMonth(selected: string | null, months: string[]): string | null {
	if (selected) return selected
	if (months.includes(REFERENCE_MONTH)) return REFERENCE_MONTH
	return months[0] ?? null
}

/** "2026-07" → "julio de 2026". */
export function monthLabel(month: string): string {
	return new Date(`${month}-15T12:00:00Z`).toLocaleDateString(LOCALE, {
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	})
}

/** Text tone per custody tolerance band (state color only). */
export const BAND_TEXT: Record<ComplianceBand, string> = {
	ok: "text-ops-ok",
	warning: "text-ops-warning",
	critical: "text-ops-critical",
}

/** Spanish name of each tolerance band, so state never relies on color alone. */
export const BAND_LABEL: Record<ComplianceBand, string> = {
	ok: "Dentro de tolerancia",
	warning: "Advertencia",
	critical: "Crítico",
}
