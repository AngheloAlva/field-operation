/**
 * Unit tests for simulationStore.
 * SR-003 — store logic (state transitions), not UI.
 * Uses Zustand's getState() directly to avoid React/component setup.
 */

import { describe, it, expect, beforeEach } from "vitest"
import {
	useSimulationStore,
	selectTankLevel,
	INITIAL_SLICE,
} from "./simulationStore"
import type { PipelineWorld } from "@/ops/lib/domain"

// ---------------------------------------------------------------------------
// Seed world fixture
// ---------------------------------------------------------------------------

function makeTank(id: string, level: number, capacity: number) {
	return {
		id,
		tag: id,
		stationId: "s1",
		capacityM3: capacity,
		currentLevelM3: level,
		heightMm: 0,
		product: "CRUD",
		apiGravity: 30,
		temperatureF: 77,
	}
}

const SEED_WORLD: PipelineWorld = {
	pipeline: {
		id: "p1",
		name: "Test",
		diameterInches: 16,
		totalLengthKm: 100,
		segments: [],
	},
	stations: [{ id: "s1", name: "Station 1", kind: "PUMP_STATION", km: 0, pipelineId: "p1" }],
	tanks: [makeTank("T-101", 5000, 10_000), makeTank("T-6010", 3000, 8_000)],
	shippers: [],
	equipment: [],
	movements: [
		{
			id: "m1",
			type: "PIPELINE",
			fromNodeId: "T-101",
			toNodeId: "T-6010",
			volumeGsvM3: 500,
			volume15CM3: 500,
			volume60FM3: 500,
			temperatureF: 77,
			apiGravity: 30,
			startedAt: "2026-06-01T10:00:00Z",
			endedAt: "2026-06-12T14:00:00Z",
		},
	],
	volumeTargets: [],
	maintenancePlans: [],
	workOrders: [],
	cathodicReadings: [],
	telemetry: [],
	custodyDifferences: [],
	operators: [],
	workstations: [],
	shiftRosters: [],
	shiftLogEntries: [],
	pipelineStoppages: [],
	emissionEntries: [],
	closingComments: [],
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getStore() {
	return useSimulationStore.getState()
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("simulationStore", () => {
	beforeEach(() => {
		// Reset the FULL store state (public + private fields) using INITIAL_SLICE.
		// Do NOT pass true (replace) — that would strip actions from the store.
		useSimulationStore.setState(INITIAL_SLICE)
	})

	// SR-003 Scenario 1 — Initial state (post-init)
	it("initializes state from world: seedLevels, simulatedTime from last movement", () => {
		getStore().init(SEED_WORLD)
		const state = getStore()
		expect(state.tankLevels["T-101"]).toBe(5000)
		expect(state.tankLevels["T-6010"]).toBe(3000)
		// simulatedTime should be the endedAt of the last movement
		const expectedTime = new Date("2026-06-12T14:00:00Z").getTime()
		expect(state.simulatedTime).toBe(expectedTime)
	})

	// SR-003 Scenario 3 — Reset is deterministic
	it("reset restores exact seed levels and simulatedTime after captures", () => {
		getStore().init(SEED_WORLD)
		const initialTime = getStore().simulatedTime
		const initialLevels = { ...getStore().tankLevels }

		// Mutate state through the capture path
		getStore().applyCapturedLevels({ "T-101": 6200, "T-6010": 100 })

		// Now reset
		getStore().reset()
		const afterReset = getStore()

		expect(afterReset.simulatedTime).toBe(initialTime)
		expect(afterReset.tankLevels["T-101"]).toBe(initialLevels["T-101"])
		expect(afterReset.tankLevels["T-6010"]).toBe(initialLevels["T-6010"])
	})

	// SR-003 Scenario 4 — Reset is idempotent
	it("reset called twice produces identical state", () => {
		getStore().init(SEED_WORLD)
		getStore().applyCapturedLevels({ "T-101": 6200 })

		getStore().reset()
		const firstReset = { ...getStore().tankLevels, time: getStore().simulatedTime }

		getStore().reset()
		const secondReset = { ...getStore().tankLevels, time: getStore().simulatedTime }

		expect(secondReset).toEqual(firstReset)
	})

	// SR-003 Scenario 5 — Per-tank selector isolation
	it("selectTankLevel selector only changes value for the subscribed tank", () => {
		getStore().init(SEED_WORLD)

		const levelT101Before = selectTankLevel("T-101")(getStore())
		const levelT6010Before = selectTankLevel("T-6010")(getStore())

		// Manually update only T-101
		useSimulationStore.setState((s) => ({
			tankLevels: { ...s.tankLevels, "T-101": s.tankLevels["T-101"] + 100 },
		}))

		const levelT101After = selectTankLevel("T-101")(getStore())
		const levelT6010After = selectTankLevel("T-6010")(getStore())

		// T-101 changed
		expect(levelT101After).toBe(levelT101Before + 100)
		// T-6010 unchanged — selector returns the same value
		expect(levelT6010After).toBe(levelT6010Before)
	})

	// Fix 5 — private field isolation: private fields must be reset between tests
	it("private fields (_seedLevels, _world, _seedTime, _tankCapacities) are reset by beforeEach", () => {
		// After beforeEach, all private fields should match INITIAL_SLICE
		const state = getStore()
		expect(state._seedLevels).toEqual({})
		expect(state._world).toBeNull()
		expect(state._seedTime).toBe(0)
		expect(state._tankCapacities).toEqual({})
	})

	it("init in one test does not leak _seedLevels to the next test", () => {
		// This test verifies that the previous test's init (with SEED_WORLD) does not
		// persist into this test — beforeEach must reset private fields.
		const state = getStore()
		// _seedLevels must be empty because beforeEach resets via INITIAL_SLICE
		expect(Object.keys(state._seedLevels)).toHaveLength(0)
		expect(state._world).toBeNull()
	})

	// MV-9 — capture integration: applyCapturedLevels
	it("applyCapturedLevels sets absolute levels for the given tanks only", () => {
		getStore().init(SEED_WORLD)
		getStore().applyCapturedLevels({ "T-101": 6200 })
		expect(getStore().tankLevels["T-101"]).toBe(6200)
		// Other tanks untouched
		expect(getStore().tankLevels["T-6010"]).toBe(3000)
	})

	it("applyCapturedLevels clamps to [0, capacity] and does not reset seed levels", () => {
		getStore().init(SEED_WORLD)
		const seedBefore = { ...getStore()._seedLevels }
		getStore().applyCapturedLevels({ "T-101": 999_999, "T-6010": -50 })
		// T-101 capacity is 10 000; negative levels clamp to 0
		expect(getStore().tankLevels["T-101"]).toBe(10_000)
		expect(getStore().tankLevels["T-6010"]).toBe(0)
		// reset() must still restore the original seed
		expect(getStore()._seedLevels).toEqual(seedBefore)
		getStore().reset()
		expect(getStore().tankLevels["T-101"]).toBe(5000)
	})

	// Fix 4 — SR-014 isolation contract at the selector level
	// Proves that selectTankLevel is a pure per-tank projection: when only T-A's
	// level changes, T-B's selector output is unchanged (Object.is stable).
	// NOTE: This tests the selector layer because React Testing Library is not
	// installed. The render-isolation contract (O(1) re-renders per changed tank)
	// is guaranteed when components use these fine-grained selectors — if the
	// selector value is Object.is-equal, Zustand never triggers a re-render.
	it("SR-014: selectTankLevel for T-B is unchanged when only T-A level changes", () => {
		getStore().init(SEED_WORLD)

		// Capture initial selector results for both tanks
		const initialA = selectTankLevel("T-101")(getStore())
		const initialB = selectTankLevel("T-6010")(getStore())

		// Track selector output changes via raw subscribe (no middleware needed)
		let bChangedCount = 0
		let aChangedCount = 0
		let prevA = initialA
		let prevB = initialB

		const unsub = useSimulationStore.subscribe((state) => {
			const nextA = selectTankLevel("T-101")(state)
			const nextB = selectTankLevel("T-6010")(state)
			if (!Object.is(nextA, prevA)) {
				aChangedCount++
				prevA = nextA
			}
			if (!Object.is(nextB, prevB)) {
				bChangedCount++
				prevB = nextB
			}
		})

		// Mutate only T-101 by 500 m³
		useSimulationStore.setState((s) => ({
			tankLevels: { ...s.tankLevels, "T-101": s.tankLevels["T-101"] + 500 },
		}))

		unsub()

		// T-101 selector output changed exactly once
		expect(aChangedCount).toBe(1)
		// T-6010 selector output must NOT have changed
		expect(bChangedCount).toBe(0)

		// Sanity: initial capture was valid
		expect(initialA).toBeGreaterThan(0)
		expect(initialB).toBeGreaterThan(0)
	})

	// -------------------------------------------------------------------------
	// MV-14 — init guard: re-init with a world DERIVED from the same seed
	// (capture commits / roster declarations republish the world through
	// worldStore.loadWorld) must NOT wipe live session state. Derived worlds
	// preserve the `pipeline` object reference through object spreads — that is
	// the lineage marker.
	// -------------------------------------------------------------------------
	describe("init guard — same-seed re-init (MV-14)", () => {
		/** World derived the way captureStore derives it: spread + tank update. */
		function deriveWorld(overrides: Partial<PipelineWorld> = {}): PipelineWorld {
			return { ...SEED_WORLD, ...overrides }
		}

		it("re-init with a derived world preserves captured levels and the reference instant", () => {
			getStore().init(SEED_WORLD)
			// Operator capture applied to the live state (captureStore path)
			getStore().applyCapturedLevels({ "T-101": 4444 })
			const timeBefore = getStore().simulatedTime

			// captureStore publishes a derived world (same pipeline reference)
			const derived = deriveWorld({
				tanks: SEED_WORLD.tanks.map((t) =>
					t.id === "T-6010" ? { ...t, currentLevelM3: 4200 } : t
				),
			})
			getStore().init(derived)

			const state = getStore()
			// Live state survives: no reset of levels or reference instant
			expect(state.tankLevels["T-101"]).toBe(4444)
			expect(state.simulatedTime).toBe(timeBefore)
		})

		it("re-init with a derived world adopts it for schedule derivation and capacities", () => {
			getStore().init(SEED_WORLD)

			const derived = deriveWorld({
				tanks: [...SEED_WORLD.tanks, makeTank("T-999", 700, 1_000)],
			})
			getStore().init(derived)

			const state = getStore()
			// The new world is the one future schedules are derived from
			expect(state._world).toBe(derived)
			// A tank unseen at full-init is tracked with its seed level…
			expect(state.tankLevels["T-999"]).toBe(700)
			// …and its capacity clamps subsequent captures
			getStore().applyCapturedLevels({ "T-999": 5_000 })
			expect(getStore().tankLevels["T-999"]).toBe(1_000)
		})

		it("re-init with a derived world keeps the original seed snapshot for reset()", () => {
			getStore().init(SEED_WORLD)
			getStore().applyCapturedLevels({ "T-6010": 4200 })

			const derived = deriveWorld({
				tanks: SEED_WORLD.tanks.map((t) =>
					t.id === "T-6010" ? { ...t, currentLevelM3: 4200 } : t
				),
			})
			getStore().init(derived)

			expect(getStore()._seedLevels["T-6010"]).toBe(3000)
			getStore().reset()
			expect(getStore().tankLevels["T-6010"]).toBe(3000)
		})

		it("init with a world from a DIFFERENT seed performs a full re-init", () => {
			getStore().init(SEED_WORLD)
			getStore().applyCapturedLevels({ "T-101": 4444 })

			// A genuinely new seed: fresh pipeline object (new lineage)
			const otherWorld: PipelineWorld = {
				...SEED_WORLD,
				pipeline: { ...SEED_WORLD.pipeline, id: "p2" },
				tanks: [makeTank("T-101", 1000, 10_000)],
			}
			getStore().init(otherWorld)

			const state = getStore()
			expect(state.tankLevels["T-101"]).toBe(1000)
			expect(state._seedLevels["T-101"]).toBe(1000)
		})
	})
})
