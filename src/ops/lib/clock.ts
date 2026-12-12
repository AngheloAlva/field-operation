/**
 * Demo clock.
 *
 * The demo has a fixed "today" (DEMO_TODAY) and opens at 18:00, the reference
 * instant of the dataset. From there the clock advances with the real time
 * elapsed since it was first read, so "the hour in course" stays alive during
 * a presentation while every visit still starts from the same instant.
 *
 * ISO strings follow the repo convention: the `Z` time IS the plant's local
 * wall clock. Nothing here is ever shown as UTC.
 */

import { DEMO_TODAY } from "@/lib/seed/random"

/** Instant the demo opens at. */
export const DEMO_START_ISO = `${DEMO_TODAY}T18:00:00.000Z`

const DEMO_START_MS = Date.parse(DEMO_START_ISO)

/** Real instant of the first read; null until then. */
let origin: number | null = null

/** Current demo instant, epoch ms. */
export function demoNowMs(): number {
	if (origin === null) origin = Date.now()
	return DEMO_START_MS + (Date.now() - origin)
}

/** Current demo instant, ISO 8601. */
export function demoNowIso(): string {
	return new Date(demoNowMs()).toISOString()
}

/** Puts the clock back at DEMO_START_ISO (tests). */
export function resetDemoClock(): void {
	origin = null
}

/** "2026-07-31T18:00:00.000Z" → "2026-07-31T18:00": the value of a datetime-local input. */
export function toLocalInputValue(iso: string): string {
	return iso.slice(0, 16)
}

/** Value of a datetime-local input → ISO string; null when it is not a valid instant. */
export function fromLocalInputValue(value: string): string | null {
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null
	const iso = `${value}:00.000Z`
	return Number.isNaN(Date.parse(iso)) ? null : iso
}

/** Start of the clock hour that contains the instant. */
export function hourStartIso(iso: string): string {
	return `${iso.slice(0, 13)}:00:00.000Z`
}

/** Adds whole hours to an ISO instant. */
export function addHoursIso(iso: string, hours: number): string {
	return new Date(Date.parse(iso) + hours * 3_600_000).toISOString()
}
