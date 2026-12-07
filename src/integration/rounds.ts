/**
 * Latest patrol rounds that passed through a station.
 *
 * Joins the patrol half (executions, check-ins, route stops, checkpoints) to a
 * corridor station through the place bridge. Pure: no stores, no clock; the
 * caller passes the demo "now" so future-dated check-ins never show up.
 */

import type { CheckIn, Checkpoint, Execution, ExecutionStatus, RouteStop } from "@/lib/domain/types"
import type { Station } from "@/ops/lib/domain"
import { checkpointsAtStation } from "./places"

/** One round that passed a station: its latest check-in at a checkpoint there. */
export interface StationRound {
	executionId: string
	/** Capture time of that check-in (ISO). */
	scannedAt: string
	checkpointId: string
	checkpointCode: string
	checkpointLabel: string
	assigneeId: string
	status: ExecutionStatus
}

export interface LatestRoundsInput {
	station: Station
	stations: readonly Station[]
	executions: readonly Execution[]
	checkIns: readonly CheckIn[]
	routeStops: readonly RouteStop[]
	checkpoints: readonly Checkpoint[]
	/** Demo "now" (ISO); check-ins after it are ignored. */
	now: string
	/** Maximum number of rounds returned. Defaults to 5. */
	limit?: number
}

/** Latest executions (newest check-in first) that checked in at the station. */
export function latestRoundsAtStation({
	station,
	stations,
	executions,
	checkIns,
	routeStops,
	checkpoints,
	now,
	limit = 5,
}: LatestRoundsInput): StationRound[] {
	const atStation = new Map(
		checkpointsAtStation(station, checkpoints, stations).map((cp) => [cp.id, cp])
	)
	const checkpointByStop = new Map<string, Checkpoint>()
	for (const stop of routeStops) {
		const checkpoint = atStation.get(stop.checkpointId)
		if (checkpoint) checkpointByStop.set(stop.id, checkpoint)
	}
	const executionById = new Map(executions.map((e) => [e.id, e]))

	const latestByExecution = new Map<string, StationRound>()
	for (const checkIn of checkIns) {
		const checkpoint = checkpointByStop.get(checkIn.routeStopId)
		const execution = executionById.get(checkIn.executionId)
		if (!checkpoint || !execution || checkIn.scannedAt > now) continue
		const known = latestByExecution.get(execution.id)
		if (known && known.scannedAt >= checkIn.scannedAt) continue
		latestByExecution.set(execution.id, {
			executionId: execution.id,
			scannedAt: checkIn.scannedAt,
			checkpointId: checkpoint.id,
			checkpointCode: checkpoint.code,
			checkpointLabel: checkpoint.label,
			assigneeId: execution.assigneeId,
			status: execution.status,
		})
	}

	return [...latestByExecution.values()]
		.sort(
			(a, b) => b.scannedAt.localeCompare(a.scannedAt) || b.executionId.localeCompare(a.executionId)
		)
		.slice(0, limit)
}
