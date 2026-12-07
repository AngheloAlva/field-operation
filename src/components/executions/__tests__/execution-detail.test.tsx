// @vitest-environment jsdom
/**
 * Execution detail (S7): next to the request link of a converted finding, the
 * work order raised from it is linked too.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"

vi.mock("next/navigation", () => ({
	useSearchParams: vi.fn(() => new URLSearchParams()),
	useRouter: vi.fn(() => ({ replace: vi.fn(), push: vi.fn() })),
	usePathname: vi.fn(() => "/ejecuciones"),
}))
vi.mock("@/components/executions/execution-trace-map", () => ({ ExecutionTraceMap: () => null }))
vi.mock("@/components/elevation-profile", () => ({ ElevationProfile: () => null }))

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { useAppStore } from "@/lib/store"
import { useOpsStore } from "@/ops/store/worldStore"
import { draftWorkOrderFromRequest } from "@/integration/work-orders"
import { ExecutionDetail } from "../execution-detail"

const seedWorld = seedData as unknown as PipelineWorld
const initialApp = useAppStore.getState()

beforeEach(() => {
	useAppStore.setState(initialApp, true)
	useOpsStore.setState({ world: seedWorld, loaded: true })
})
afterEach(cleanup)

function convertFirstOpenFinding() {
	const finding = useAppStore.getState().findings.find((f) => f.status === "OPEN")!
	useAppStore.getState().convertFindingToWorkRequest(finding.id)
	const state = useAppStore.getState()
	const request = state.workRequests.at(-1)!
	return { finding: state.findings.find((f) => f.id === finding.id)!, request }
}

describe("ExecutionDetail — work order link", () => {
	it("shows no OT link while the request has no work order", () => {
		const { finding } = convertFirstOpenFinding()
		render(<ExecutionDetail executionId={finding.executionId} />)
		expect(screen.queryByRole("link", { name: /^OT-/ })).toBeNull()
	})

	it("links the work order raised from the request", () => {
		const { finding, request } = convertFirstOpenFinding()
		const order = draftWorkOrderFromRequest({
			request,
			finding,
			checkpoint: null,
			world: seedWorld,
			now: "2026-07-31",
		})
		useOpsStore.getState().addWorkOrder(order)
		render(<ExecutionDetail executionId={finding.executionId} />)
		const link = screen.getByRole("link", { name: new RegExp(order.otNumber) })
		expect(link.getAttribute("href")).toBe(`/mantenimiento?tab=ordenes&focus=${order.equipmentId}`)
	})
})
