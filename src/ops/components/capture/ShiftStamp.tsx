"use client"

/**
 * ShiftStamp — who a record belongs to: the shift and its crew, never a
 * person. "Turno del 31 jul, 15:00 a 23:00 · 4 operadores", with the names on
 * hover or, with `showNames`, written out below.
 */

import { useOpsStore } from "@/ops/store/worldStore"
import { findRoster, formatShiftLabel, rosterNames } from "@/ops/lib/capture/shift"

export interface ShiftStampProps {
	rosterId: string
	/** Write the crew names out (detail views) instead of only on hover. */
	showNames?: boolean
	className?: string
}

export function ShiftStamp({ rosterId, showNames = false, className }: ShiftStampProps) {
	const world = useOpsStore((state) => state.world)
	const roster = findRoster(world, rosterId)
	if (!roster) return <span className={className}>Turno sin dotación registrada</span>

	const names = rosterNames(world, roster).join(", ")
	return (
		<span className={className} title={showNames ? undefined : names}>
			{formatShiftLabel(roster)}
			{showNames && <span className="block">{names}</span>}
		</span>
	)
}
