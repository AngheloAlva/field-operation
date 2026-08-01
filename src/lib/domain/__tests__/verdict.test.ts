import { describe, expect, it } from "vitest"

import type { VerdictInput } from "@/lib/domain/verdict"
import { deriveVerdict, PLAUSIBLE_SPEED_KMH } from "@/lib/domain/verdict"

/** Clean NFC check-in: every rule passes, expected VERIFIED. */
const clean: VerdictInput = {
	method: "NFC",
	deviceLat: -34.18,
	deviceLng: -69.9,
	accuracyM: 8,
	distanceM: 12,
	radiusM: 50,
	mockLocation: false,
	impliedSpeedKmh: 38,
}

describe("deriveVerdict — §5 derivation rule, in order", () => {
	it("returns VERIFIED for a clean NFC check-in", () => {
		expect(deriveVerdict(clean)).toBe("VERIFIED")
	})

	// 1. mockLocation → SUSPECT
	it("returns SUSPECT when mock location is reported", () => {
		expect(deriveVerdict({ ...clean, mockLocation: true })).toBe("SUSPECT")
	})

	it("mock location wins over MANUAL method (rule order)", () => {
		expect(deriveVerdict({ ...clean, mockLocation: true, method: "MANUAL" })).toBe("SUSPECT")
	})

	// 2. distanceM > radiusM → SUSPECT
	it("returns SUSPECT when outside the geofence", () => {
		expect(deriveVerdict({ ...clean, distanceM: 51 })).toBe("SUSPECT")
	})

	it("distance exactly at the radius is still inside the geofence", () => {
		expect(deriveVerdict({ ...clean, distanceM: 50 })).toBe("VERIFIED")
	})

	it("skips the geofence rule when distance is unknown", () => {
		expect(deriveVerdict({ ...clean, distanceM: null })).toBe("VERIFIED")
	})

	it("out of geofence wins over MANUAL method (rule order)", () => {
		expect(deriveVerdict({ ...clean, distanceM: 500, method: "MANUAL" })).toBe("SUSPECT")
	})

	// 3. implied speed above plausible threshold → SUSPECT
	it("returns SUSPECT when implied speed is implausible", () => {
		expect(deriveVerdict({ ...clean, impliedSpeedKmh: 260 })).toBe("SUSPECT")
	})

	it("speed exactly at the threshold is still plausible", () => {
		expect(deriveVerdict({ ...clean, impliedSpeedKmh: PLAUSIBLE_SPEED_KMH })).toBe("VERIFIED")
	})

	it("skips the speed rule when no previous check-in exists", () => {
		expect(deriveVerdict({ ...clean, impliedSpeedKmh: null })).toBe("VERIFIED")
	})

	it("implausible speed wins over MANUAL method (rule order)", () => {
		expect(deriveVerdict({ ...clean, impliedSpeedKmh: 300, method: "MANUAL" })).toBe("SUSPECT")
	})

	// 4. method MANUAL → MANUAL
	it("returns MANUAL for a supervisor override with clean signals", () => {
		expect(deriveVerdict({ ...clean, method: "MANUAL" })).toBe("MANUAL")
	})

	it("MANUAL wins over missing GPS (rule order)", () => {
		expect(
			deriveVerdict({
				...clean,
				method: "MANUAL",
				deviceLat: null,
				deviceLng: null,
				distanceM: null,
			})
		).toBe("MANUAL")
	})

	// 5. null deviceLat or accuracyM > 100 → WEAK
	it("returns WEAK when the device location is missing", () => {
		expect(
			deriveVerdict({
				...clean,
				deviceLat: null,
				deviceLng: null,
				distanceM: null,
				accuracyM: null,
			})
		).toBe("WEAK")
	})

	it("returns WEAK when GPS accuracy is worse than 100 m", () => {
		expect(deriveVerdict({ ...clean, accuracyM: 101 })).toBe("WEAK")
	})

	it("accuracy exactly at 100 m is still acceptable", () => {
		expect(deriveVerdict({ ...clean, accuracyM: 100 })).toBe("VERIFIED")
	})

	it("unknown accuracy with a valid coordinate is not penalized", () => {
		expect(deriveVerdict({ ...clean, accuracyM: null })).toBe("VERIFIED")
	})

	// 6. method QR → WEAK
	it("returns WEAK for a QR scan even with clean signals", () => {
		expect(deriveVerdict({ ...clean, method: "QR" })).toBe("WEAK")
	})

	it("QR with mock location is SUSPECT (rule order)", () => {
		expect(deriveVerdict({ ...clean, method: "QR", mockLocation: true })).toBe("SUSPECT")
	})

	it("QR with missing GPS is WEAK via the GPS rule first (same outcome)", () => {
		expect(
			deriveVerdict({ ...clean, method: "QR", deviceLat: null, deviceLng: null, distanceM: null })
		).toBe("WEAK")
	})
})
