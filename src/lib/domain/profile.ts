/**
 * Elevation profile of a corridor stretch (PROJECT.md §8.4).
 *
 * The 2,100 m descent is not decoration: the profile shows what no top-down
 * map can — the no-signal high segment and why the system must work offline.
 * Pure functions over milestone lists; the corridor itself stays configuration
 * (seed), never code.
 */

export interface ElevationMilestone {
	kp: number
	elevation: number
}

export interface ProfilePoint {
	kp: number
	elevation: number
}

/**
 * Piecewise-linear elevation at a KP over the milestone list (sorted by kp,
 * non-empty), clamped to the first/last milestone outside the range. Whole
 * meters: sub-meter precision would be fictional for seed data.
 */
export function interpolateElevation(milestones: ElevationMilestone[], kp: number): number {
	const first = milestones[0]
	const last = milestones[milestones.length - 1]
	if (kp <= first.kp) return first.elevation
	if (kp >= last.kp) return last.elevation
	for (let i = 0; i < milestones.length - 1; i++) {
		const a = milestones[i]
		const b = milestones[i + 1]
		if (kp >= a.kp && kp <= b.kp) {
			const t = (kp - a.kp) / (b.kp - a.kp)
			return Math.round(a.elevation + t * (b.elevation - a.elevation))
		}
	}
	return last.elevation
}

/** KP encoded in a patrol checkpoint code («CP-052» → 52); null otherwise. */
export function kpFromCheckpointCode(code: string): number | null {
	const match = /^CP-(\d{3})$/.exec(code)
	return match ? Number(match[1]) : null
}

/**
 * Samples the profile every `stepKm` from `fromKp` to `toKp` (both inclusive),
 * plus every milestone kp inside the range so peaks and inflections are never
 * cut by the sampling grid. Sorted ascending, deduplicated; empty when the
 * range is inverted.
 */
export function sampleElevationProfile(
	milestones: ElevationMilestone[],
	{ fromKp, toKp, stepKm = 1 }: { fromKp: number; toKp: number; stepKm?: number }
): ProfilePoint[] {
	if (fromKp > toKp) return []
	const kps = new Set<number>()
	for (let kp = fromKp; kp < toKp; kp += stepKm) kps.add(kp)
	kps.add(toKp)
	for (const m of milestones) {
		if (m.kp > fromKp && m.kp < toKp) kps.add(m.kp)
	}
	return [...kps]
		.sort((a, b) => a - b)
		.map((kp) => ({ kp, elevation: interpolateElevation(milestones, kp) }))
}
