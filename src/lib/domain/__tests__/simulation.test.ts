import { describe, expect, it } from "vitest"

import { haversineMeters } from "@/lib/domain/geo"
import {
	evaluateFieldCheckIn,
	flushSyncQueue,
	SIM_UPLOAD_LAG_MS,
	simulatedReading,
	type FieldCheckInInput,
} from "@/lib/domain/simulation"
import { MAX_ACCEPTABLE_ACCURACY_M } from "@/lib/domain/verdict"

const checkpoint = { latitude: -34.1815, longitude: -69.8974, radiusM: 50 }

describe("simulatedReading — deterministic device fix near a checkpoint", () => {
	it("is deterministic for the same checkpoint and order", () => {
		expect(simulatedReading(checkpoint, 3)).toEqual(simulatedReading(checkpoint, 3))
	})

	it("varies with the stop order", () => {
		const a = simulatedReading(checkpoint, 1)
		const b = simulatedReading(checkpoint, 2)
		expect(a.deviceLat === b.deviceLat && a.deviceLng === b.deviceLng).toBe(false)
	})

	it("always lands inside the geofence", () => {
		for (let order = 1; order <= 20; order++) {
			const reading = simulatedReading(checkpoint, order)
			const distance = haversineMeters(
				{ lat: reading.deviceLat, lng: reading.deviceLng },
				{ lat: checkpoint.latitude, lng: checkpoint.longitude }
			)
			expect(distance).toBeLessThanOrEqual(checkpoint.radiusM)
		}
	})

	it("reports an acceptable GPS accuracy", () => {
		for (let order = 1; order <= 20; order++) {
			const reading = simulatedReading(checkpoint, order)
			expect(reading.accuracyM).toBeGreaterThan(0)
			expect(reading.accuracyM).toBeLessThanOrEqual(MAX_ACCEPTABLE_ACCURACY_M)
		}
	})
})

describe("evaluateFieldCheckIn — engine-derived verdict plus sync outcome", () => {
	const base: FieldCheckInInput = {
		checkpoint,
		method: "NFC",
		reading: simulatedReading(checkpoint, 1),
		scannedAt: "2026-07-31T07:05:00.000Z",
		previous: null,
		online: true,
	}

	it("returns VERIFIED for a clean online NFC scan", () => {
		const result = evaluateFieldCheckIn(base)
		expect(result.verdict).toBe("VERIFIED")
	})

	it("computes the distance to the checkpoint from the reading", () => {
		const result = evaluateFieldCheckIn(base)
		const expected = haversineMeters(
			{ lat: base.reading.deviceLat, lng: base.reading.deviceLng },
			{ lat: checkpoint.latitude, lng: checkpoint.longitude }
		)
		expect(result.distanceM).toBeCloseTo(expected, 5)
	})

	it("syncs shortly after capture when online", () => {
		const result = evaluateFieldCheckIn(base)
		expect(result.syncedAt).toBe(
			new Date(Date.parse(base.scannedAt) + SIM_UPLOAD_LAG_MS).toISOString()
		)
	})

	it("queues the check-in (null syncedAt) when offline", () => {
		expect(evaluateFieldCheckIn({ ...base, online: false }).syncedAt).toBeNull()
	})

	it("has no implied speed for the first check-in of the round", () => {
		expect(evaluateFieldCheckIn(base).impliedSpeedKmh).toBeNull()
	})

	it("derives WEAK for a QR scan", () => {
		expect(evaluateFieldCheckIn({ ...base, method: "QR" }).verdict).toBe("WEAK")
	})

	it("derives SUSPECT when the implied speed from the previous point is implausible", () => {
		// ~55 km away only 5 minutes earlier: ≈660 km/h.
		const result = evaluateFieldCheckIn({
			...base,
			previous: { lat: -34.6815, lng: -69.8974, at: "2026-07-31T07:00:00.000Z" },
		})
		expect(result.impliedSpeedKmh).toBeGreaterThan(120)
		expect(result.verdict).toBe("SUSPECT")
	})
})

describe("flushSyncQueue — deferred queue release on regained connectivity", () => {
	const queue = [
		{ id: "a", scannedAt: "2026-07-31T07:05:00.000Z", syncedAt: null },
		{ id: "b", scannedAt: "2026-07-31T07:20:00.000Z", syncedAt: "2026-07-31T07:20:15.000Z" },
		{ id: "c", scannedAt: "2026-07-31T07:40:00.000Z", syncedAt: null },
	]

	it("assigns the flush time to every pending check-in", () => {
		const flushed = flushSyncQueue(queue, "2026-07-31T09:01:00.000Z")
		expect(flushed[0].syncedAt).toBe("2026-07-31T09:01:00.000Z")
		expect(flushed[2].syncedAt).toBe("2026-07-31T09:01:00.000Z")
	})

	it("leaves already-synced check-ins untouched", () => {
		const flushed = flushSyncQueue(queue, "2026-07-31T09:01:00.000Z")
		expect(flushed[1]).toBe(queue[1])
	})

	it("never syncs before capture", () => {
		const flushed = flushSyncQueue(
			[{ id: "late", scannedAt: "2026-07-31T09:30:00.000Z", syncedAt: null }],
			"2026-07-31T09:01:00.000Z"
		)
		expect(flushed[0].syncedAt).toBe("2026-07-31T09:30:00.000Z")
	})

	it("does not mutate the input entries", () => {
		flushSyncQueue(queue, "2026-07-31T09:01:00.000Z")
		expect(queue[0].syncedAt).toBeNull()
		expect(queue[2].syncedAt).toBeNull()
	})
})
