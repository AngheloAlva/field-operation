/**
 * Unit tests for the hourly-control record kind and the save status of
 * captureStore. Store logic tested through the store API, no React.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import {
	CaptureRecordKind,
	CommitStatus,
	SAVE_FEEDBACK_MS,
	SaveState,
	demoCaptureSlice,
	selectHourlyRows,
	useCaptureStore,
} from "./captureStore"
import { useOpsStore } from "./worldStore"
import { CaptureIssueCode } from "@/ops/lib/capture/validate"
import { levelMmToM3 } from "@/ops/lib/turno/hourly"
import type { HourlyControlInput } from "@/ops/lib/turno/hourly"
import { HOUR_16, HOUR_17, HOUR_18, resetDemoStores } from "@/ops/components/turno/turnoTestKit"

const TANK_ID = "TNK-0068" // TK-E201, the receiving tank of the demo
const T_SAVE = "2026-07-31T18:04:00.000Z"

function row(hourIso: string, overrides: Partial<HourlyControlInput> = {}): HourlyControlInput {
	return {
		hourIso,
		originM3: 521,
		destinationM3: 524,
		tankId: TANK_ID,
		levelMm: 6050,
		temperatureF: 60.2,
		apiGravity: 34,
		...overrides,
	}
}

const store = () => useCaptureStore.getState()
const tankLevel = () =>
	useOpsStore.getState().world!.tanks.find((tank) => tank.id === TANK_ID)!.currentLevelM3

describe("captureStore — demo session", () => {
	it("opens with the crew of the shift in course declared and the sheet filled to 17:00", () => {
		const slice = demoCaptureSlice(resetDemoStores())
		expect(slice.activeRoster?.id).toBe("ROS-TURNO-1500")
		expect(slice.activeRoster?.operatorIds).toHaveLength(4)
		expect(slice.records).toHaveLength(10)
		expect(slice.records?.some((record) => record.id === "HOR-1600")).toBe(false)
		// Morning rows belong to the morning roster, afternoon rows to the shift in course
		expect(slice.records?.[0].captureMeta.rosterId).toBe("ROS-0656")
		expect(slice.records?.at(-1)?.captureMeta.rosterId).toBe("ROS-TURNO-1500")
	})
})

describe("captureStore — hourly control", () => {
	beforeEach(() => {
		resetDemoStores()
	})

	it("saves a row for the shift in course and turns the gauged level into the tank stock", () => {
		const result = store().commitHourlyControl(row(HOUR_18), { enteredAt: T_SAVE })
		expect(result.status).toBe(CommitStatus.COMMITTED)
		if (result.status !== CommitStatus.COMMITTED) return
		expect(result.record.kind).toBe(CaptureRecordKind.HOURLY_CONTROL)
		expect(result.record.captureMeta).toEqual({
			rosterId: "ROS-TURNO-1500",
			enteredAt: T_SAVE,
			workstationId: "WST-0655",
		})
		const tank = useOpsStore.getState().world!.tanks.find((t) => t.id === TANK_ID)!
		expect(tank.currentLevelM3).toBeCloseTo(levelMmToM3(tank, 6050), 6)
		expect(tank.temperatureF).toBe(60.2)
		expect(selectHourlyRows(store()).at(-1)?.values.hourIso).toBe(HOUR_18)
	})

	it("refuses a second row for an hour that is already saved", () => {
		const result = store().commitHourlyControl(row(HOUR_17), { enteredAt: T_SAVE })
		expect(result.status).toBe(CommitStatus.BLOCKED)
		if (result.status === CommitStatus.BLOCKED) {
			expect(result.issues[0].code).toBe(CaptureIssueCode.HOUR_ALREADY_SAVED)
		}
	})

	it("refuses an hour that has not started yet", () => {
		const result = store().commitHourlyControl(row("2026-07-31T19:00:00.000Z"), {
			enteredAt: T_SAVE,
		})
		expect(result.status).toBe(CommitStatus.BLOCKED)
		if (result.status === CommitStatus.BLOCKED) {
			expect(result.issues[0].code).toBe(CaptureIssueCode.HOUR_NOT_STARTED)
		}
	})

	it("saves an unusual value flagged with a warning instead of refusing it", () => {
		const result = store().commitHourlyControl(row(HOUR_18, { apiGravity: 60 }), {
			enteredAt: T_SAVE,
		})
		expect(result.status).toBe(CommitStatus.COMMITTED)
		if (result.status !== CommitStatus.COMMITTED) return
		expect(result.warnings.map((issue) => issue.code)).toEqual([
			CaptureIssueCode.HOURLY_VALUE_UNUSUAL,
		])
		expect(result.warnings[0].message).toMatch(/15 y 45 °API/)
	})

	it("fills a late hour without moving the tank: a later hour is already on the sheet", () => {
		const before = tankLevel()
		const result = store().commitHourlyControl(row(HOUR_16, { levelMm: 5822 }), {
			enteredAt: T_SAVE,
		})
		expect(result.status).toBe(CommitStatus.COMMITTED)
		expect(tankLevel()).toBe(before)
		expect(selectHourlyRows(store()).map((record) => record.values.hourIso)).toContain(HOUR_16)
	})

	it("corrects a saved hour with a reason, keeping the hour and the previous value", () => {
		const original = selectHourlyRows(store()).find((record) => record.values.hourIso === HOUR_17)!
		const before = tankLevel()
		const result = store().amendRecord(
			original.id,
			{ originM3: 530, hourIso: HOUR_18 },
			"Error de digitación",
			{ enteredAt: T_SAVE }
		)
		expect(result.status).toBe(CommitStatus.COMMITTED)
		if (result.status !== CommitStatus.COMMITTED) return
		expect(result.record.values).toMatchObject({ originM3: 530, hourIso: HOUR_17 })
		expect(result.record.captureMeta).toMatchObject({
			supersedesId: original.id,
			reason: "Error de digitación",
			previousValue: { values: original.values },
		})
		// Still one row in force for 17:00, and it is the latest hour: the level stands
		const rows = selectHourlyRows(store()).filter((record) => record.values.hourIso === HOUR_17)
		expect(rows.map((record) => record.id)).toEqual([result.record.id])
		expect(tankLevel()).toBeCloseTo(before, 6)
	})

	it("refuses a correction without a reason", () => {
		const original = selectHourlyRows(store()).find((record) => record.values.hourIso === HOUR_17)!
		const result = store().amendRecord(original.id, { originM3: 530 }, "", { enteredAt: T_SAVE })
		expect(result.status).toBe(CommitStatus.BLOCKED)
	})
})

describe("captureStore — save status", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		resetDemoStores()
	})
	afterEach(() => {
		vi.useRealTimers()
	})

	it("goes from idle to saving to saved with the time of the save", () => {
		expect(store().saveState).toBe(SaveState.IDLE)
		expect(store().lastSavedAt).toBeNull()

		store().commitHourlyControl(row(HOUR_18), { enteredAt: T_SAVE })
		expect(store().saveState).toBe(SaveState.SAVING)

		vi.advanceTimersByTime(SAVE_FEEDBACK_MS)
		expect(store().saveState).toBe(SaveState.SAVED)
		expect(store().lastSavedAt).toMatch(/^2026-07-31T18:0\d:/)
	})

	it("does not report a save when the commit is refused", () => {
		store().commitHourlyControl(row(HOUR_17), { enteredAt: T_SAVE })
		vi.advanceTimersByTime(SAVE_FEEDBACK_MS)
		expect(store().saveState).toBe(SaveState.IDLE)
	})
})
