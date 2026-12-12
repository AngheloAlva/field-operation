// @vitest-environment jsdom
/**
 * Render tests for /equipos/[id]: hooks order across null → hydrated worlds,
 * not-found for unknown ids, the maintenance hours exhibit with capture
 * provenance, the latest patrol rounds at the station, and Spanish-only UI.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, act, cleanup, within } from "@testing-library/react"

// These cases describe the demo with patrol enabled; the hidden state is
// covered in src/integration/patrol-hidden.test.tsx.
vi.mock("@/lib/features", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/features")>()),
	PATRULLAJE_HABILITADO: true,
}))

vi.mock("next/navigation", () => ({
	useParams: vi.fn(),
	useSearchParams: vi.fn(() => new URLSearchParams()),
	useRouter: vi.fn(() => ({ replace: vi.fn() })),
	usePathname: vi.fn(() => "/equipos/EQP-1"),
	notFound: vi.fn(() => {
		// notFound() throws in Next.js; mimic it
		throw new Error("NEXT_NOT_FOUND")
	}),
}))

import { useParams, notFound } from "next/navigation"
import seedData from "@/ops/lib/data/seed.json"
import { MaintenanceFrequency, type PipelineWorld } from "@/ops/lib/domain"
import { useOpsStore } from "@/ops/store/worldStore"
import { useCaptureStore, INITIAL_CAPTURE_SLICE, CaptureRecordKind } from "@/ops/store/captureStore"
import { formatHours } from "@/ops/components/capture/formKit"
import { useAppStore } from "@/lib/store"
import { topLevelStations, checkpointsAtStation } from "@/integration/places"
import EquipmentPage from "./page"

const seedWorld = seedData as unknown as PipelineWorld
const validId = seedWorld.equipment[0].id

function setParams(id: string) {
	vi.mocked(useParams).mockReturnValue({ id } as ReturnType<typeof useParams>)
}

beforeEach(() => {
	vi.mocked(notFound).mockClear()
	useOpsStore.setState({ world: null, loaded: false })
})

afterEach(() => {
	cleanup()
	useOpsStore.setState({ world: seedWorld, loaded: true })
	useCaptureStore.setState(INITIAL_CAPTURE_SLICE)
})

describe("EquipmentPage render", () => {
	it("renders the loading state when the world is null, without a hooks error", () => {
		setParams(validId)
		expect(() => render(<EquipmentPage />)).not.toThrow()
		expect(screen.getByText(/Cargando datos del equipo/i)).toBeTruthy()
	})

	it("does not crash when the world goes from null to hydrated across re-renders", async () => {
		setParams(validId)
		const { rerender } = render(<EquipmentPage />)
		expect(screen.getByText(/Cargando datos del equipo/i)).toBeTruthy()
		await act(async () => {
			useOpsStore.setState({ world: seedWorld, loaded: true })
		})
		expect(() => rerender(<EquipmentPage />)).not.toThrow()
	})

	it("renders the section headers for a valid equipment id", () => {
		setParams(validId)
		useOpsStore.setState({ world: seedWorld, loaded: true })
		render(<EquipmentPage />)
		expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(
			seedWorld.equipment[0].tag
		)
		for (const label of [
			"Identificación",
			"Mantenimiento",
			"Flujo de la estación",
			"Integridad de la estación",
		]) {
			expect(screen.getByText(label), label).toBeTruthy()
		}
	})

	it("calls notFound() for an unknown equipment id", () => {
		setParams("EQP-INVALID-9999")
		useOpsStore.setState({ world: seedWorld, loaded: true })
		expect(() => render(<EquipmentPage />)).toThrow("NEXT_NOT_FOUND")
		expect(vi.mocked(notFound)).toHaveBeenCalled()
	})

	it("shows Spanish only: no raw enum values and no source wording", () => {
		for (const equipment of seedWorld.equipment.slice(0, 12)) {
			cleanup()
			setParams(equipment.id)
			useOpsStore.setState({ world: seedWorld, loaded: true })
			render(<EquipmentPage />)
			const text = document.body.textContent ?? ""
			expect(text, equipment.id).not.toMatch(
				/\b(OK|WARNING|CRITICAL|OVERDUE|UPCOMING|PLANNED|IN_PROGRESS|ON_HOLD|COMPLETED|CANCELLED|URGENT|HIGH|MEDIUM|LOW|PREVENTIVE|CORRECTIVE|BY_HOURS|MONTHLY|PUMP|VALVE)\b/
			)
			expect(text).not.toMatch(/Mantención/)
		}
	})

	it("links to the other modules but not to itself", () => {
		setParams(validId)
		useOpsStore.setState({ world: seedWorld, loaded: true })
		render(<EquipmentPage />)
		const nav = screen.getByRole("navigation", { name: "Navegación entre módulos" })
		const hrefs = within(nav)
			.getAllByRole("link")
			.map((a) => a.getAttribute("href"))
		expect(hrefs).toContain(`/mantenimiento?focus=${validId}`)
		expect(hrefs.some((h) => h?.startsWith("/equipos/"))).toBe(false)
	})
})

describe("EquipmentPage hours exhibit", () => {
	const hoursPlan = seedWorld.maintenancePlans.find(
		(p) =>
			p.isActive &&
			p.equipmentId &&
			p.tasks.some(
				(t) => t.frequency === MaintenanceFrequency.BY_HOURS && t.nextDueAtHours !== undefined
			)
	)!
	const hoursEquipment = seedWorld.equipment.find((e) => e.id === hoursPlan.equipmentId)!

	beforeEach(() => {
		useCaptureStore.setState(INITIAL_CAPTURE_SLICE)
		useOpsStore.setState({ world: seedWorld, loaded: true })
		setParams(hoursEquipment.id)
	})

	it("exhibits the accumulated operating hours and the usage-based outlook", () => {
		render(<EquipmentPage />)
		expect(screen.getByText("Horas de operación")).toBeTruthy()
		expect(screen.getByText(/acumuladas/i).textContent).toContain(
			formatHours(hoursEquipment.operatingHours)
		)
		expect(screen.getAllByText(/quedan|vencida por/i).length).toBeGreaterThan(0)
	})

	it("surfaces capture provenance when hours come from a committed capture", async () => {
		await act(async () => {
			useCaptureStore.setState({
				records: [
					{
						id: "CAP-0001",
						kind: CaptureRecordKind.PUMP_RUN,
						values: { equipmentId: hoursEquipment.id, hoursRun: 8 },
						warnings: [],
						captureMeta: {
							rosterId: seedWorld.shiftRosters[0].id,
							workstationId: seedWorld.workstations[0].id,
							enteredAt: "2026-06-12T20:30:00.000Z",
						},
					},
				],
			})
		})
		render(<EquipmentPage />)
		const provenance = screen.getByText(/última captura/i)
		expect(provenance.textContent).toContain("+8 h")
		expect(provenance.textContent).toContain("CAP-0001")
		// Attributed to the shift and its crew, never to a person
		expect(provenance.textContent).toContain("Turno del 31 jul, 07:00 a 15:00 · 5 operadores")
		expect(provenance.textContent).not.toContain(seedWorld.operators[0].name)
	})
})

describe("EquipmentPage latest patrol rounds", () => {
	const patrol = useAppStore.getState()
	const corridor = topLevelStations(seedWorld.stations)
	const station = corridor.find((s) => s.name.endsWith("Río Claro"))!
	const equipment = seedWorld.equipment.find((e) => e.stationId === station.id)!

	beforeEach(() => {
		useOpsStore.setState({ world: seedWorld, loaded: true })
	})

	it("lists up to five rounds that passed the equipment's station, linked to their executions", () => {
		expect(
			checkpointsAtStation(station, patrol.checkpoints, seedWorld.stations).length
		).toBeGreaterThan(0)
		setParams(equipment.id)
		render(<EquipmentPage />)
		const panel = screen.getByText("Últimas rondas en Río Claro").closest("div")!.parentElement!
		const links = within(panel).getAllByRole("link")
		expect(links.length).toBeGreaterThan(0)
		expect(links.length).toBeLessThanOrEqual(5)
		for (const link of links) {
			expect(link.getAttribute("href")).toMatch(/^\/ejecuciones\/exe-\d+$/)
		}
	})

	it("uses the station for equipment that sits in a facility inside Terminal Costa", () => {
		const facilityIds = new Set(seedWorld.stations.filter((s) => s.parentId).map((s) => s.id))
		const inFacility = seedWorld.equipment.find((e) => facilityIds.has(e.stationId))
		if (!inFacility) return
		setParams(inFacility.id)
		render(<EquipmentPage />)
		expect(screen.getByText("Últimas rondas en Terminal Costa")).toBeTruthy()
	})
})
