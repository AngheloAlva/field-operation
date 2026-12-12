"use client"

/**
 * SidebarRoster — the crew of the shift in course, at the bottom of the
 * sidebar. Shown only once that shift has declared its crew: opening the
 * shift happens on the shift screen, and a crew left over from a shift that
 * is over is nobody's crew.
 */

import { SidebarSeparator } from "@/components/ui/sidebar"
import { shiftWindowAt } from "@/ops/lib/capture/shift"
import { useDemoNow } from "@/ops/hooks/useDemoNow"
import { useCaptureStore } from "@/ops/store/captureStore"
import { ShiftRosterBar } from "@/ops/components/capture/ShiftRosterBar"

export function SidebarRoster() {
	const activeRoster = useCaptureStore((state) => state.activeRoster)
	const nowIso = useDemoNow()

	const isCurrent =
		activeRoster !== null &&
		shiftWindowAt(activeRoster.startedAt).startIso === shiftWindowAt(nowIso).startIso
	if (!isCurrent) return null

	return (
		<>
			<ShiftRosterBar />
			<SidebarSeparator className="mx-0" />
		</>
	)
}
