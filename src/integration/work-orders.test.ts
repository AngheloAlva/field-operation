/**
 * Finding → work request → work order bridge, checked against both seeds.
 */

import { describe, it, expect } from "vitest"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { generateSeed } from "@/lib/seed/generate"
import { DEMO_TODAY } from "@/lib/seed/random"
import type { Finding, WorkRequest } from "@/lib/domain/types"
import {
	checkpointForFinding,
	draftWorkOrderFromRequest,
	equipmentAtStation,
	workOrderForRequest,
} from "./work-orders"
import { topLevelStations } from "./places"

const world = seedData as unknown as PipelineWorld
const patrol = generateSeed()

const finding: Finding = {
	id: "fnd-x",
	executionId: "exe-0293",
	checkInId: null,
	severity: "HIGH",
	title: "Fuga en brida",
	description: "Goteo en brida de succión",
	photoUrls: [],
	status: "CONVERTED",
	workRequestId: "wr-x",
	createdAt: "2026-07-30T10:00:00Z",
}
const request: WorkRequest = {
	id: "wr-x",
	code: "SOL-2026-0007",
	title: "Reparar fuga en brida",
	description: "Goteo en brida de succión",
	priority: "HIGH",
	status: "NEW",
	assigneeId: null,
	createdAt: "2026-07-30T10:05:00Z",
	findingId: "fnd-x",
}
const portezuelo = { code: "CP-034", siteId: "site-portezuelo" }

describe("draftWorkOrderFromRequest", () => {
	const draft = draftWorkOrderFromRequest({
		request,
		finding,
		checkpoint: portezuelo,
		world,
		now: DEMO_TODAY,
	})

	it("is a planned corrective order dated today with the request title", () => {
		expect(draft.type).toBe("CORRECTIVE")
		expect(draft.status).toBe("PLANNED")
		expect(draft.progress).toBe(0)
		expect(draft.programDate).toBe(DEMO_TODAY)
		expect(draft.description).toBe("Reparar fuga en brida")
		expect(draft.priority).toBe("HIGH")
	})

	it("sits at the station of the checkpoint and suggests equipment of that station", () => {
		const station = world.stations.find((s) => s.id === draft.stationId)!
		expect(station.km).toBe(34)
		const equipment = world.equipment.find((e) => e.id === draft.equipmentId)!
		expect(equipment.stationId).toBe(station.id)
	})

	it("uses a fresh WO id and the next OT number of the station", () => {
		expect(world.workOrders.some((o) => o.id === draft.id)).toBe(false)
		expect(world.workOrders.some((o) => o.otNumber === draft.otNumber)).toBe(false)
		expect(draft.otNumber).toBe("OT-PORTEZUELO-0005")
		expect(draft.id).toBe("WO-0345")
	})

	it("fills the origin from the finding and request", () => {
		expect(draft.origin).toEqual({
			kind: "PATROL_FINDING",
			findingId: "fnd-x",
			executionId: "exe-0293",
			workRequestId: "wr-x",
			workRequestCode: "SOL-2026-0007",
		})
	})

	it("falls back to the nearest station by KP, then to the first station", () => {
		const between = draftWorkOrderFromRequest({
			request,
			finding,
			checkpoint: { code: "CP-050", siteId: null },
			world,
			now: DEMO_TODAY,
		})
		expect(world.stations.find((s) => s.id === between.stationId)!.km).toBe(34)
		const none = draftWorkOrderFromRequest({
			request,
			finding,
			checkpoint: null,
			world,
			now: DEMO_TODAY,
		})
		expect(none.stationId).toBe(topLevelStations(world.stations)[0].id)
	})

	it("honours a chosen equipment and takes its station", () => {
		const chosen = world.equipment.find((e) => e.stationId !== draft.stationId)!
		const other = draftWorkOrderFromRequest({
			request,
			finding,
			checkpoint: portezuelo,
			world,
			now: DEMO_TODAY,
			equipmentId: chosen.id,
		})
		expect(other.equipmentId).toBe(chosen.id)
		expect(other.stationId).toBe(chosen.stationId)
	})

	it("numbers the next order after one already added", () => {
		const next = draftWorkOrderFromRequest({
			request,
			finding,
			checkpoint: portezuelo,
			world: { ...world, workOrders: [...world.workOrders, draft] },
			now: DEMO_TODAY,
		})
		expect(next.id).toBe("WO-0346")
		expect(next.otNumber).toBe("OT-PORTEZUELO-0006")
	})
})

describe("equipmentAtStation", () => {
	it("includes facilities inside the station, worst first", () => {
		const terminal = world.stations.find((s) => s.name === "Terminal Costa")!
		const list = equipmentAtStation(world, terminal)
		expect(list.length).toBeGreaterThan(0)
		const facilityIds = new Set(
			world.stations.filter((s) => s.parentId === terminal.id).map((s) => s.id)
		)
		expect(list.every((e) => e.stationId === terminal.id || facilityIds.has(e.stationId))).toBe(
			true
		)
		const firstOperational = list.findIndex((e) => e.isOperational)
		if (firstOperational >= 0)
			expect(list.slice(firstOperational).every((e) => e.isOperational)).toBe(true)
	})
})

describe("workOrderForRequest", () => {
	it("finds the order raised from a request, or null", () => {
		const draft = draftWorkOrderFromRequest({
			request,
			finding,
			checkpoint: null,
			world,
			now: DEMO_TODAY,
		})
		const withOrder = { ...world, workOrders: [...world.workOrders, draft] }
		expect(workOrderForRequest(withOrder, "wr-x")?.id).toBe(draft.id)
		expect(workOrderForRequest(world, "wr-x")).toBeNull()
	})
})

describe("checkpointForFinding", () => {
	it("walks finding → check-in → route stop → checkpoint, or null", () => {
		const f = patrol.findings.find((x) => x.checkInId)
		expect(f).toBeTruthy()
		const checkIn = patrol.checkIns.find((c) => c.id === f!.checkInId)!
		const stop = patrol.routeStops.find((s) => s.id === checkIn.routeStopId)!
		expect(checkpointForFinding(f!, patrol)?.id).toBe(stop.checkpointId)
		expect(checkpointForFinding({ ...f!, checkInId: null }, patrol)).toBeNull()
	})
})
