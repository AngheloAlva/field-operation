/**
 * Unit tests for the shift-screen derivations: registers due now, overdue
 * hours and progress towards the 07:00 close.
 */

import { describe, it, expect } from "vitest"
import {
	ShiftTaskId,
	ShiftTaskStatus,
	closeProgress,
	deriveShiftTasks,
	overdueHours,
	tanksInMovement,
} from "./tasks"
import type { LedgerEntry } from "./tasks"
import type { OpenMovement } from "./movements"
import { elapsedMinutes } from "./movements"
import { MovementType } from "@/ops/lib/domain"
import type { PipelineWorld } from "@/ops/lib/domain"

const NOW = "2026-07-31T18:05:00.000Z"
const hour = (h: number) => `2026-07-31T${String(h).padStart(2, "0")}:00:00.000Z`

const world = {
	tanks: [{ id: "TNK-1" }, { id: "TNK-2" }, { id: "TNK-3" }],
} as unknown as PipelineWorld

const movements: OpenMovement[] = [
	{
		id: "M1",
		type: MovementType.TRANSFER,
		fromNodeId: "TNK-1",
		toNodeId: "TNK-2",
		startedAt: hour(16),
		programmedM3: 1800,
	},
	{
		id: "M2",
		type: MovementType.VESSEL_LOAD,
		fromNodeId: "TNK-3",
		toNodeId: "STA-MUELLE",
		startedAt: hour(13),
		programmedM3: 12_000,
	},
]

function statusOf(tasks: ReturnType<typeof deriveShiftTasks>, id: ShiftTaskId) {
	return tasks.find((task) => task.id === id)?.status
}

describe("overdueHours", () => {
	it("lists the finished hours without a row and never the hour in course", () => {
		const saved = new Set([7, 8, 9, 10, 11, 12, 13, 14, 15, 17].map(hour))
		expect(overdueHours(NOW, saved)).toEqual([hour(16)])
	})

	it("is empty when every finished hour has a row", () => {
		const saved = new Set([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].map(hour))
		expect(overdueHours(NOW, saved)).toEqual([])
	})
})

describe("deriveShiftTasks", () => {
	it("starts the hour with everything pending", () => {
		const tasks = deriveShiftTasks(world, NOW, [], movements)
		expect(tasks.map((task) => task.title)).toEqual([
			"Control horario de las 18:00",
			"Lectura de estanques de las 18:00",
			"Horas de bombas del turno",
		])
		expect(tasks.every((task) => task.status === ShiftTaskStatus.PENDING)).toBe(true)
		expect(tasks[1].detail).toBe("0 de 3 estanques en movimiento")
	})

	it("marks the hourly control saved once the row of the hour exists", () => {
		const entries: LedgerEntry[] = [{ kind: "HOURLY_CONTROL", at: NOW, hourIso: hour(18) }]
		const tasks = deriveShiftTasks(world, NOW, entries, movements)
		expect(statusOf(tasks, ShiftTaskId.HOURLY)).toBe(ShiftTaskStatus.SAVED)
	})

	it("turns hourly registers late after the grace period", () => {
		const tasks = deriveShiftTasks(world, "2026-07-31T18:25:00.000Z", [], movements)
		expect(statusOf(tasks, ShiftTaskId.HOURLY)).toBe(ShiftTaskStatus.LATE)
		expect(statusOf(tasks, ShiftTaskId.TANKS)).toBe(ShiftTaskStatus.LATE)
		expect(statusOf(tasks, ShiftTaskId.PUMPS)).toBe(ShiftTaskStatus.PENDING)
	})

	it("counts tank readings of this hour for tanks in movement only", () => {
		const entries: LedgerEntry[] = [
			{ kind: "TANK_READING", at: NOW, tankId: "TNK-1" },
			{ kind: "TANK_READING", at: NOW, tankId: "TNK-1" },
			{ kind: "TANK_READING", at: hour(17), tankId: "TNK-2" },
			{ kind: "TANK_READING", at: NOW, tankId: "TNK-99" },
		]
		const tasks = deriveShiftTasks(world, NOW, entries, movements)
		expect(tasks[1].detail).toBe("1 de 3 estanques en movimiento")
		expect(statusOf(tasks, ShiftTaskId.TANKS)).toBe(ShiftTaskStatus.PENDING)
	})

	it("drops the tank task when no tank is in movement", () => {
		const tasks = deriveShiftTasks(world, NOW, [], [])
		expect(tasks.map((task) => task.id)).toEqual([ShiftTaskId.HOURLY, ShiftTaskId.PUMPS])
		expect(tanksInMovement(world, [])).toEqual([])
	})

	it("marks pump hours saved with a run entered in the shift in course", () => {
		const before = deriveShiftTasks(world, NOW, [{ kind: "PUMP_RUN", at: hour(10) }], movements)
		expect(statusOf(before, ShiftTaskId.PUMPS)).toBe(ShiftTaskStatus.PENDING)
		const after = deriveShiftTasks(world, NOW, [{ kind: "PUMP_RUN", at: hour(17) }], movements)
		expect(statusOf(after, ShiftTaskId.PUMPS)).toBe(ShiftTaskStatus.SAVED)
	})
})

describe("closeProgress", () => {
	it("reports saved, missing and remaining hours up to the 07:00 close", () => {
		const saved = new Set([7, 8, 9, 10, 11, 12, 13, 14, 15, 17].map(hour))
		expect(closeProgress(NOW, saved, 2)).toEqual({
			closeIso: "2026-08-01T07:00:00.000Z",
			savedHours: 10,
			missingHours: [hour(16)],
			remainingHours: 13,
			openMovements: 2,
			upToDate: false,
		})
	})

	it("is up to date with no overdue hour and no open movement", () => {
		const saved = new Set([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].map(hour))
		expect(closeProgress(NOW, saved, 0).upToDate).toBe(true)
	})
})

describe("elapsedMinutes", () => {
	it("measures from the start of the movement and never goes negative", () => {
		expect(elapsedMinutes(hour(16), NOW)).toBe(125)
		expect(elapsedMinutes(hour(19), NOW)).toBe(0)
	})
})
