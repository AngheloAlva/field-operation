import { describe, expect, it } from "vitest"

import { itemsOfForm } from "@/lib/domain/forms"
import { useAppStore } from "@/lib/store"

/**
 * Wiring checks of the admin mutation actions over the seeded dataset.
 * The rules themselves are covered in lib/domain; here we only verify the
 * store applies them and keeps the flat dataset linked both ways.
 */
describe("app store — admin mutations", () => {
	it("edits a form item and bumps the form version once per session", () => {
		const store = useAppStore
		const form = store.getState().forms[0]
		const before = itemsOfForm(store.getState().formItems, form.id)

		store.getState().updateFormItem(before[0].id, { label: "Etiqueta editada" })
		expect(store.getState().forms[0].version).toBe(form.version + 1)

		store.getState().addFormItem(form.id)
		// Second edit of the same form: no further version bump.
		expect(store.getState().forms[0].version).toBe(form.version + 1)
		const after = itemsOfForm(store.getState().formItems, form.id)
		expect(after).toHaveLength(before.length + 1)
		expect(after[0].label).toBe("Etiqueta editada")
	})

	it("creates a checkpoint at a coordinate and edits its fields", () => {
		const store = useAppStore
		const id = store.getState().addCheckpoint({ latitude: -34.2, longitude: -69.9 })
		const created = store.getState().checkpoints.find((c) => c.id === id)!
		expect(created.code).toMatch(/^CP-N\d{2}$/)

		store.getState().updateCheckpoint(id, { label: "Punto de prueba", radiusM: 75 })
		const updated = store.getState().checkpoints.find((c) => c.id === id)!
		expect(updated.label).toBe("Punto de prueba")
		expect(updated.radiusM).toBe(75)
	})

	it("reorders route stops keeping orders dense", () => {
		const store = useAppStore
		const routeId = store.getState().routes[0].id
		const stopsOf = () =>
			store
				.getState()
				.routeStops.filter((s) => s.routeId === routeId)
				.sort((a, b) => a.order - b.order)
		const [first, second] = stopsOf()

		store.getState().moveRouteStop(second.id, "up")
		const after = stopsOf()
		expect(after[0].id).toBe(second.id)
		expect(after[1].id).toBe(first.id)
		expect(after.map((s) => s.order)).toEqual([...after.map((_, i) => i + 1)].slice(0, after.length))
	})

	it("converts an open finding into a NEW work request linked both ways", () => {
		const store = useAppStore
		const finding = store.getState().findings.find((f) => f.status === "OPEN")!
		const countBefore = store.getState().workRequests.length

		store.getState().convertFindingToWorkRequest(finding.id, {
			title: "Reparar señalización",
			priority: "HIGH",
			assigneeId: "person-asoto",
		})

		const workRequests = store.getState().workRequests
		expect(workRequests).toHaveLength(countBefore + 1)
		const created = workRequests.at(-1)!
		expect(created.status).toBe("NEW")
		expect(created.priority).toBe("HIGH")
		expect(created.findingId).toBe(finding.id)
		const converted = store.getState().findings.find((f) => f.id === finding.id)!
		expect(converted.status).toBe("CONVERTED")
		expect(converted.workRequestId).toBe(created.id)

		// Converting again is a no-op.
		store.getState().convertFindingToWorkRequest(finding.id)
		expect(store.getState().workRequests).toHaveLength(countBefore + 1)

		// The status flow advances and terminates at DONE.
		store.getState().advanceWorkRequest(created.id)
		expect(store.getState().workRequests.at(-1)!.status).toBe("SCHEDULED")
	})
})
