/**
 * heroScene tests — the isometric scene of the control room hero.
 * Covers: one node per canonical tag, legs proportional to the kilometres
 * between stations, pipes that connect existing nodes end to end, tanks that
 * do not touch, a viewBox that holds the whole drawing, and the mapping of
 * live flows onto pipe groups.
 */

import { describe, it, expect } from "vitest"
import {
	CANONICAL_STATIONS,
	CANONICAL_STATION_TAGS,
	CANONICAL_TANKS,
	CUSTODY_MANIFOLD_TAG,
	corridorKp,
} from "@/ops/lib/data/canonical"
import { project } from "./iso"
import {
	HERO_BOUNDARY,
	HERO_INLET_COUNT,
	HERO_NODES,
	HERO_PADS,
	HERO_PIPES,
	HERO_TANKS,
	HERO_VIEW,
	HERO_WATER,
	HeroEdgeGroup,
	HeroNodeKind,
	TANK,
	computeEdgeGroupActivity,
	heroInletTag,
} from "./heroScene"

const TAGS = CANONICAL_STATION_TAGS
const nodeByTag = new Map(HERO_NODES.map((node) => [node.tag, node]))
const node = (tag: string) => nodeByTag.get(tag)!

describe("HERO_NODES — topology", () => {
	it("has one node per inlet, per drawn station, and the custody valve — nothing else", () => {
		const expected = [
			...Array.from({ length: HERO_INLET_COUNT }, (_, i) => heroInletTag(i)),
			TAGS.RECEPCION,
			TAGS.EB_PORTEZUELO,
			TAGS.EB_VEGA_CENTRAL,
			CUSTODY_MANIFOLD_TAG,
			TAGS.EB_RIO_CLARO,
			TAGS.ENTREGA,
			TAGS.PLANTA_PROCESO,
			TAGS.MUELLE,
		]
		expect(HERO_NODES.map((n) => n.tag).sort()).toEqual([...expected].sort())
	})

	it("draws every kind of node as its own figure", () => {
		expect(node(TAGS.RECEPCION).kind).toBe(HeroNodeKind.HEAD)
		expect(node(TAGS.EB_PORTEZUELO).kind).toBe(HeroNodeKind.PUMP)
		expect(node(CUSTODY_MANIFOLD_TAG).kind).toBe(HeroNodeKind.VALVE)
		expect(node(TAGS.ENTREGA).kind).toBe(HeroNodeKind.TERMINAL)
		expect(node(TAGS.PLANTA_PROCESO).kind).toBe(HeroNodeKind.PLANT)
		expect(node(TAGS.MUELLE).kind).toBe(HeroNodeKind.BERTH)
	})

	it("makes each leg of the trunk as long as the kilometres between its stations", () => {
		const kp = new Map(CANONICAL_STATIONS.map((s) => [s.tag, corridorKp(s.corridorName)]))
		const stops = [
			TAGS.RECEPCION,
			TAGS.EB_PORTEZUELO,
			TAGS.EB_VEGA_CENTRAL,
			TAGS.EB_RIO_CLARO,
			TAGS.ENTREGA,
		]
		const unitsPerKm = stops.slice(1).map((tag, i) => {
			const from = node(stops[i])
			const to = node(tag)
			const length = Math.abs(to.x - from.x) + Math.abs(to.y - from.y)
			return length / (kp.get(tag)! - kp.get(stops[i])!)
		})
		for (const ratio of unitsPerKm) expect(ratio).toBeCloseTo(unitsPerKm[0], 6)
	})

	it("runs the trunk left to right on screen, station after station", () => {
		const xs = [
			TAGS.RECEPCION,
			TAGS.EB_PORTEZUELO,
			TAGS.EB_VEGA_CENTRAL,
			CUSTODY_MANIFOLD_TAG,
			TAGS.EB_RIO_CLARO,
			TAGS.ENTREGA,
		].map((tag) => project(node(tag).x, node(tag).y).x)
		for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1])
	})

	it("puts the custody valve halfway between the pump stations around it", () => {
		const valve = node(CUSTODY_MANIFOLD_TAG)
		const before = node(TAGS.EB_VEGA_CENTRAL)
		const after = node(TAGS.EB_RIO_CLARO)
		expect(valve.x).toBeCloseTo((before.x + after.x) / 2, 6)
		expect(valve.y).toBe(before.y)
		// The boundary crosses the ground through the valve.
		expect(HERO_BOUNDARY.from.x).toBe(valve.x)
		expect(HERO_BOUNDARY.to.x).toBe(valve.x)
		expect(HERO_BOUNDARY.from.y).toBeGreaterThan(valve.y)
		expect(HERO_BOUNDARY.to.y).toBeLessThan(valve.y)
	})
})

describe("HERO_TANKS", () => {
	it("has one tank per canonical tank, hosted at its station", () => {
		expect(HERO_TANKS.map((t) => t.tag).sort()).toEqual(CANONICAL_TANKS.map((t) => t.tag).sort())
		for (const spec of CANONICAL_TANKS) {
			expect(HERO_TANKS.find((t) => t.tag === spec.tag)!.stationTag, spec.tag).toBe(
				spec.stationTag
			)
		}
	})

	it("keeps every pair of tanks apart on the ground", () => {
		for (let i = 0; i < HERO_TANKS.length; i++) {
			for (let j = i + 1; j < HERO_TANKS.length; j++) {
				const a = HERO_TANKS[i]
				const b = HERO_TANKS[j]
				expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.tag} / ${b.tag}`).toBeGreaterThan(
					TANK.r * 2
				)
			}
		}
	})

	it("stands every tank on a pad", () => {
		for (const tank of HERO_TANKS) {
			const pad = HERO_PADS.find(
				(p) =>
					tank.x - TANK.r >= p.x &&
					tank.x + TANK.r <= p.x + p.w &&
					tank.y - TANK.r >= p.y &&
					tank.y + TANK.r <= p.y + p.d
			)
			expect(pad, tank.tag).toBeTruthy()
		}
	})
})

describe("HERO_PIPES", () => {
	it("references only existing nodes and has unique ids", () => {
		for (const pipe of HERO_PIPES) {
			expect(nodeByTag.has(pipe.fromTag), pipe.id).toBe(true)
			expect(nodeByTag.has(pipe.toTag), pipe.id).toBe(true)
		}
		expect(new Set(HERO_PIPES.map((p) => p.id)).size).toBe(HERO_PIPES.length)
	})

	it("starts every pipe at its source node and connects every node", () => {
		const connected = new Set<string>()
		for (const pipe of HERO_PIPES) {
			const from = node(pipe.fromTag)
			expect(pipe.route[0], pipe.id).toEqual({ x: from.x, y: from.y })
			expect(pipe.route.length, pipe.id).toBeGreaterThanOrEqual(2)
			connected.add(pipe.fromTag)
			connected.add(pipe.toTag)
		}
		for (const n of HERO_NODES) expect(connected.has(n.tag), n.tag).toBe(true)
	})

	it("only turns at right angles: every run follows the x or the y axis", () => {
		for (const pipe of HERO_PIPES) {
			for (let i = 1; i < pipe.route.length; i++) {
				const a = pipe.route[i - 1]
				const b = pipe.route[i]
				expect(a.x === b.x || a.y === b.y, pipe.id).toBe(true)
			}
		}
	})

	it("routes inlets into Paso Alto, the trunk in order, and deliveries out of the terminal", () => {
		const byGroup = (group: HeroEdgeGroup) => HERO_PIPES.filter((p) => p.group === group)
		const inlets = byGroup(HeroEdgeGroup.INLETS)
		expect(inlets.length).toBe(HERO_INLET_COUNT)
		for (const pipe of inlets) expect(pipe.toTag).toBe(TAGS.RECEPCION)

		expect(byGroup(HeroEdgeGroup.TRUNK).map((p) => [p.fromTag, p.toTag])).toEqual([
			[TAGS.RECEPCION, TAGS.EB_PORTEZUELO],
			[TAGS.EB_PORTEZUELO, TAGS.EB_VEGA_CENTRAL],
			[TAGS.EB_VEGA_CENTRAL, CUSTODY_MANIFOLD_TAG],
			[CUSTODY_MANIFOLD_TAG, TAGS.EB_RIO_CLARO],
			[TAGS.EB_RIO_CLARO, TAGS.ENTREGA],
		])

		const deliveries = byGroup(HeroEdgeGroup.DELIVERIES)
		expect(deliveries.map((p) => p.toTag).sort()).toEqual(
			[TAGS.PLANTA_PROCESO, TAGS.MUELLE].sort()
		)
		for (const pipe of deliveries) expect(pipe.fromTag).toBe(TAGS.ENTREGA)
	})
})

describe("HERO_VIEW", () => {
	it("holds every node, tank, pad and the water inside the viewBox", () => {
		const points: Array<[number, number, number]> = [
			...HERO_NODES.map((n): [number, number, number] => [n.x, n.y, 0]),
			...HERO_TANKS.map((t): [number, number, number] => [t.x, t.y, TANK.h]),
			...[HERO_WATER, ...HERO_PADS].flatMap((p): Array<[number, number, number]> => [
				[p.x, p.y, 0],
				[p.x + p.w, p.y, 0],
				[p.x, p.y + p.d, 0],
				[p.x + p.w, p.y + p.d, 0],
			]),
		]
		for (const [x, y, z] of points) {
			const p = project(x, y, z)
			expect(p.x).toBeGreaterThanOrEqual(HERO_VIEW.x)
			expect(p.x).toBeLessThanOrEqual(HERO_VIEW.x + HERO_VIEW.width)
			expect(p.y).toBeGreaterThanOrEqual(HERO_VIEW.y)
			expect(p.y).toBeLessThanOrEqual(HERO_VIEW.y + HERO_VIEW.height)
		}
	})
})

describe("computeEdgeGroupActivity", () => {
	const flow = (fromTag: string | null, toTag: string | null, flowRateM3h = 500) => ({
		fromTag,
		toTag,
		flowRateM3h,
	})

	it("returns all groups inactive with no flows", () => {
		const activity = computeEdgeGroupActivity([])
		for (const group of Object.values(HeroEdgeGroup)) {
			expect(activity[group]).toEqual({ active: false, flowRateM3h: 0 })
		}
	})

	it("activates inlets and trunk when Paso Alto dispatches", () => {
		const activity = computeEdgeGroupActivity([flow(TAGS.RECEPCION, TAGS.EB_PORTEZUELO)])
		expect(activity[HeroEdgeGroup.INLETS].active).toBe(true)
		expect(activity[HeroEdgeGroup.TRUNK].active).toBe(true)
		expect(activity[HeroEdgeGroup.DELIVERIES].active).toBe(false)
	})

	it("activates trunk and deliveries when Terminal Costa receives", () => {
		const activity = computeEdgeGroupActivity([flow(TAGS.EB_RIO_CLARO, TAGS.ENTREGA)])
		expect(activity[HeroEdgeGroup.INLETS].active).toBe(false)
		expect(activity[HeroEdgeGroup.TRUNK].active).toBe(true)
		expect(activity[HeroEdgeGroup.DELIVERIES].active).toBe(true)
	})

	it("activates only the trunk for a flow between pump stations", () => {
		const activity = computeEdgeGroupActivity([flow(TAGS.EB_PORTEZUELO, TAGS.EB_VEGA_CENTRAL)])
		expect(activity[HeroEdgeGroup.INLETS].active).toBe(false)
		expect(activity[HeroEdgeGroup.TRUNK].active).toBe(true)
		expect(activity[HeroEdgeGroup.DELIVERIES].active).toBe(false)
	})

	it("activates deliveries (not the trunk) for a flow inside Terminal Costa", () => {
		const activity = computeEdgeGroupActivity([flow(TAGS.PATIO_TANQUES, TAGS.MUELLE)])
		expect(activity[HeroEdgeGroup.TRUNK].active).toBe(false)
		expect(activity[HeroEdgeGroup.DELIVERIES].active).toBe(true)
	})

	it("ignores flows that touch no canonical station", () => {
		const activity = computeEdgeGroupActivity([flow(null, null), flow("OTHER", null)])
		for (const group of Object.values(HeroEdgeGroup)) {
			expect(activity[group].active).toBe(false)
		}
	})

	it("keeps the maximum flow rate per group across matching flows", () => {
		const activity = computeEdgeGroupActivity([
			flow(TAGS.EB_PORTEZUELO, TAGS.EB_VEGA_CENTRAL, 400),
			flow(TAGS.EB_VEGA_CENTRAL, TAGS.EB_RIO_CLARO, 900),
		])
		expect(activity[HeroEdgeGroup.TRUNK].flowRateM3h).toBe(900)
	})
})
