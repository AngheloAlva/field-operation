import { describe, expect, it } from "vitest"

import {
	selectPendingSyncCount,
	selectSimIntegrity,
	SIM_STOPS,
	useSimulationStore,
} from "@/lib/store/simulation"

/**
 * End-to-end walk of the guided demo (§6.4): offline queue at the start,
 * deferred sync on regained signal, the finding beat, and a clean reset.
 */
describe("field simulation walkthrough", () => {
	it("walks the guided demo end to end deterministically", () => {
		const store = useSimulationStore
		store.getState().reset()

		expect(SIM_STOPS.length).toBeGreaterThan(5)
		const offline = SIM_STOPS.filter((s) => !s.online)
		expect(offline.length).toBeGreaterThan(0)
		expect(SIM_STOPS[0].online).toBe(false)

		// Step 1-2: start and do the first stop manually.
		store.getState().start()
		expect(store.getState().phase).toBe("scan")
		store.getState().scan()
		expect(store.getState().phase).toBe("checklist")
		const draft = store.getState().draft
		expect(draft?.verdict).toBe("VERIFIED")
		expect(draft?.syncedAt).toBeNull() // offline capture queues
		store.getState().capturePhoto()
		store.getState().submitChecklist()
		expect(store.getState().checkIns).toHaveLength(1)
		expect(selectPendingSyncCount(store.getState())).toBe(1)

		// Step 3: fast-forward until signal recovery.
		store.getState().autoAdvance()
		const s1 = store.getState()
		expect(s1.phase).toBe("scan")
		expect(SIM_STOPS[s1.stopIndex].online).toBe(true)
		expect(selectPendingSyncCount(s1)).toBe(0)
		// Every offline capture synced later than it was scanned.
		const deferred = s1.checkIns.filter(
			(c) => !SIM_STOPS.find((st) => st.stopId === c.stopId)!.online
		)
		expect(deferred.length).toBe(offline.length)
		for (const c of deferred) {
			expect(c.syncedAt).not.toBeNull()
			expect(Date.parse(c.syncedAt!)).toBeGreaterThan(Date.parse(c.scannedAt))
		}

		// Step 4: fail the critical item at the first online stop → finding.
		store.getState().scan()
		expect(store.getState().draft?.syncedAt).not.toBeNull() // online: immediate sync
		store.getState().capturePhoto()
		store.getState().setAnswer("fi-faja-3", "true")
		store.getState().submitChecklist()
		expect(store.getState().phase).toBe("finding")
		store.getState().submitFinding("Excavación no autorizada visible.")
		expect(store.getState().findings).toHaveLength(1)

		// Finish the round.
		store.getState().autoAdvance()
		const end = store.getState()
		expect(end.phase).toBe("summary")
		expect(end.checkIns).toHaveLength(SIM_STOPS.length)
		expect(end.checkIns.every((c) => c.syncedAt !== null)).toBe(true)
		expect(end.checkIns.every((c) => c.verdict === "VERIFIED")).toBe(true)
		expect(selectSimIntegrity(end)).toBe(100)

		// Reset restores the pristine state.
		store.getState().reset()
		expect(store.getState().phase).toBe("briefing")
		expect(store.getState().checkIns).toHaveLength(0)
	})
})
