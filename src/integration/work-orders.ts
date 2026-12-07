/**
 * Finding → work request → work order bridge.
 *
 * A patrol finding converted into a work request (src/lib) can be turned into
 * a work order in Mantenimiento (src/ops). The order carries `origin` (the
 * request side of the link) and the request is found again by looking the
 * order up (the other side), so neither half stores a reference to the other.
 * Pure helpers only; the UI wires them to both stores.
 */

import type { Checkpoint, Finding, WorkRequest, WorkRequestPriority } from "@/lib/domain/types"
import type {
	Equipment,
	PipelineWorld,
	Station,
	WorkOrder,
	WorkOrderPriority,
} from "@/ops/lib/domain"
import { checkpointKp, nearestStation, stationAtCheckpoint, topLevelStations } from "./places"

/** Patrol data needed to resolve a finding's checkpoint. */
interface PatrolPlaces {
	checkIns: readonly { id: string; routeStopId: string }[]
	routeStops: readonly { id: string; checkpointId: string }[]
	checkpoints: readonly Checkpoint[]
}

/** finding → check-in → route stop → checkpoint; null when any link is missing. */
export function checkpointForFinding(
	finding: Pick<Finding, "checkInId">,
	patrol: PatrolPlaces
): Checkpoint | null {
	if (!finding.checkInId) return null
	const checkIn = patrol.checkIns.find((c) => c.id === finding.checkInId)
	const stop = checkIn && patrol.routeStops.find((s) => s.id === checkIn.routeStopId)
	return (stop && patrol.checkpoints.find((c) => c.id === stop.checkpointId)) ?? null
}

const PRIORITY_MAP: Record<WorkRequestPriority, WorkOrderPriority> = {
	LOW: "LOW",
	MEDIUM: "MEDIUM",
	HIGH: "HIGH",
	URGENT: "URGENT",
}

const CRITICALITY_RANK: Record<string, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 }

/**
 * Equipment at a corridor station (facilities inside it included), best
 * suggestion first: out of service, then highest criticality, then tag.
 */
export function equipmentAtStation(world: PipelineWorld, station: Station): Equipment[] {
	const ids = new Set([
		station.id,
		...world.stations.filter((s) => s.parentId === station.id).map((s) => s.id),
	])
	return world.equipment
		.filter((e) => ids.has(e.stationId))
		.sort(
			(a, b) =>
				Number(a.isOperational) - Number(b.isOperational) ||
				(CRITICALITY_RANK[b.criticality] ?? 0) - (CRITICALITY_RANK[a.criticality] ?? 0) ||
				a.tag.localeCompare(b.tag)
		)
}

/** The corridor station a finding's checkpoint belongs to (see places.ts), else the first one. */
export function stationForCheckpoint(
	checkpoint: Pick<Checkpoint, "code" | "siteId"> | null,
	world: PipelineWorld
): Station | null {
	if (checkpoint) {
		const exact = stationAtCheckpoint(checkpoint, world.stations)
		if (exact) return exact
		const kp = checkpointKp(checkpoint)
		if (kp !== null) {
			const near = nearestStation(kp, world.stations)
			if (near) return near
		}
	}
	return topLevelStations(world.stations)[0] ?? null
}

function topLevelOf(station: Station, stations: readonly Station[]): Station {
	return (station.parentId && stations.find((s) => s.id === station.parentId)) || station
}

/** Same code rule as the generator: "EB-PORTEZUELO" → "PORTEZUELO". */
function otPrefix(station: Station): string {
	return station.tag ? station.tag.split("-").slice(1).join("") : "GEN"
}

function nextNumber(values: readonly string[], pattern: RegExp): number {
	let max = 0
	for (const value of values) {
		const match = pattern.exec(value)
		if (match) max = Math.max(max, Number(match[1]))
	}
	return max + 1
}

export interface DraftWorkOrderInput {
	request: WorkRequest
	finding: Finding
	checkpoint: Pick<Checkpoint, "code" | "siteId"> | null
	world: PipelineWorld
	/** Date of the order, "YYYY-MM-DD" (the demo date). */
	now: string
	/** Equipment chosen by the person; defaults to the station's best suggestion. */
	equipmentId?: string
}

/** Draft of the corrective work order that attends a work request. */
export function draftWorkOrderFromRequest(input: DraftWorkOrderInput): WorkOrder {
	const { request, finding, checkpoint, world, now } = input
	const base = stationForCheckpoint(checkpoint, world)
	const chosen = input.equipmentId
		? world.equipment.find((e) => e.id === input.equipmentId)
		: base
			? equipmentAtStation(world, base)[0]
			: undefined
	const equipmentStation = chosen && world.stations.find((s) => s.id === chosen.stationId)
	const station = equipmentStation ?? base
	const stationId = chosen?.stationId ?? station?.id ?? ""
	const prefix = station ? otPrefix(topLevelOf(station, world.stations)) : "GEN"
	const otNumbers = world.workOrders.map((o) => o.otNumber)
	const otSerial = nextNumber(otNumbers, new RegExp(`^OT-${prefix}-(\\d+)$`))
	const idSerial = nextNumber(
		world.workOrders.map((o) => o.id),
		/^WO-(\d+)$/
	)

	return {
		id: `WO-${String(idSerial).padStart(4, "0")}`,
		otNumber: `OT-${prefix}-${String(otSerial).padStart(4, "0")}`,
		type: "CORRECTIVE",
		status: "PLANNED",
		priority: PRIORITY_MAP[request.priority],
		progress: 0,
		description: request.title,
		equipmentId: chosen?.id ?? "",
		stationId,
		programDate: now.slice(0, 10),
		estimatedHours: 4,
		origin: {
			kind: "PATROL_FINDING",
			findingId: finding.id,
			executionId: finding.executionId,
			workRequestId: request.id,
			workRequestCode: request.code,
		},
	}
}

/** The work order raised from a work request, or null when there is none yet. */
export function workOrderForRequest(world: PipelineWorld, workRequestId: string): WorkOrder | null {
	return world.workOrders.find((o) => o.origin?.workRequestId === workRequestId) ?? null
}
