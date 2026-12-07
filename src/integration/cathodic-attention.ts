/**
 * Cathodic protection ↔ patrol bridge.
 *
 * A low cathodic protection reading at a PK is a point of attention for the
 * patrol checkpoint nearest to it. The patrol half (src/lib) and the
 * operations half (src/ops) never import each other; this module is the one
 * place where the join is made, by KP. Pure functions, no store access.
 *
 * Rules:
 * - Only the LATEST reading of each measurement point counts.
 * - "Low" means WARNING or CRITICAL; a WARNING caused by overprotection
 *   (potential at or below the overprotection limit) is not low protection.
 * - Checkpoints without a KP in their code (asset tags) never match.
 */

import type { Checkpoint } from "@/lib/domain/types"
import { AlertLevel, CATHODIC_OVERPROTECT, type CathodicReading } from "@/ops/lib/domain"
import { pointKey } from "@/ops/lib/integrity/selectors"
import { checkpointKp } from "./places"

/** Default distance (km) within which a reading and a checkpoint are "at the same place". */
export const ATTENTION_TOLERANCE_KM = 3

export interface CathodicAttentionPoint {
	/** Composite point key "km:segmentId" (also the ?focus= value on /proteccion-catodica). */
	pointKey: string
	km: number
	level: typeof AlertLevel.WARNING | typeof AlertLevel.CRITICAL
	potentialV: number
	takenAt: string
}

/** One entry per measurement point whose latest reading is low (WARNING or CRITICAL). */
export function cathodicAttentionPoints(
	readings: readonly CathodicReading[]
): CathodicAttentionPoint[] {
	const latest = new Map<string, CathodicReading>()
	for (const reading of readings) {
		const key = pointKey(reading.km, reading.segmentId)
		const current = latest.get(key)
		if (!current || reading.takenAt > current.takenAt) latest.set(key, reading)
	}

	const points: CathodicAttentionPoint[] = []
	for (const [key, reading] of latest) {
		if (reading.level !== AlertLevel.WARNING && reading.level !== AlertLevel.CRITICAL) continue
		if (reading.potentialV <= CATHODIC_OVERPROTECT) continue
		points.push({
			pointKey: key,
			km: reading.km,
			level: reading.level,
			potentialV: reading.potentialV,
			takenAt: reading.takenAt,
		})
	}
	return points.sort((a, b) => a.km - b.km)
}

/** The worst low point near a checkpoint (CRITICAL over WARNING, then closest), or null. */
export function attentionForCheckpoint(
	checkpoint: Pick<Checkpoint, "code">,
	points: readonly CathodicAttentionPoint[],
	toleranceKm = ATTENTION_TOLERANCE_KM
): CathodicAttentionPoint | null {
	const kp = checkpointKp(checkpoint)
	if (kp === null) return null

	let best: CathodicAttentionPoint | null = null
	for (const point of points) {
		const distance = Math.abs(point.km - kp)
		if (distance > toleranceKm) continue
		if (!best) {
			best = point
			continue
		}
		const rank = (p: CathodicAttentionPoint) => (p.level === AlertLevel.CRITICAL ? 0 : 1)
		const better =
			rank(point) < rank(best) || (rank(point) === rank(best) && distance < Math.abs(best.km - kp))
		if (better) best = point
	}
	return best
}

/** The closest milestone checkpoint to a KP within tolerance, or null. */
export function nearestCheckpointForKm<C extends Pick<Checkpoint, "code">>(
	km: number,
	checkpoints: readonly C[],
	toleranceKm = ATTENTION_TOLERANCE_KM
): C | null {
	let best: C | null = null
	let bestDistance = Infinity
	for (const checkpoint of checkpoints) {
		const kp = checkpointKp(checkpoint)
		if (kp === null) continue
		const distance = Math.abs(kp - km)
		if (distance <= toleranceKm && distance < bestDistance) {
			best = checkpoint
			bestDistance = distance
		}
	}
	return best
}
