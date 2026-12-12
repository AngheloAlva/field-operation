/**
 * Shared TEST fixtures for the capture component suite (MV-10 / MV-11).
 * Imported only by *.test.tsx files — never by production code.
 *
 * Same fixture world as captureStore.test.ts so component tests exercise the
 * identical write path: two tanks, one workstation, three known operators.
 */

import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useCaptureStore, INITIAL_CAPTURE_SLICE } from "@/ops/store/captureStore"
import { useOpsStore } from "@/ops/store/worldStore"
import { useSimulationStore, INITIAL_SLICE } from "@/ops/store/simulationStore"
import {
	Criticality,
	EquipmentType,
	MaintenanceFrequency,
	MaintenanceType,
	NodeKind,
	VolumeBasis,
} from "@/ops/lib/domain"
import type { PipelineWorld } from "@/ops/lib/domain"

export const WORKSTATION_ID = "WST-0585"
export const MARIA = { id: "OPR-0580", name: "María Soto" }
export const JUAN = { id: "OPR-0581", name: "Juan Pérez" }

/** Id and label of the roster declared by declareStandardRoster(). */
export const STANDARD_ROSTER_ID = "ROS-CAP-0001"
export const STANDARD_SHIFT_LABEL = "Turno del 12 jun, 15:00 a 23:00 · 2 operadores"

export const T_DECLARE = "2026-06-12T20:00:00.000Z"

export function makeCaptureWorld(): PipelineWorld {
	return {
		pipeline: { id: "p1", name: "Test", diameterInches: 16, totalLengthKm: 100, segments: [] },
		stations: [
			{
				id: "STA-1",
				name: "Estación Cabecera Paso Alto",
				kind: NodeKind.SOURCE,
				km: 0,
				pipelineId: "p1",
			},
			{ id: "STA-2", name: "Terminal Costa", kind: NodeKind.TERMINAL, km: 100, pipelineId: "p1" },
		],
		tanks: [
			{
				id: "TNK-1",
				tag: "TK-R101",
				stationId: "STA-1",
				capacityM3: 30_000,
				currentLevelM3: 18_000,
				heightMm: 9000,
				product: "Crudo Liviano Cordillera",
				apiGravity: 35,
				temperatureF: 59,
				volumeBasis: VolumeBasis.C15,
			},
			{
				id: "TNK-2",
				tag: "TK-E201",
				stationId: "STA-2",
				capacityM3: 50_000,
				currentLevelM3: 27_500,
				heightMm: 8250,
				product: "CRUDO-2",
				apiGravity: 33,
				temperatureF: 60,
				volumeBasis: VolumeBasis.F60,
			},
		],
		shippers: [{ id: "SHP-1", name: "Cargador Norte S.A." }],
		// One rotating equipment + a BY_HOURS plan so the pump-run flow (MV-19)
		// is exercised end to end: 1995 h accumulated, due at 2000 h.
		equipment: [
			{
				id: "EQP-1",
				tag: "J-100",
				name: "Bomba de Despacho PH",
				type: EquipmentType.PUMP,
				criticality: Criticality.HIGH,
				isOperational: true,
				stationId: "STA-1",
				operatingHours: 1995,
			},
		],
		movements: [],
		volumeTargets: [],
		custodyDifferences: [],
		maintenancePlans: [
			{
				id: "PLN-1",
				name: "Plan Bomba de Despacho",
				description: "Usage-based plan for the fixture pump",
				isActive: true,
				equipmentId: "EQP-1",
				tasks: [
					{
						id: "TSK-1",
						planId: "PLN-1",
						name: "Cambio de aceite",
						type: MaintenanceType.PREVENTIVE,
						frequency: MaintenanceFrequency.BY_HOURS,
						intervalHours: 2000,
						nextDueAtHours: 2000,
						nextDueDate: "2027-01-01", // far future — hours drive the status
					},
				],
			},
		],
		workOrders: [],
		cathodicReadings: [],
		telemetry: [],
		operators: [
			{ id: "OPR-0580", name: "María Soto", initials: "MS" },
			{ id: "OPR-0581", name: "Juan Pérez", initials: "JP" },
			{ id: "OPR-0599", name: "Rosa Fuentes", initials: "RF" },
		],
		workstations: [{ id: WORKSTATION_ID, label: "SALA-OPS-PC1" }],
		shiftRosters: [],
		shiftLogEntries: [],
		pipelineStoppages: [],
		emissionEntries: [],
		closingComments: [],
	}
}

/** Reset all three stores to the fixture world (call in beforeEach). */
export function resetCaptureStores(): void {
	useCaptureStore.setState(INITIAL_CAPTURE_SLICE)
	const world = makeCaptureWorld()
	useOpsStore.setState({ world, loaded: true })
	useSimulationStore.setState(INITIAL_SLICE)
	useSimulationStore.getState().init(world)
}

/** Declare the standard test roster (María + Juan). */
export function declareStandardRoster() {
	const result = useCaptureStore.getState().declareRoster({
		workstationId: WORKSTATION_ID,
		operatorIds: [MARIA.id, JUAN.id],
		startedAt: T_DECLARE,
	})
	if (!result.ok) throw new Error(`fixture roster declaration failed: ${result.message}`)
}

/**
 * Drives a shadcn Select through its public interaction: open the trigger
 * found by its label, then pick the option by accessible name.
 */
export async function chooseOption(label: string | RegExp, option: string | RegExp): Promise<void> {
	const user = userEvent.setup()
	await user.click(screen.getByLabelText(label))
	await user.click(await screen.findByRole("option", { name: option }))
}
