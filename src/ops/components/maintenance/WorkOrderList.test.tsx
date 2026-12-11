// @vitest-environment jsdom
/**
 * WorkOrderList (S7): orders raised from a patrol finding show where they
 * came from and link back to the round and the work request.
 */

import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"

// These cases describe the demo with patrol enabled; the hidden state is
// covered in src/integration/patrol-hidden.test.tsx.
vi.mock("@/lib/features", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/features")>()),
	PATRULLAJE_HABILITADO: true,
}))

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld, WorkOrder } from "@/ops/lib/domain"
import { WorkOrderList } from "./WorkOrderList"

const seedWorld = seedData as unknown as PipelineWorld
afterEach(cleanup)

const fromPatrol: WorkOrder = {
	...seedWorld.workOrders[0],
	id: "WO-9998",
	otNumber: "OT-PASOALTO-0098",
	origin: {
		kind: "PATROL_FINDING",
		findingId: "fnd-1",
		executionId: "exe-0293",
		workRequestId: "wr-1",
		workRequestCode: "SOL-2026-0001",
	},
}

describe("WorkOrderList — origin", () => {
	it("shows 'Origen: hallazgo de ronda' linking to the round and the request", () => {
		render(<WorkOrderList world={{ ...seedWorld, workOrders: [fromPatrol] }} />)
		expect(screen.getByText(/Origen: hallazgo de ronda/).textContent).toContain("exe-0293")
		expect(screen.getByRole("link", { name: "exe-0293" }).getAttribute("href")).toBe(
			"/ejecuciones/exe-0293"
		)
		expect(screen.getByRole("link", { name: "SOL-2026-0001" }).getAttribute("href")).toBe(
			"/solicitudes"
		)
	})

	it("shows no origin line for orders without origin", () => {
		render(<WorkOrderList world={seedWorld} />)
		expect(screen.queryByText(/Origen:/)).toBeNull()
	})
})
