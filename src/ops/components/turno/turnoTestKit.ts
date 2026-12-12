/**
 * Shared TEST helpers for the shift screen: put every store back in the state
 * the demo opens with (18:00 of the demo day, afternoon crew declared, hourly
 * control filled up to 17:00 with 16:00 missing).
 * Imported only by *.test.tsx files, never by production code.
 */

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { resetDemoClock } from "@/ops/lib/clock"
import { withDemoShift } from "@/ops/lib/turno/demoShift"
import { demoOpenMovements } from "@/ops/lib/turno/movements"
import { INITIAL_CAPTURE_SLICE, demoCaptureSlice, useCaptureStore } from "@/ops/store/captureStore"
import { INITIAL_SLICE, useSimulationStore } from "@/ops/store/simulationStore"
import { useTurnoStore } from "@/ops/store/turnoStore"
import { useOpsStore } from "@/ops/store/worldStore"

export const HOUR_16 = "2026-07-31T16:00:00.000Z"
export const HOUR_17 = "2026-07-31T17:00:00.000Z"
export const HOUR_18 = "2026-07-31T18:00:00.000Z"

export function resetDemoStores(): PipelineWorld {
	resetDemoClock()
	const world = withDemoShift(seedData as unknown as PipelineWorld)
	useOpsStore.setState({ world, loaded: true })
	useSimulationStore.setState(INITIAL_SLICE)
	useSimulationStore.getState().init(world)
	useCaptureStore.setState({ ...INITIAL_CAPTURE_SLICE, ...demoCaptureSlice(world) })
	useTurnoStore.setState({ openMovements: demoOpenMovements(world) })
	return world
}
