// @vitest-environment jsdom
/**
 * Render test for /mantenimiento: Spanish UI only, demo-date calendar, and the
 * work-order transitions wired to maintenanceStore.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react"
import { useSearchParams } from "next/navigation"

vi.mock("next/navigation", () => ({
	useSearchParams: vi.fn(() => new URLSearchParams()),
	useRouter: vi.fn(() => ({ replace: vi.fn() })),
	usePathname: vi.fn(() => "/mantenimiento"),
}))

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { useOpsStore } from "@/ops/store/worldStore"
import { useMaintenanceStore, MAINTENANCE_TAB } from "@/ops/store/maintenanceStore"
import MantenimientoPage from "./page"
import MantenimientoLayout from "./layout"

const seedWorld = seedData as unknown as PipelineWorld

const ENGLISH_ENUMS = [
	"CORRECTIVE",
	"PREVENTIVE",
	"PREDICTIVE",
	"HIGH",
	"OPEN",
	"DONE",
	"IN_PROGRESS",
]

function expectNoEnglishEnums() {
	for (const value of ENGLISH_ENUMS) {
		expect(screen.queryByText(value), value).toBeNull()
		expect(screen.queryByText(new RegExp(`\\b${value}\\b`)), value).toBeNull()
	}
}

beforeEach(() => {
	useOpsStore.setState({ world: seedWorld, loaded: true })
	useMaintenanceStore.setState({
		activeTab: MAINTENANCE_TAB.TABLERO,
		overrides: { workOrderStatuses: {}, completedTasks: {} },
		activeBoardFilter: {},
	})
})

afterEach(cleanup)

describe("MantenimientoPage", () => {
	it("opens the tab named in ?tab= (links from Solicitudes and the guided tour)", () => {
		vi.mocked(useSearchParams).mockReturnValueOnce(
			new URLSearchParams("tab=ordenes") as unknown as ReturnType<typeof useSearchParams>
		)
		render(<MantenimientoPage />)
		expect(useMaintenanceStore.getState().activeTab).toBe(MAINTENANCE_TAB.ORDENES)
	})

	it("ignores an unknown ?tab= value", () => {
		vi.mocked(useSearchParams).mockReturnValueOnce(
			new URLSearchParams("tab=otra") as unknown as ReturnType<typeof useSearchParams>
		)
		render(<MantenimientoPage />)
		expect(useMaintenanceStore.getState().activeTab).toBe(MAINTENANCE_TAB.TABLERO)
	})

	it("renders the Spanish title in the layout, above the equipment rail", () => {
		render(
			<MantenimientoLayout>
				<MantenimientoPage />
			</MantenimientoLayout>
		)
		const title = screen.getByRole("heading", { level: 1, name: "Mantenimiento" })
		const rail = screen.getByRole("complementary", { name: "Panel de equipos" })
		expect(title.compareDocumentPosition(rail) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
		expect(rail.contains(title)).toBe(false)
	})

	it("renders the three tabs", () => {
		render(<MantenimientoPage />)
		for (const name of ["Tablero", "Calendario", "Órdenes"]) {
			expect(screen.getByRole("tab", { name })).toBeTruthy()
		}
	})

	it("shows no English enum values on any tab", () => {
		render(<MantenimientoPage />)
		expectNoEnglishEnums()
		fireEvent.click(screen.getByRole("tab", { name: "Calendario" }))
		expectNoEnglishEnums()
		fireEvent.click(screen.getByRole("tab", { name: "Órdenes" }))
		expectNoEnglishEnums()
		expect(screen.getAllByText("En progreso").length).toBeGreaterThan(0)
		expect(screen.getAllByText("Preventiva").length).toBeGreaterThan(0)
	})

	it("opens the calendar on the demo month (julio 2026), not the real clock", () => {
		render(<MantenimientoPage />)
		fireEvent.click(screen.getByRole("tab", { name: "Calendario" }))
		expect(screen.getByRole("heading", { level: 2, name: "julio 2026" })).toBeTruthy()
		fireEvent.click(screen.getByRole("button", { name: "Mes siguiente" }))
		expect(screen.getByRole("heading", { level: 2, name: "agosto 2026" })).toBeTruthy()
	})

	it("starts a planned work order through maintenanceStore and updates its status", () => {
		render(<MantenimientoPage />)
		fireEvent.click(screen.getByRole("tab", { name: "Órdenes" }))
		const planned = seedWorld.workOrders.find((wo) => wo.status === "PLANNED")!
		const item = screen.getByText(planned.otNumber).closest("li")!
		fireEvent.click(within(item).getByRole("button", { name: "Iniciar" }))
		expect(useMaintenanceStore.getState().overrides.workOrderStatuses[planned.id]).toBe(
			"IN_PROGRESS"
		)
		expect(within(item).getByText("En progreso")).toBeTruthy()
	})
})
