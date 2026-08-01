import type { ScanMethod, Verdict } from "@/lib/domain/types"

/**
 * Maximum plausible speed between two consecutive check-ins, in km/h.
 * The corridor runs on secondary and mountain gravel roads; anything above
 * this threshold cannot be an actual patrol movement.
 */
export const PLAUSIBLE_SPEED_KMH = 120

/** GPS readings with a worse declared accuracy do not constitute evidence. */
export const MAX_ACCEPTABLE_ACCURACY_M = 100

export interface VerdictInput {
	method: ScanMethod
	deviceLat: number | null
	deviceLng: number | null
	accuracyM: number | null
	/** Distance to the checkpoint, in meters (null when GPS is unavailable). */
	distanceM: number | null
	/** Geofence tolerance of the checkpoint, in meters. */
	radiusM: number
	mockLocation: boolean
	/** Implied speed since the previous check-in (null for the first one). */
	impliedSpeedKmh: number | null
}

/**
 * §5 verdict derivation rule. Order matters:
 *
 *   1. mockLocation                          → SUSPECT
 *   2. distanceM > radiusM                   → SUSPECT
 *   3. implied speed > plausible threshold   → SUSPECT
 *   4. method MANUAL                         → MANUAL
 *   5. null deviceLat or accuracyM > 100     → WEAK
 *   6. method QR                             → WEAK
 *   7. otherwise                             → VERIFIED
 */
export function deriveVerdict(input: VerdictInput): Verdict {
	if (input.mockLocation) return "SUSPECT"
	if (input.distanceM !== null && input.distanceM > input.radiusM) return "SUSPECT"
	if (input.impliedSpeedKmh !== null && input.impliedSpeedKmh > PLAUSIBLE_SPEED_KMH) {
		return "SUSPECT"
	}
	if (input.method === "MANUAL") return "MANUAL"
	if (
		input.deviceLat === null ||
		(input.accuracyM !== null && input.accuracyM > MAX_ACCEPTABLE_ACCURACY_M)
	) {
		return "WEAK"
	}
	if (input.method === "QR") return "WEAK"
	return "VERIFIED"
}
