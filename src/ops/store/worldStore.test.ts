import { beforeEach, describe, expect, it } from "vitest"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld, WorkOrder } from "@/ops/lib/domain"
import { useOpsStore } from "./worldStore"

const seedWorld = seedData as unknown as PipelineWorld

const order: WorkOrder = {
	...seedWorld.workOrders[0],
	id: "WO-9999",
	otNumber: "OT-PASOALTO-0099",
}

beforeEach(() => useOpsStore.setState({ world: seedWorld, loaded: true }))

describe("useOpsStore.addWorkOrder", () => {
	it("appends the order without mutating the previous world", () => {
		useOpsStore.getState().addWorkOrder(order)
		const world = useOpsStore.getState().world!
		expect(world.workOrders).toHaveLength(seedWorld.workOrders.length + 1)
		expect(world.workOrders.at(-1)).toEqual(order)
		expect(seedWorld.workOrders).toHaveLength(19)
		expect(world.equipment).toBe(seedWorld.equipment)
	})

	it("ignores an order whose id already exists", () => {
		useOpsStore.getState().addWorkOrder(order)
		const after = useOpsStore.getState().world
		useOpsStore.getState().addWorkOrder({ ...order, description: "otra" })
		expect(useOpsStore.getState().world).toBe(after)
	})

	it("does nothing while no world is loaded", () => {
		useOpsStore.setState({ world: null })
		useOpsStore.getState().addWorkOrder(order)
		expect(useOpsStore.getState().world).toBeNull()
	})
})
