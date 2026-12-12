"use client"

/**
 * Shift session state that is not a ledger record: the movements in course.
 * Finishing one hands it to captureStore as an executed movement, so the
 * tanks and the balance move at that moment and not before.
 *
 * Nothing is persisted: «Reiniciar demo» (a page reload) brings back the
 * movements the demo opens with.
 */

import { create } from "zustand"
import { demoOpenMovements } from "@/ops/lib/turno/movements"
import type { OpenMovement } from "@/ops/lib/turno/movements"
import { useCaptureStore, CommitStatus } from "./captureStore"
import type { CommitResult } from "./captureStore"
import { useOpsStore } from "./worldStore"

export interface FinishMovementInput {
	/** ISO 8601 instant the movement ended. */
	endedAt: string
	/** Final volume moved (m³). */
	volumeM3: number
}

interface TurnoState {
	openMovements: OpenMovement[]
	/** Register the end of a movement in course; it leaves the list only when the commit goes through. */
	finishMovement: (id: string, input: FinishMovementInput) => CommitResult | null
}

function initialOpenMovements(): OpenMovement[] {
	const world = useOpsStore.getState().world
	return world ? demoOpenMovements(world) : []
}

export const useTurnoStore = create<TurnoState>()((set, get) => ({
	openMovements: initialOpenMovements(),

	finishMovement: (id, input) => {
		const movement = get().openMovements.find((candidate) => candidate.id === id)
		if (!movement) return null
		const result = useCaptureStore.getState().commitMovement({
			type: movement.type,
			fromNodeId: movement.fromNodeId,
			toNodeId: movement.toNodeId,
			volumeM3: input.volumeM3,
			startedAt: movement.startedAt,
			at: input.endedAt,
		})
		if (result.status === CommitStatus.COMMITTED) {
			set({ openMovements: get().openMovements.filter((candidate) => candidate.id !== id) })
		}
		return result
	},
}))
