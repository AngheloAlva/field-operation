/**
 * iso tests — the isometric projection and the solids built on it.
 */

import { describe, it, expect } from "vitest"
import {
	IsoTone,
	boundsOf,
	depthOf,
	ellipseRadii,
	isoBox,
	isoCylinder,
	isoPrism,
	pipePath,
	project,
} from "./iso"

describe("project", () => {
	it("sends +x down-right, +y down-left and z straight up", () => {
		const origin = project(0, 0, 0)
		const alongX = project(10, 0, 0)
		const alongY = project(0, 10, 0)
		const up = project(0, 0, 10)
		expect(origin).toEqual({ x: 0, y: 0 })
		expect(alongX.x).toBeGreaterThan(0)
		expect(alongX.y).toBeGreaterThan(0)
		expect(alongY.x).toBeLessThan(0)
		expect(alongY.y).toBeGreaterThan(0)
		expect(up).toEqual({ x: 0, y: -10 })
	})

	it("draws both ground axes at 30° to the horizontal", () => {
		const p = project(10, 0)
		expect(Math.atan2(p.y, p.x)).toBeCloseTo(Math.PI / 6, 6)
	})
})

describe("depthOf", () => {
	it("grows toward the camera along both ground axes", () => {
		expect(depthOf(5, 0)).toBeGreaterThan(depthOf(0, 0))
		expect(depthOf(0, 5)).toBeGreaterThan(depthOf(0, 0))
	})
})

describe("isoBox", () => {
	it("returns the three faces the camera sees, top last so it paints over the walls", () => {
		const faces = isoBox(0, 0, 0, 10, 10, 10)
		expect(faces.map((f) => f.tone)).toEqual([IsoTone.LEFT, IsoTone.RIGHT, IsoTone.TOP])
		for (const face of faces) expect(face.d.endsWith("Z")).toBe(true)
	})
})

describe("isoPrism", () => {
	const square = [
		{ x: 0, y: 0 },
		{ x: 10, y: 0 },
		{ x: 10, y: 10 },
		{ x: 0, y: 10 },
	]

	it("matches a box for a square footprint: two visible walls and the top", () => {
		const faces = isoPrism(square, 0, 10)
		expect(faces.map((f) => f.tone).sort()).toEqual(
			[IsoTone.LEFT, IsoTone.RIGHT, IsoTone.TOP].sort()
		)
		expect(faces.at(-1)!.tone).toBe(IsoTone.TOP)
	})

	it("drops the walls turned away from the camera whatever the winding", () => {
		expect(isoPrism([...square].reverse(), 0, 10).length).toBe(3)
	})
})

describe("isoCylinder", () => {
	it("projects a ground circle to an ellipse twice as wide as its depth ratio allows", () => {
		const { rx, ry } = ellipseRadii(10)
		expect(rx / ry).toBeCloseTo(Math.sqrt(3), 6)
	})

	it("lifts the roof by the height and keeps the base on the ground point", () => {
		const cylinder = isoCylinder(4, 6, 0, 10, 20)
		expect(cylinder.base).toEqual(project(4, 6, 0))
		expect(cylinder.top.cy).toBeCloseTo(cylinder.base.y - 20, 6)
		expect(cylinder.top.cx).toBeCloseTo(cylinder.base.x, 6)
	})
})

describe("pipePath", () => {
	it("measures a straight run exactly", () => {
		const { d, length } = pipePath(
			[
				{ x: 0, y: 0 },
				{ x: 100, y: 0 },
			],
			0
		)
		expect(length).toBeCloseTo(100, 6)
		expect(d.startsWith("M0 0")).toBe(true)
		expect(d).not.toContain("Q")
	})

	it("rounds every elbow with one curve", () => {
		const { d } = pipePath(
			[
				{ x: 0, y: 0 },
				{ x: 100, y: 0 },
				{ x: 100, y: -100 },
				{ x: 200, y: -100 },
			],
			0
		)
		expect(d.split("Q").length - 1).toBe(2)
	})
})

describe("boundsOf", () => {
	it("returns the screen box of the given world points", () => {
		const bounds = boundsOf([
			[0, 0, 0],
			[10, 0, 0],
			[0, 10, 0],
			[0, 0, 10],
		])
		expect(bounds.minY).toBe(-10)
		expect(bounds.maxX).toBeCloseTo(project(10, 0).x, 6)
		expect(bounds.minX).toBeCloseTo(project(0, 10).x, 6)
		expect(bounds.maxY).toBe(5)
	})
})
