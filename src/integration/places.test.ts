/**
 * Place bridge between the patrol half (sites, checkpoints) and the
 * operations half (stations), checked against both committed seeds.
 */

import { describe, it, expect } from "vitest"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { generateSeed } from "@/lib/seed/generate"
import {
	checkpointKp,
	checkpointsAtStation,
	nearestStation,
	siteIdForStation,
	stationAtCheckpoint,
	topLevelStations,
} from "./places"

const world = seedData as unknown as PipelineWorld
const patrol = generateSeed()
const stations = topLevelStations(world.stations)
const byName = (short: string) => stations.find((s) => s.name.endsWith(short))!

describe("topLevelStations", () => {
	it("keeps the five corridor stations and drops facilities inside Terminal Costa", () => {
		expect(stations.map((s) => s.km)).toEqual([0, 34, 78, 131, 204])
	})
})

describe("siteIdForStation", () => {
	it("maps every station to an existing patrol site", () => {
		const siteIds = new Set(patrol.sites.map((site) => site.id))
		for (const station of stations) {
			expect(siteIds.has(siteIdForStation(station)), station.name).toBe(true)
		}
		expect(siteIdForStation(byName("Río Claro"))).toBe("site-rio-claro")
	})
})

describe("checkpointKp", () => {
	it("reads the KP from milestone codes and returns null for asset tags", () => {
		const milestone = patrol.checkpoints.find((cp) => cp.code === "CP-034")!
		expect(checkpointKp(milestone)).toBe(34)
		const asset = patrol.checkpoints.find((cp) => cp.code.startsWith("CP-EQ"))
		if (asset) expect(checkpointKp(asset)).toBeNull()
	})
})

describe("stationAtCheckpoint", () => {
	it("links the station milestone checkpoints to their station", () => {
		for (const station of stations) {
			const cp = patrol.checkpoints.find((c) => checkpointKp(c) === station.km)!
			expect(stationAtCheckpoint(cp, stations)?.id, station.name).toBe(station.id)
		}
	})

	it("does not link a checkpoint between stations, even inside a station's site", () => {
		const between = patrol.checkpoints.find((c) => checkpointKp(c) === 40)
		const kp52 = patrol.checkpoints.find((c) => checkpointKp(c) === 52)!
		if (between) expect(stationAtCheckpoint(between, stations)).toBeNull()
		expect(stationAtCheckpoint(kp52, stations)).toBeNull()
	})

	it("links an asset checkpoint without KP only through the last station's site", () => {
		const assets = patrol.checkpoints.filter((c) => checkpointKp(c) === null)
		for (const cp of assets) {
			const station = stationAtCheckpoint(cp, stations)
			if (cp.siteId === "site-terminal-costa") expect(station?.id).toBe(byName("Terminal Costa").id)
			else expect(station).toBeNull()
		}
	})
})

describe("checkpointsAtStation", () => {
	it("returns the checkpoints that stationAtCheckpoint links to the station", () => {
		const terminal = byName("Terminal Costa")
		const ids = checkpointsAtStation(terminal, patrol.checkpoints, stations).map((c) => c.id)
		expect(ids).toContain("cp-204")
		for (const cp of patrol.checkpoints) {
			expect(ids.includes(cp.id)).toBe(stationAtCheckpoint(cp, stations)?.id === terminal.id)
		}
	})
})

describe("nearestStation", () => {
	it("picks the closest station by KP, earlier station on a tie", () => {
		expect(nearestStation(52, stations)?.km).toBe(34)
		expect(nearestStation(60, stations)?.km).toBe(78)
		expect(nearestStation(56, stations)?.km).toBe(34)
		expect(nearestStation(204, stations)?.km).toBe(204)
	})
})
