/**
 * Live-data store.
 * SR-003: tankLevels, activeFlows, simulatedTime.
 * Holds the current state of the dataset: levels change only through
 * applyCapturedLevels, and nothing advances on its own.
 */

import { create } from "zustand"
import { useShallow } from "zustand/react/shallow"
import type { PipelineWorld } from "@/ops/lib/domain"
import { deriveFlowSchedule } from "@/ops/lib/simulation/flow"
import type { ActiveFlow, SimulationState } from "@/ops/lib/simulation/types"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SimulationSlice extends SimulationState {
	// Internal snapshot for deterministic reset
	_seedLevels: Record<string, number>
	_seedTime: number
	// Tank capacity map for clamping captured levels
	_tankCapacities: Record<string, { capacityM3: number }>
	// World reference for deriveFlowSchedule
	_world: PipelineWorld | null
}

interface SimulationActions {
	init: (world: PipelineWorld) => void
	reset: () => void
	/**
	 * Apply operator-captured absolute levels (m³) to the live state.
	 * MV-9 integration hook for captureStore: a committed capture must be
	 * visible to the live gauges immediately, without a full re-init.
	 * Values are clamped to [0, capacity]. Seed levels are untouched, so
	 * reset() still restores the original seed.
	 */
	applyCapturedLevels: (levels: Record<string, number>) => void
}

type SimulationStore = SimulationSlice & SimulationActions

// ---------------------------------------------------------------------------
// Initial state
// ---------------------------------------------------------------------------

export const INITIAL_SLICE: SimulationSlice = {
	simulatedTime: 0,
	tankLevels: {},
	activeFlows: [],
	_seedLevels: {},
	_seedTime: 0,
	_tankCapacities: {},
	_world: null,
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useSimulationStore = create<SimulationStore>((set, get) => ({
	...INITIAL_SLICE,

	// -------------------------------------------------------------------
	// init — capture seed snapshot and compute initial activeFlows
	//
	// MV-14 guard: captureStore republishes the world through
	// worldStore.loadWorld() on every commit/roster declaration, which
	// re-fires the control room's `init(world)` effect. Worlds DERIVED from the
	// same seed preserve the `pipeline` object reference through spreads —
	// that lineage marker distinguishes "same session, new derived world"
	// (soft sync: keep live state) from "genuinely new seed" (full init).
	// -------------------------------------------------------------------
	init: (world) => {
		const prev = get()

		if (prev._world !== null && prev._world.pipeline === world.pipeline) {
			// Soft sync — adopt the new world for schedule derivation without
			// wiping captured levels, the reference instant,
			// or the original seed snapshot (reset() still restores the seed).
			const nextLevels = { ...prev.tankLevels }
			const tankCapacities: Record<string, { capacityM3: number }> = {}
			for (const tank of world.tanks) {
				tankCapacities[tank.id] = { capacityM3: tank.capacityM3 }
				if (!(tank.id in nextLevels)) nextLevels[tank.id] = tank.currentLevelM3
			}
			const activeFlows = deriveFlowSchedule(world, prev.simulatedTime, nextLevels)

			set({
				tankLevels: nextLevels,
				activeFlows,
				_tankCapacities: tankCapacities,
				_world: world,
			})
			return
		}

		const tankLevels: Record<string, number> = {}
		const tankCapacities: Record<string, { capacityM3: number }> = {}

		for (const tank of world.tanks) {
			tankLevels[tank.id] = tank.currentLevelM3
			tankCapacities[tank.id] = { capacityM3: tank.capacityM3 }
		}

		// simulatedTime = fixed reference instant of the dataset: endedAt of the
		// latest completed movement.
		// Fallback: current Date.now() if no ended movements exist.
		const endedTimes = world.movements
			.filter((m) => m.endedAt)
			.map((m) => new Date(m.endedAt!).getTime())

		const simulatedTime = endedTimes.length > 0 ? Math.max(...endedTimes) : Date.now()

		const activeFlows = deriveFlowSchedule(world, simulatedTime, tankLevels)

		set({
			tankLevels,
			_seedLevels: { ...tankLevels },
			_seedTime: simulatedTime,
			simulatedTime,
			activeFlows,
			_tankCapacities: tankCapacities,
			_world: world,
		})
	},

	// -------------------------------------------------------------------
	// reset — restore seed snapshot
	// -------------------------------------------------------------------
	reset: () => {
		const { _seedLevels, _seedTime, _world } = get()
		const tankLevels = { ..._seedLevels }
		const activeFlows = _world ? deriveFlowSchedule(_world, _seedTime, tankLevels) : []

		set({
			simulatedTime: _seedTime,
			tankLevels,
			activeFlows,
		})
	},

	// -------------------------------------------------------------------
	// applyCapturedLevels — MV-9 capture integration (see SimulationActions)
	// -------------------------------------------------------------------
	applyCapturedLevels: (levels) => {
		const { tankLevels, _tankCapacities } = get()
		const next = { ...tankLevels }
		for (const [tankId, level] of Object.entries(levels)) {
			const capacity = _tankCapacities[tankId]?.capacityM3
			const floored = Math.max(level, 0)
			next[tankId] = capacity !== undefined ? Math.min(floored, capacity) : floored
		}
		set({ tankLevels: next })
	},
}))

// ---------------------------------------------------------------------------
// Per-tank selector factory — SR-003 req 9, SR-014
// Returns a selector function (state) => number for fine-grained subscription.
// ---------------------------------------------------------------------------

/**
 * Create a stable selector for a single tank's level.
 * Used in FlowDiagram / TankGauge to avoid coarse subscriptions.
 *
 * @example
 *   const level = useSimulationStore(selectTankLevel("T-101"));
 */
export function selectTankLevel(tankId: string): (state: SimulationStore) => number {
	return (state) => state.tankLevels[tankId] ?? 0
}

// ---------------------------------------------------------------------------
// Typed convenience hooks (add more as needed by UI components)
// ---------------------------------------------------------------------------

/** Fine-grained selector for activeFlows (uses shallow equality). */
export function useActiveFlows(): ActiveFlow[] {
	return useSimulationStore(useShallow((state) => state.activeFlows))
}

/** Fine-grained selector for the dataset reference instant (epoch ms). */
export function useSimulatedTime(): number {
	return useSimulationStore((state) => state.simulatedTime)
}
