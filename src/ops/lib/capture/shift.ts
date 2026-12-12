/**
 * Shift attribution.
 *
 * Nobody signs individual records: a record belongs to the shift that entered
 * it and to the crew declared for that shift (the roster). The workstation
 * session is permanent, so the only requirement to save is a declared roster.
 *
 * Shifts are 07:00 to 15:00, 15:00 to 23:00 and 23:00 to 07:00.
 * All functions are pure.
 */

import type { PipelineWorld, ShiftRoster } from "@/ops/lib/domain"
import { formatDay, formatTime } from "@/lib/labels"

// ============================================================================
// CONST OBJECTS + DERIVED TYPES (ADR-3)
// ============================================================================

/** Why a record could not be attributed to a shift. */
export const ShiftRejectionCode = {
	WORKSTATION_NOT_FOUND: "WORKSTATION_NOT_FOUND",
	NO_ACTIVE_ROSTER: "NO_ACTIVE_ROSTER",
} as const
export type ShiftRejectionCode = (typeof ShiftRejectionCode)[keyof typeof ShiftRejectionCode]

export interface ShiftWindow {
	/** ISO 8601 start of the shift. */
	startIso: string
	/** ISO 8601 end of the shift. */
	endIso: string
}

export type ShiftResolution =
	{ ok: true; roster: ShiftRoster } | { ok: false; code: ShiftRejectionCode; message: string }

// ============================================================================
// SHIFT WINDOWS
// ============================================================================

const HOUR_MS = 3_600_000
const SHIFT_HOURS = 8
/** First shift of the day starts at 07:00, with the operational day. */
const FIRST_SHIFT_HOUR = 7

/** The shift that contains the instant. */
export function shiftWindowAt(iso: string): ShiftWindow {
	const instant = Date.parse(iso)
	const dayStart = Date.parse(`${iso.slice(0, 10)}T00:00:00.000Z`)
	const firstShift = dayStart + FIRST_SHIFT_HOUR * HOUR_MS
	// Before 07:00 the instant belongs to the night shift that started the day before.
	const index = Math.floor((instant - firstShift) / (SHIFT_HOURS * HOUR_MS))
	const start = firstShift + index * SHIFT_HOURS * HOUR_MS
	return {
		startIso: new Date(start).toISOString(),
		endIso: new Date(start + SHIFT_HOURS * HOUR_MS).toISOString(),
	}
}

/** "Turno del 31 jul, 15:00 a 23:00". */
export function formatShiftWindow(window: ShiftWindow): string {
	return `Turno del ${formatDay(window.startIso)}, ${formatTime(window.startIso)} a ${formatTime(window.endIso)}`
}

/** "4 operadores" / "1 operador". */
export function formatCrewCount(count: number): string {
	return `${count} ${count === 1 ? "operador" : "operadores"}`
}

/** "Turno del 31 jul, 15:00 a 23:00 · 4 operadores". */
export function formatShiftLabel(roster: ShiftRoster): string {
	return `${formatShiftWindow(shiftWindowAt(roster.startedAt))} · ${formatCrewCount(roster.operatorIds.length)}`
}

// ============================================================================
// ROSTER LOOKUPS
// ============================================================================

export function findRoster(world: PipelineWorld | null, rosterId: string): ShiftRoster | null {
	return world?.shiftRosters.find((roster) => roster.id === rosterId) ?? null
}

/** Names of the crew of a roster, in declaration order. */
export function rosterNames(world: PipelineWorld | null, roster: ShiftRoster): string[] {
	return roster.operatorIds.map(
		(id) => world?.operators.find((operator) => operator.id === id)?.name ?? id
	)
}

/** Shift label of a stored roster id; falls back to the id when it is unknown. */
export function shiftLabelOf(world: PipelineWorld | null, rosterId: string): string {
	const roster = findRoster(world, rosterId)
	return roster ? formatShiftLabel(roster) : rosterId
}

/**
 * The ACTIVE roster of a workstation: the one with the latest startedAt.
 * Returns null when the workstation has no declared roster.
 */
export function getActiveRoster(world: PipelineWorld, workstationId: string): ShiftRoster | null {
	let active: ShiftRoster | null = null
	for (const roster of world.shiftRosters) {
		if (roster.workstationId !== workstationId) continue
		if (!active || new Date(roster.startedAt).getTime() > new Date(active.startedAt).getTime()) {
			active = roster
		}
	}
	return active
}

// ============================================================================
// resolveShift — single entry point
// ============================================================================

/**
 * Resolve the shift (roster) a record entered at this workstation belongs to.
 * Checks, in order: the workstation exists → it has a declared roster.
 */
export function resolveShift(world: PipelineWorld, workstationId: string): ShiftResolution {
	const workstation = world.workstations.find((w) => w.id === workstationId)
	if (!workstation) {
		return {
			ok: false,
			code: ShiftRejectionCode.WORKSTATION_NOT_FOUND,
			message: `La estación "${workstationId}" no está registrada.`,
		}
	}

	const roster = getActiveRoster(world, workstationId)
	if (!roster) {
		return {
			ok: false,
			code: ShiftRejectionCode.NO_ACTIVE_ROSTER,
			message: `No hay dotación declarada para ${workstation.label}. Declare el turno antes de registrar datos.`,
		}
	}

	return { ok: true, roster }
}
