import { describe, expect, it } from "vitest"

import { haversineMeters, impliedSpeedKmh } from "@/lib/domain/geo"

describe("haversineMeters", () => {
	it("returns 0 for identical points", () => {
		const p = { lat: -34.18, lng: -69.9 }
		expect(haversineMeters(p, p)).toBe(0)
	})

	it("matches the known length of one degree of latitude (~111,195 m)", () => {
		expect(haversineMeters({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111_195, -1)
	})

	it("matches the known length of one degree of longitude at the equator", () => {
		expect(haversineMeters({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(111_195, -1)
	})

	it("handles short distances (~111 m for 0.001 deg of latitude)", () => {
		const d = haversineMeters({ lat: -34, lng: -70 }, { lat: -33.999, lng: -70 })
		expect(d).toBeGreaterThan(110)
		expect(d).toBeLessThan(112)
	})

	it("is symmetric", () => {
		const a = { lat: -34.18, lng: -69.9 }
		const b = { lat: -33.5, lng: -71.2 }
		expect(haversineMeters(a, b)).toBeCloseTo(haversineMeters(b, a), 6)
	})
})

describe("impliedSpeedKmh", () => {
	const t0 = "2026-07-31T08:00:00.000Z"
	const t30 = "2026-07-31T08:30:00.000Z"
	const t60 = "2026-07-31T09:00:00.000Z"

	it("computes speed over a known segment (0.5 deg of latitude in 30 min)", () => {
		const speed = impliedSpeedKmh({ lat: 0, lng: 0, at: t0 }, { lat: 0.5, lng: 0, at: t30 })
		// 55.597 km in 0.5 h ≈ 111.19 km/h
		expect(speed).toBeCloseTo(111.19, 0)
	})

	it("halves when the same distance takes twice the time", () => {
		const fast = impliedSpeedKmh({ lat: 0, lng: 0, at: t0 }, { lat: 0.5, lng: 0, at: t30 })
		const slow = impliedSpeedKmh({ lat: 0, lng: 0, at: t0 }, { lat: 0.5, lng: 0, at: t60 })
		expect(slow).toBeCloseTo(fast / 2, 6)
	})

	it("returns 0 when there is no movement and no elapsed time", () => {
		expect(impliedSpeedKmh({ lat: 1, lng: 1, at: t0 }, { lat: 1, lng: 1, at: t0 })).toBe(0)
	})

	it("returns Infinity when there is movement with zero elapsed time", () => {
		expect(impliedSpeedKmh({ lat: 0, lng: 0, at: t0 }, { lat: 0.5, lng: 0, at: t0 })).toBe(Infinity)
	})

	it("returns Infinity when timestamps are reversed and there is movement", () => {
		expect(impliedSpeedKmh({ lat: 0, lng: 0, at: t30 }, { lat: 0.5, lng: 0, at: t0 })).toBe(
			Infinity
		)
	})
})
