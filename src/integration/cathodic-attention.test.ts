import { describe, expect, it } from "vitest"
import type { Checkpoint } from "@/lib/domain/types"
import { AlertLevel, type CathodicReading } from "@/ops/lib/domain"
import {
	attentionForCheckpoint,
	cathodicAttentionPoints,
	nearestCheckpointForKm,
} from "./cathodic-attention"

function reading(
	km: number,
	takenAt: string,
	potentialV: number,
	level: CathodicReading["level"],
	segmentId = "SEG-1"
): CathodicReading {
	return { id: `${km}-${takenAt}`, segmentId, km, potentialV, takenAt, level } as CathodicReading
}

function cp(code: string): Checkpoint {
	return {
		id: code,
		code,
		label: code,
		tagType: "QR",
		latitude: 0,
		longitude: 0,
		radiusM: 30,
		siteId: null,
		assetId: null,
		active: true,
	} as Checkpoint
}

describe("cathodicAttentionPoints", () => {
	it("uses only the latest reading of each point", () => {
		const points = cathodicAttentionPoints([
			reading(34, "2026-07-01T00:00:00Z", -0.7, AlertLevel.CRITICAL),
			reading(34, "2026-07-31T00:00:00Z", -0.9, AlertLevel.OK),
			reading(45, "2026-07-01T00:00:00Z", -0.9, AlertLevel.OK),
			reading(45, "2026-07-31T00:00:00Z", -0.846, AlertLevel.WARNING),
		])
		expect(points.map((p) => p.km)).toEqual([45])
		expect(points[0]).toMatchObject({
			level: AlertLevel.WARNING,
			potentialV: -0.846,
			takenAt: "2026-07-31T00:00:00Z",
			pointKey: "45:SEG-1",
		})
	})

	it("ignores overprotection: that is not a low reading", () => {
		const points = cathodicAttentionPoints([
			reading(91.3, "2026-07-31T00:00:00Z", -1.417, AlertLevel.WARNING),
		])
		expect(points).toEqual([])
	})
})

describe("attentionForCheckpoint", () => {
	const points = cathodicAttentionPoints([
		reading(34, "2026-07-31T00:00:00Z", -0.746, AlertLevel.CRITICAL),
		reading(36, "2026-07-31T00:00:00Z", -0.84, AlertLevel.WARNING, "SEG-2"),
		reading(45, "2026-07-31T00:00:00Z", -0.846, AlertLevel.WARNING, "SEG-3"),
	])

	it("picks the critical point over a closer warning", () => {
		expect(attentionForCheckpoint(cp("CP-036"), points)?.km).toBe(34)
	})

	it("picks the closest point when levels are equal", () => {
		const two = cathodicAttentionPoints([
			reading(34, "2026-07-31T00:00:00Z", -0.84, AlertLevel.WARNING),
			reading(36, "2026-07-31T00:00:00Z", -0.84, AlertLevel.WARNING, "SEG-2"),
		])
		expect(attentionForCheckpoint(cp("CP-036"), two)?.km).toBe(36)
	})

	it("respects the tolerance and its override", () => {
		expect(attentionForCheckpoint(cp("CP-040"), points)).toBeNull()
		expect(attentionForCheckpoint(cp("CP-042"), points)?.km).toBe(45)
		expect(attentionForCheckpoint(cp("CP-040"), points, 6)?.km).toBe(34)
	})

	it("returns null for asset tags without a KP", () => {
		expect(attentionForCheckpoint(cp("CP-EQ-001"), points)).toBeNull()
	})
})

describe("nearestCheckpointForKm", () => {
	const checkpoints = [cp("CP-030"), cp("CP-036"), cp("CP-EQ-001")]

	it("returns the closest milestone checkpoint within tolerance", () => {
		expect(nearestCheckpointForKm(34, checkpoints)?.code).toBe("CP-036")
		expect(nearestCheckpointForKm(31, checkpoints)?.code).toBe("CP-030")
	})

	it("returns null beyond tolerance and ignores asset tags", () => {
		expect(nearestCheckpointForKm(100, checkpoints)).toBeNull()
		expect(nearestCheckpointForKm(34, [cp("CP-EQ-001")])).toBeNull()
	})
})
