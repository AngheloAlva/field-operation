/**
 * Movements in course: started, not yet finished. The operator registers the
 * end (time and final volume) and only then the movement enters the ledger
 * and moves the tanks.
 */

import { MovementType } from "@/ops/lib/domain"
import type { PipelineWorld } from "@/ops/lib/domain"
import { DEMO_TODAY } from "@/lib/seed/random"

export interface OpenMovement {
	id: string
	type: MovementType
	fromNodeId: string
	toNodeId: string
	/** ISO 8601 start of the movement. */
	startedAt: string
	/** Volume the movement was programmed for (m³). */
	programmedM3: number
}

/** Minutes from the start of a movement to `nowIso` (never negative). */
export function elapsedMinutes(startedAt: string, nowIso: string): number {
	return Math.max(0, Math.round((Date.parse(nowIso) - Date.parse(startedAt)) / 60_000))
}

/** The two movements that are in course when the demo opens at 18:00. */
export function demoOpenMovements(world: PipelineWorld): OpenMovement[] {
	const tank = (tag: string) => world.tanks.find((candidate) => candidate.tag === tag)?.id
	const station = (name: string) => world.stations.find((candidate) => candidate.name === name)?.id

	const candidates: Array<
		Omit<OpenMovement, "fromNodeId" | "toNodeId"> & {
			fromNodeId: string | undefined
			toNodeId: string | undefined
		}
	> = [
		{
			id: "MOV-CURSO-1",
			type: MovementType.VESSEL_LOAD,
			fromNodeId: tank("TK-TERMCOSTA-02"),
			toNodeId: station("Muelle de embarque"),
			startedAt: `${DEMO_TODAY}T13:40:00.000Z`,
			programmedM3: 12_000,
		},
		{
			id: "MOV-CURSO-2",
			type: MovementType.TRANSFER,
			fromNodeId: tank("TK-E202"),
			toNodeId: tank("TK-E203"),
			startedAt: `${DEMO_TODAY}T16:20:00.000Z`,
			programmedM3: 1_800,
		},
	]

	return candidates.filter(
		(candidate): candidate is OpenMovement =>
			candidate.fromNodeId !== undefined && candidate.toNodeId !== undefined
	)
}
