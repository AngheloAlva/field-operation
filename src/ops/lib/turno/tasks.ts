/**
 * What the shift screen derives from the ledger: the registers due in the
 * hour in course, the hours left without a row, and how far the operational
 * day is from its 07:00 close. Pure functions of (now, records, movements).
 */

import type { PipelineWorld } from "@/ops/lib/domain"
import { formatTime } from "@/lib/labels"
import { addHoursIso, hourStartIso } from "@/ops/lib/clock"
import { shiftWindowAt } from "@/ops/lib/capture/shift"
import { elapsedHours, operationalDayStart, HOURS_PER_DAY } from "./hourly"
import type { OpenMovement } from "./movements"

// ============================================================================
// TYPES
// ============================================================================

export const ShiftTaskStatus = { PENDING: "pending", SAVED: "saved", LATE: "late" } as const
export type ShiftTaskStatus = (typeof ShiftTaskStatus)[keyof typeof ShiftTaskStatus]

export const SHIFT_TASK_STATUS_LABEL: Record<ShiftTaskStatus, string> = {
	pending: "Pendiente",
	saved: "Guardado",
	late: "Atrasado",
}

export const ShiftTaskId = { HOURLY: "hourly", TANKS: "tanks", PUMPS: "pumps" } as const
export type ShiftTaskId = (typeof ShiftTaskId)[keyof typeof ShiftTaskId]

export interface ShiftTask {
	id: ShiftTaskId
	title: string
	detail: string
	status: ShiftTaskStatus
}

/** The slice of a ledger record these derivations need. */
export interface LedgerEntry {
	kind: "TANK_READING" | "MOVEMENT" | "SHIFT_NOTE" | "PUMP_RUN" | "HOURLY_CONTROL"
	/** ISO 8601 instant the record refers to (its own time, or when it was saved). */
	at: string
	/** Hour of an hourly-control row. */
	hourIso?: string
	/** Tank of a tank reading. */
	tankId?: string
}

/** Minutes into the hour after which an unsaved hourly row counts as late. */
export const HOURLY_GRACE_MIN = 20

// ============================================================================
// HOURS
// ============================================================================

/** Hours of the operational day that are over and have no row, oldest first. */
export function overdueHours(nowIso: string, savedHours: ReadonlySet<string>): string[] {
	const current = hourStartIso(nowIso)
	return elapsedHours(nowIso).filter((hour) => hour !== current && !savedHours.has(hour))
}

// ============================================================================
// WHAT IS DUE NOW
// ============================================================================

function within(at: string, startIso: string, endIso: string): boolean {
	const instant = Date.parse(at)
	return instant >= Date.parse(startIso) && instant < Date.parse(endIso)
}

/** Tanks that take part in a movement in course: the ones worth gauging this hour. */
export function tanksInMovement(
	world: PipelineWorld,
	movements: readonly OpenMovement[]
): string[] {
	const ids = new Set<string>()
	for (const movement of movements) {
		for (const nodeId of [movement.fromNodeId, movement.toNodeId]) {
			if (world.tanks.some((tank) => tank.id === nodeId)) ids.add(nodeId)
		}
	}
	return [...ids]
}

export function deriveShiftTasks(
	world: PipelineWorld,
	nowIso: string,
	entries: readonly LedgerEntry[],
	movements: readonly OpenMovement[]
): ShiftTask[] {
	const hourIso = hourStartIso(nowIso)
	const nextHourIso = addHoursIso(hourIso, 1)
	const hourLabel = formatTime(hourIso)
	const minutesIn = Math.floor((Date.parse(nowIso) - Date.parse(hourIso)) / 60_000)
	const tasks: ShiftTask[] = []

	const hourlySaved = entries.some(
		(entry) => entry.kind === "HOURLY_CONTROL" && entry.hourIso === hourIso
	)
	tasks.push({
		id: ShiftTaskId.HOURLY,
		title: `Control horario de las ${hourLabel}`,
		detail: "Volúmenes, estanque receptor, nivel, temperatura y API",
		status: hourlySaved
			? ShiftTaskStatus.SAVED
			: minutesIn >= HOURLY_GRACE_MIN
				? ShiftTaskStatus.LATE
				: ShiftTaskStatus.PENDING,
	})

	const tankIds = tanksInMovement(world, movements)
	if (tankIds.length > 0) {
		const gauged = new Set(
			entries
				.filter(
					(entry) =>
						entry.kind === "TANK_READING" &&
						entry.tankId !== undefined &&
						tankIds.includes(entry.tankId) &&
						within(entry.at, hourIso, nextHourIso)
				)
				.map((entry) => entry.tankId)
		)
		tasks.push({
			id: ShiftTaskId.TANKS,
			title: `Lectura de estanques de las ${hourLabel}`,
			detail: `${gauged.size} de ${tankIds.length} estanques en movimiento`,
			status:
				gauged.size >= tankIds.length
					? ShiftTaskStatus.SAVED
					: minutesIn >= HOURLY_GRACE_MIN
						? ShiftTaskStatus.LATE
						: ShiftTaskStatus.PENDING,
		})
	}

	const shift = shiftWindowAt(nowIso)
	const pumpRuns = entries.filter(
		(entry) => entry.kind === "PUMP_RUN" && within(entry.at, shift.startIso, shift.endIso)
	).length
	tasks.push({
		id: ShiftTaskId.PUMPS,
		title: "Horas de bombas del turno",
		detail:
			pumpRuns === 0
				? `Se registran antes de las ${formatTime(shift.endIso)}`
				: `${pumpRuns} ${pumpRuns === 1 ? "equipo registrado" : "equipos registrados"} en el turno`,
		status: pumpRuns > 0 ? ShiftTaskStatus.SAVED : ShiftTaskStatus.PENDING,
	})

	return tasks
}

// ============================================================================
// PROGRESS TOWARDS THE 07:00 CLOSE
// ============================================================================

export interface CloseProgress {
	/** ISO 8601 instant the daily report of the operational day closes. */
	closeIso: string
	/** Hours of the day with a saved row. */
	savedHours: number
	/** Hours that are over and have no row. */
	missingHours: string[]
	/** Hours still to come, the one in course included when it has no row. */
	remainingHours: number
	openMovements: number
	/** Nothing is overdue: the report could close once the day ends. */
	upToDate: boolean
}

export function closeProgress(
	nowIso: string,
	savedHours: ReadonlySet<string>,
	openMovements: number
): CloseProgress {
	const dayStart = operationalDayStart(nowIso)
	const dayEnd = addHoursIso(dayStart, HOURS_PER_DAY)
	const saved = [...savedHours].filter((hour) => within(hour, dayStart, dayEnd)).length
	const missing = overdueHours(nowIso, savedHours)
	return {
		closeIso: dayEnd,
		savedHours: saved,
		missingHours: missing,
		remainingHours: HOURS_PER_DAY - saved - missing.length,
		openMovements,
		upToDate: missing.length === 0 && openMovements === 0,
	}
}
