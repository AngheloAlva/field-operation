/**
 * State the demo opens with at 18:00 of the demo day: the afternoon shift is
 * already three hours in, so its crew is declared, and the hourly control
 * holds the rows entered since 07:00.
 *
 * Pure derivations of the seed world; nothing here is stored between visits,
 * so «Reiniciar demo» brings all of it back.
 */

import type { PipelineWorld, ShiftRoster } from "@/ops/lib/domain"
import { DEMO_TODAY } from "@/lib/seed/random"
import { demoHourlyRows } from "./hourly"
import type { HourlyControlInput } from "./hourly"

/** Start of the shift in course when the demo opens. */
export const DEMO_SHIFT_START_ISO = `${DEMO_TODAY}T15:00:00.000Z`
export const DEMO_SHIFT_ROSTER_ID = "ROS-TURNO-1500"
/** The afternoon crew: four of the five operators of the control room. */
const DEMO_SHIFT_CREW_SIZE = 4

/** Roster of the shift in course, declared at 15:00. Null for a world without people. */
export function demoShiftRoster(world: PipelineWorld): ShiftRoster | null {
	const workstation = world.workstations[0]
	if (!workstation || world.operators.length === 0) return null
	return {
		id: DEMO_SHIFT_ROSTER_ID,
		workstationId: workstation.id,
		operatorIds: world.operators.slice(0, DEMO_SHIFT_CREW_SIZE).map((operator) => operator.id),
		startedAt: DEMO_SHIFT_START_ISO,
	}
}

/** The seed world plus the roster of the shift in course. Idempotent. */
export function withDemoShift(world: PipelineWorld): PipelineWorld {
	const roster = demoShiftRoster(world)
	if (!roster || world.shiftRosters.some((existing) => existing.id === roster.id)) return world
	return { ...world, shiftRosters: [...world.shiftRosters, roster] }
}

export interface DemoHourlyEntry {
	values: HourlyControlInput
	/** Roster of the shift that entered the row. */
	rosterId: string
	/** Rows are entered a few minutes after the hour closes. */
	enteredAt: string
	workstationId: string
}

const ENTRY_DELAY_MIN = [4, 6, 3, 5, 7, 4, 6, 5, 3, 4, 6]

/** Hourly rows already on the sheet, each attributed to the shift that entered it. */
export function demoHourlyEntries(world: PipelineWorld): DemoHourlyEntry[] {
	const roster = demoShiftRoster(world)
	const morningRoster = world.shiftRosters.find((existing) => existing.id !== roster?.id)
	if (!roster) return []
	return demoHourlyRows(world, DEMO_TODAY).map((values, index) => {
		const afternoon = Date.parse(values.hourIso) >= Date.parse(DEMO_SHIFT_START_ISO)
		const delay = ENTRY_DELAY_MIN[index % ENTRY_DELAY_MIN.length]
		return {
			values,
			rosterId: afternoon || !morningRoster ? roster.id : morningRoster.id,
			enteredAt: new Date(Date.parse(values.hourIso) + (60 + delay) * 60_000).toISOString(),
			workstationId: roster.workstationId,
		}
	})
}
