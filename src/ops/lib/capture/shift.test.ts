/**
 * Unit tests for shift attribution: shift windows, labels and the single
 * entry point that decides which roster a record belongs to.
 */

import { describe, it, expect } from "vitest"
import {
	ShiftRejectionCode,
	formatShiftLabel,
	getActiveRoster,
	resolveShift,
	rosterNames,
	shiftLabelOf,
	shiftWindowAt,
} from "./shift"
import type { PipelineWorld, ShiftRoster } from "@/ops/lib/domain"

function roster(id: string, startedAt: string, operatorIds: string[]): ShiftRoster {
	return { id, workstationId: "WST-1", operatorIds, startedAt }
}

function makeWorld(shiftRosters: ShiftRoster[]): PipelineWorld {
	return {
		operators: [
			{ id: "OPR-1", name: "María Soto", initials: "MS" },
			{ id: "OPR-2", name: "Juan Pérez", initials: "JP" },
		],
		workstations: [{ id: "WST-1", label: "SALA-OPS-PC1" }],
		shiftRosters,
	} as unknown as PipelineWorld
}

describe("shiftWindowAt", () => {
	it.each([
		["2026-07-31T07:00:00.000Z", "2026-07-31T07:00:00.000Z", "2026-07-31T15:00:00.000Z"],
		["2026-07-31T14:59:00.000Z", "2026-07-31T07:00:00.000Z", "2026-07-31T15:00:00.000Z"],
		["2026-07-31T18:02:00.000Z", "2026-07-31T15:00:00.000Z", "2026-07-31T23:00:00.000Z"],
		["2026-07-31T23:30:00.000Z", "2026-07-31T23:00:00.000Z", "2026-08-01T07:00:00.000Z"],
		["2026-07-31T03:10:00.000Z", "2026-07-30T23:00:00.000Z", "2026-07-31T07:00:00.000Z"],
	])("%s falls in the shift %s to %s", (instant, startIso, endIso) => {
		expect(shiftWindowAt(instant)).toEqual({ startIso, endIso })
	})
})

describe("formatShiftLabel", () => {
	it("names the shift and counts the crew, in local 24 h time", () => {
		const declared = roster("ROS-1", "2026-07-31T15:04:00.000Z", ["OPR-1", "OPR-2", "X", "Y"])
		expect(formatShiftLabel(declared)).toBe("Turno del 31 jul, 15:00 a 23:00 · 4 operadores")
	})

	it("uses the singular for a crew of one", () => {
		expect(formatShiftLabel(roster("ROS-1", "2026-07-31T15:04:00.000Z", ["OPR-1"]))).toBe(
			"Turno del 31 jul, 15:00 a 23:00 · 1 operador"
		)
	})
})

describe("roster lookups", () => {
	const declared = roster("ROS-1", "2026-07-31T15:04:00.000Z", ["OPR-1", "OPR-2"])
	const world = makeWorld([declared])

	it("lists the crew names in declaration order", () => {
		expect(rosterNames(world, declared)).toEqual(["María Soto", "Juan Pérez"])
	})

	it("labels a stored roster id and falls back to the id when unknown", () => {
		expect(shiftLabelOf(world, "ROS-1")).toBe("Turno del 31 jul, 15:00 a 23:00 · 2 operadores")
		expect(shiftLabelOf(world, "ROS-404")).toBe("ROS-404")
	})
})

describe("resolveShift", () => {
	it("rejects an unknown workstation", () => {
		const result = resolveShift(makeWorld([]), "WST-404")
		expect(result).toMatchObject({ ok: false, code: ShiftRejectionCode.WORKSTATION_NOT_FOUND })
	})

	it("rejects a workstation with no declared roster", () => {
		const result = resolveShift(makeWorld([]), "WST-1")
		expect(result).toMatchObject({ ok: false, code: ShiftRejectionCode.NO_ACTIVE_ROSTER })
	})

	it("resolves to the latest declared roster of the workstation", () => {
		const earlier = roster("ROS-1", "2026-07-31T15:00:00.000Z", ["OPR-1", "OPR-2"])
		const later = roster("ROS-2", "2026-07-31T19:00:00.000Z", ["OPR-1"])
		const world = makeWorld([later, earlier])
		expect(getActiveRoster(world, "WST-1")).toBe(later)
		expect(resolveShift(world, "WST-1")).toEqual({ ok: true, roster: later })
	})
})
