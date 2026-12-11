// @vitest-environment jsdom
/**
 * With the patrol switch off (the shipped default) the operations pages show
 * no link or mention of rounds, findings or patrol routes.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"

vi.mock("next/navigation", () => ({
	useParams: vi.fn(),
	useSearchParams: vi.fn(() => new URLSearchParams()),
	useRouter: vi.fn(() => ({ replace: vi.fn() })),
	usePathname: vi.fn(() => "/linea"),
	notFound: vi.fn(() => {
		throw new Error("NEXT_NOT_FOUND")
	}),
}))

import { useParams } from "next/navigation"
import EquipmentPage from "@/app/equipos/[id]/page"
import { topLevelStations } from "@/integration/places"
import { isPatrolPath, PATRULLAJE_HABILITADO } from "@/lib/features"
import { ReadingDetail } from "@/ops/components/cathodic/ReadingDetail"
import { WorkOrderList } from "@/ops/components/maintenance/WorkOrderList"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld, WorkOrder } from "@/ops/lib/domain"
import { EntityType, useSelectionStore } from "@/ops/store/selectionStore"
import { useOpsStore } from "@/ops/store/worldStore"

const world = seedData as unknown as PipelineWorld

function patrolLinks(): string[] {
	return screen
		.queryAllByRole("link")
		.map((link) => link.getAttribute("href") ?? "")
		.filter((href) => isPatrolPath(href.split("?")[0]))
}

beforeEach(() => {
	useSelectionStore.getState().clearSelection()
	useOpsStore.setState({ world, loaded: true })
})

afterEach(cleanup)

describe("operations pages with patrol hidden", () => {
	it("runs against the shipped switch", () => {
		expect(PATRULLAJE_HABILITADO).toBe(false)
	})

	it("cathodic detail drops the next-round attention line and its /terreno link", () => {
		render(<ReadingDetail world={world} />)
		act(() => useSelectionStore.getState().selectEntity("34:SEG-0002", EntityType.CATHODIC_POINT))
		expect(screen.getByText("Historial de potencial")).toBeTruthy()
		expect(screen.queryByText(/ronda/i)).toBeNull()
		expect(patrolLinks()).toEqual([])
	})

	it("a work order born from a patrol finding shows no origin line", () => {
		const fromPatrol: WorkOrder = {
			...world.workOrders[0],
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
		render(<WorkOrderList world={{ ...world, workOrders: [fromPatrol] }} />)
		expect(screen.getByText("OT-PASOALTO-0098")).toBeTruthy()
		expect(screen.queryByText(/hallazgo|ronda/i)).toBeNull()
		expect(patrolLinks()).toEqual([])
	})

	it("equipment detail has no patrol rounds panel", () => {
		const station = topLevelStations(world.stations).find((s) => s.name.endsWith("Río Claro"))!
		const equipment = world.equipment.find((e) => e.stationId === station.id)!
		vi.mocked(useParams).mockReturnValue({ id: equipment.id })
		render(<EquipmentPage />)
		expect(screen.getByText("Flujo de la estación")).toBeTruthy()
		expect(screen.queryByText(/rondas/i)).toBeNull()
		expect(patrolLinks()).toEqual([])
	})
})

describe("seed work orders", () => {
	it("none was born from a patrol finding", () => {
		expect(world.workOrders.filter((wo) => wo.origin)).toEqual([])
	})
})
