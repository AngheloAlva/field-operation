/**
 * Pure helpers for the simulated field flow (§6.4). No I/O, no randomness:
 * device readings are deterministic functions of the stop order, and the
 * verdict is always produced by the existing engine (`deriveVerdict`) — the
 * simulation never self-assigns evidence quality.
 */
import { haversineMeters, impliedSpeedKmh, type TimedGeoPoint } from "@/lib/domain/geo"
import type { ScanMethod, Verdict } from "@/lib/domain/types"
import { deriveVerdict } from "@/lib/domain/verdict"

/** Upload lag applied when a check-in syncs immediately (online capture). */
export const SIM_UPLOAD_LAG_MS = 15_000

const METERS_PER_DEG_LAT = 111_320
/** Golden angle, so consecutive stops scatter around the checkpoint. */
const ANGLE_STEP_RAD = 2.399963

export interface SimulatedReading {
	deviceLat: number
	deviceLng: number
	accuracyM: number
}

/**
 * Deterministic GPS fix near a checkpoint: a few meters off the exact
 * coordinate (always inside the geofence) with a realistic accuracy, both
 * derived only from the stop order.
 */
export function simulatedReading(
	checkpoint: { latitude: number; longitude: number; radiusM: number },
	order: number
): SimulatedReading {
	const offsetM = Math.min(5 + ((order * 13) % 17), checkpoint.radiusM - 5)
	const angle = order * ANGLE_STEP_RAD
	const deviceLat = checkpoint.latitude + (offsetM * Math.cos(angle)) / METERS_PER_DEG_LAT
	const deviceLng =
		checkpoint.longitude +
		(offsetM * Math.sin(angle)) /
			(METERS_PER_DEG_LAT * Math.cos((checkpoint.latitude * Math.PI) / 180))
	return { deviceLat, deviceLng, accuracyM: 6 + ((order * 7) % 14) }
}

export interface FieldCheckInInput {
	checkpoint: { latitude: number; longitude: number; radiusM: number }
	method: ScanMethod
	reading: SimulatedReading
	/** ISO capture time on the device. */
	scannedAt: string
	/** Device position and time of the previous check-in, if any. */
	previous: TimedGeoPoint | null
	/** Cellular connectivity at capture time. */
	online: boolean
}

export interface FieldCheckInEvaluation {
	distanceM: number
	impliedSpeedKmh: number | null
	verdict: Verdict
	/** Immediate upload when online; null = queued for deferred sync. */
	syncedAt: string | null
}

/**
 * Evaluates a simulated scan exactly as the server would: distance against
 * the geofence, implied speed against the previous point, verdict from the
 * engine, and the sync outcome given current connectivity.
 */
export function evaluateFieldCheckIn(input: FieldCheckInInput): FieldCheckInEvaluation {
	const device = { lat: input.reading.deviceLat, lng: input.reading.deviceLng }
	const distanceM = haversineMeters(device, {
		lat: input.checkpoint.latitude,
		lng: input.checkpoint.longitude,
	})
	const speed = input.previous
		? impliedSpeedKmh(input.previous, { ...device, at: input.scannedAt })
		: null
	const verdict = deriveVerdict({
		method: input.method,
		deviceLat: device.lat,
		deviceLng: device.lng,
		accuracyM: input.reading.accuracyM,
		distanceM,
		radiusM: input.checkpoint.radiusM,
		mockLocation: false,
		impliedSpeedKmh: speed,
	})
	return {
		distanceM,
		impliedSpeedKmh: speed,
		verdict,
		syncedAt: input.online
			? new Date(Date.parse(input.scannedAt) + SIM_UPLOAD_LAG_MS).toISOString()
			: null,
	}
}

/**
 * Releases the deferred queue when connectivity returns: every pending
 * check-in gets the flush time as `syncedAt` (never earlier than its own
 * capture). Already-synced entries are returned untouched; the input is
 * never mutated.
 */
export function flushSyncQueue<T extends { scannedAt: string; syncedAt: string | null }>(
	checkIns: readonly T[],
	syncedAt: string
): T[] {
	return checkIns.map((checkIn) => {
		if (checkIn.syncedAt !== null) return checkIn
		const at = syncedAt >= checkIn.scannedAt ? syncedAt : checkIn.scannedAt
		return { ...checkIn, syncedAt: at }
	})
}
