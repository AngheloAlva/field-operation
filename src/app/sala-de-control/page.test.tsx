// @vitest-environment jsdom
/**
 * Integration tests for /sala-de-control (hero + capture mounted in the page).
 *
 * Covers:
 *   1. The CrudeMovementDiagram hero renders ABOVE the technical per-km
 *      schematic (FlowDiagram stays, demoted).
 *   2. The "+ Captura de datos" deck action opens/closes the CaptureDrawer.
 *   3. THE SEAM: a capture commit republishes the world through
 *      worldStore.loadWorld, which re-fires the page's init(world) effect.
 *      The init guard must soft-sync (keep captured levels + transport +
 *      sim clock) instead of wiping the live session.
 */

import { describe, it, expect, vi, beforeEach, afterEach, onTestFinished } from "vitest"
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react"

// ---------------------------------------------------------------------------
// Mock next/navigation — useFocusSync needs searchParams/router/pathname
// ---------------------------------------------------------------------------

vi.mock("next/navigation", () => ({
	useSearchParams: vi.fn(() => new URLSearchParams()),
	useRouter: vi.fn(() => ({ replace: vi.fn() })),
	usePathname: vi.fn(() => "/sala-de-control"),
}))

// ---------------------------------------------------------------------------
// Imports (after mocks)
// ---------------------------------------------------------------------------

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { useOpsStore } from "@/ops/store/worldStore"
import { useSimulationStore, INITIAL_SLICE } from "@/ops/store/simulationStore"
import { useCaptureStore, INITIAL_CAPTURE_SLICE, CommitStatus } from "@/ops/store/captureStore"
import { mockPinFor } from "@/ops/lib/capture/identity"
import ControlRoomPage from "./page"

afterEach(cleanup)

const seedWorld = seedData as unknown as PipelineWorld

// Real-seed identity + target tank (same data the demo uses)
const WORKSTATION_ID = "WST-0655" // control room workstation
const OPERATOR_ID = "OPR-0650" // María Soto
const TANK_ID = "TNK-0068" // tag TK-E201

beforeEach(() => {
	useOpsStore.setState({ world: seedWorld, loaded: true })
	useSimulationStore.setState(INITIAL_SLICE)
	useCaptureStore.setState(INITIAL_CAPTURE_SLICE)
})

describe("ControlRoomPage — hero + capture", () => {
	it("renders the hero diagram above the technical per-km schematic", () => {
		render(<ControlRoomPage />)

		const hero = screen.getByRole("region", { name: /diagrama de movimiento de crudo/i })
		const schematicLabel = screen.getByText("Esquemático técnico por km")

		expect(hero).toBeTruthy()
		expect(schematicLabel).toBeTruthy()
		// Hero precedes the demoted schematic in document order
		const position = hero.compareDocumentPosition(schematicLabel)
		expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
	})

	it("opens and closes the capture drawer from the page action", () => {
		render(<ControlRoomPage />)

		expect(screen.queryByRole("dialog", { name: /captura de datos/i })).toBeNull()

		fireEvent.click(screen.getByRole("button", { name: /captura de datos/i }))
		expect(screen.getByRole("dialog", { name: /captura de datos/i })).toBeTruthy()

		fireEvent.click(screen.getByRole("button", { name: /cerrar captura de datos/i }))
		expect(screen.queryByRole("dialog", { name: /captura de datos/i })).toBeNull()
	})

	it("a capture commit does NOT wipe the live session (init guard seam)", async () => {
		// Freeze the animation loop so the simulated clock only moves if the
		// page re-initialises the session (what this test guards against);
		// otherwise real frames advance it and the equality check below flakes.
		vi.stubGlobal("requestAnimationFrame", () => 0)
		vi.stubGlobal("cancelAnimationFrame", () => {})
		onTestFinished(() => {
			vi.unstubAllGlobals()
		})
		render(<ControlRoomPage />)

		// Live session: transport running at 60×
		await act(async () => {
			useSimulationStore.getState().start()
			useSimulationStore.getState().setSpeed(60)
		})
		const timeBefore = useSimulationStore.getState().simulatedTime
		expect(timeBefore).toBeGreaterThan(0)

		// Operator declares the roster and captures a TK-E201 reading with PIN.
		// This republishes the world (new reference) → the page's init effect
		// re-fires while mounted — the exact seam the page guards.
		await act(async () => {
			const roster = useCaptureStore.getState().declareRoster({
				workstationId: WORKSTATION_ID,
				operatorIds: [OPERATOR_ID],
			})
			expect(roster.ok).toBe(true)

			const result = useCaptureStore
				.getState()
				.commitTankReading(
					{ tankId: TANK_ID, levelM3: 28_000 },
					{ operatorId: OPERATOR_ID, pin: mockPinFor(OPERATOR_ID) }
				)
			expect(result.status).toBe(CommitStatus.COMMITTED)
		})

		const state = useSimulationStore.getState()
		// Captured level is live…
		expect(state.tankLevels[TANK_ID]).toBe(28_000)
		// …and the session survived the world republish: no re-init wipe
		expect(state.isRunning).toBe(true)
		expect(state.speedMultiplier).toBe(60)
		expect(state.simulatedTime).toBe(timeBefore)
		// The sim adopted the derived world (schedules see the capture)
		expect(state._world).toBe(useOpsStore.getState().world)
	})
})
