import { create } from "zustand"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld, WorkOrder } from "@/ops/lib/domain"
import { withDemoShift } from "@/ops/lib/turno/demoShift"

// ---------------------------------------------------------------------------
// State shape
// ---------------------------------------------------------------------------

interface WorldState {
	world: PipelineWorld | null
	loaded: boolean
}

interface WorldActions {
	loadWorld: (world: PipelineWorld) => void
	hydrate: (world: PipelineWorld) => void
	/** Appends a work order raised outside the generator (session only); duplicate ids are ignored. */
	addWorkOrder: (order: WorkOrder) => void
}

type WorldStore = WorldState & WorldActions

// ---------------------------------------------------------------------------
// Store — initialized with bundled seed so the world is available on first
// render (both SSR and client) without any async step.
//
// Deliberate divergence from spec scenario S-015-A (world starts null until
// loadWorld): eager seed initialization lets the static prerender contain
// real KPI values instead of a loading state. The null branch remains in the
// type for future non-seed worlds (e.g., regenerated or fetched data).
// ---------------------------------------------------------------------------

export const useOpsStore = create<WorldStore>((set) => ({
	// The seed plus the roster of the shift in course when the demo opens.
	world: withDemoShift(seedData as unknown as PipelineWorld),
	loaded: true,

	loadWorld: (world) => set({ world, loaded: true }),
	hydrate: (world) => set({ world, loaded: true }),
	addWorkOrder: (order) =>
		set((state) => {
			const { world } = state
			if (!world || world.workOrders.some((o) => o.id === order.id)) return state
			return { world: { ...world, workOrders: [...world.workOrders, order] } }
		}),
}))

// ---------------------------------------------------------------------------
// Typed selectors
// ---------------------------------------------------------------------------

/** Returns the current world. Always populated from the bundled seed. */
export function useWorld(): PipelineWorld | null {
	return useOpsStore((state) => state.world)
}

/** Returns true once the world is loaded (always true after module init). */
export function useWorldLoaded(): boolean {
	return useOpsStore((state) => state.loaded)
}
