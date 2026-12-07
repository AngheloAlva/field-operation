// @vitest-environment jsdom
/**
 * Finding → request → work order (S7): the requests table creates an order in
 * Mantenimiento and then links to it.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { useAppStore } from "@/lib/store"
import { useOpsStore } from "@/ops/store/worldStore"
import { WorkRequestsTable } from "./work-requests-table"

const seedWorld = seedData as unknown as PipelineWorld
const initialApp = useAppStore.getState()

beforeEach(() => {
	useAppStore.setState(initialApp, true)
	useOpsStore.setState({ world: seedWorld, loaded: true })
	const open = useAppStore.getState().findings.find((f) => f.status === "OPEN")!
	useAppStore.getState().convertFindingToWorkRequest(open.id)
})

afterEach(cleanup)

describe("WorkRequestsTable — work order link", () => {
	it("offers to create a work order for a request that has none", () => {
		render(<WorkRequestsTable />)
		expect(
			screen.getAllByRole("button", { name: "Crear orden de trabajo" }).length
		).toBeGreaterThan(0)
	})

	it("creates the order from the dialog and then shows its OT link", () => {
		render(<WorkRequestsTable />)
		const request = useAppStore.getState().workRequests.at(-1)!
		const row = screen.getByText(request.code).closest("tr")!
		fireEvent.click(within(row).getByRole("button", { name: "Crear orden de trabajo" }))

		const dialog = screen.getByRole("dialog")
		const select = within(dialog).getByLabelText("Equipo") as HTMLSelectElement
		expect(select.value).not.toBe("")
		const equipmentId = select.value
		fireEvent.click(within(dialog).getByRole("button", { name: "Crear orden" }))

		const orders = useOpsStore.getState().world!.workOrders
		expect(orders).toHaveLength(seedWorld.workOrders.length + 1)
		const created = orders.at(-1)!
		expect(created.origin?.workRequestId).toBe(request.id)
		expect(created.equipmentId).toBe(equipmentId)

		const link = within(screen.getByText(request.code).closest("tr")!).getByRole("link", {
			name: new RegExp(created.otNumber),
		})
		expect(link.getAttribute("href")).toBe(`/mantenimiento?tab=ordenes&focus=${equipmentId}`)
		expect(
			within(screen.getByText(request.code).closest("tr")!).queryByRole("button", {
				name: "Crear orden de trabajo",
			})
		).toBeNull()
	})

	it("cancel leaves the world untouched", () => {
		render(<WorkRequestsTable />)
		fireEvent.click(screen.getAllByRole("button", { name: "Crear orden de trabajo" })[0])
		fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }))
		expect(useOpsStore.getState().world).toBe(seedWorld)
	})
})
