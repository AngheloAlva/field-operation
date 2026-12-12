"use client"

/**
 * ShiftScreen — the operator's home (the "Turno" tab of Sala de control).
 *
 * Nothing has to be opened to work: what is due this hour, the hours left
 * behind, the hourly sheet, the movements in course, the notes of the shift
 * and the road to the 07:00 close are all on the page. Without a crew
 * declared for the shift in course, the declaration is the only thing shown.
 */

import { useMemo, useState } from "react"
import { hourStartIso } from "@/ops/lib/clock"
import { getEffectiveRecords } from "@/ops/lib/capture/ledger"
import { shiftWindowAt } from "@/ops/lib/capture/shift"
import {
	ShiftTaskId,
	ShiftTaskStatus,
	closeProgress,
	deriveShiftTasks,
	overdueHours,
	tanksInMovement,
} from "@/ops/lib/turno/tasks"
import type { LedgerEntry } from "@/ops/lib/turno/tasks"
import { useDemoNow } from "@/ops/hooks/useDemoNow"
import { CaptureRecordKind, useCaptureStore } from "@/ops/store/captureStore"
import type { CaptureRecord } from "@/ops/store/captureStore"
import { useTurnoStore } from "@/ops/store/turnoStore"
import { useOpsStore } from "@/ops/store/worldStore"
import { ShiftRosterBar } from "@/ops/components/capture/ShiftRosterBar"
import { HourlyGrid, focusHourlyRow } from "./HourlyGrid"
import { OpenMovementsPanel } from "./OpenMovementsPanel"
import { EntryDialog, EntryKind, ShiftRecords } from "./OtherEntries"
import { CloseProgressPanel, NowPanel, OverduePanel } from "./ShiftPanels"
import { ShiftNotesPanel } from "./ShiftNotesPanel"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { PANEL_NOTE_CLASS } from "./turnoKit"

function toLedgerEntry(record: CaptureRecord): LedgerEntry {
	const enteredAt = record.captureMeta.enteredAt
	switch (record.kind) {
		case CaptureRecordKind.HOURLY_CONTROL:
			return { kind: record.kind, at: enteredAt, hourIso: record.values.hourIso }
		case CaptureRecordKind.TANK_READING:
			return { kind: record.kind, at: record.values.at ?? enteredAt, tankId: record.values.tankId }
		default:
			return { kind: record.kind, at: record.values.at ?? enteredAt }
	}
}

export function ShiftScreen() {
	const world = useOpsStore((state) => state.world)
	const records = useCaptureStore((state) => state.records)
	const activeRoster = useCaptureStore((state) => state.activeRoster)
	const openMovements = useTurnoStore((state) => state.openMovements)
	const nowIso = useDemoNow()

	const [openKind, setOpenKind] = useState<EntryKind | null>(null)

	const entries = useMemo(() => getEffectiveRecords(records).map(toLedgerEntry), [records])

	if (!world) return null

	// The crew on record must be the one of the shift in course.
	const shift = shiftWindowAt(nowIso)
	const rosterIsCurrent =
		activeRoster !== null && shiftWindowAt(activeRoster.startedAt).startIso === shift.startIso

	if (!rosterIsCurrent) {
		return (
			<div className="mx-auto flex w-full max-w-[34rem] flex-col gap-3 py-2">
				<div>
					<h2 className="text-[15px] font-semibold">Abra el turno declarando la dotación</h2>
					<p className={PANEL_NOTE_CLASS}>
						Se hace una vez por turno. Después aparecen aquí los registros de la hora en curso.
					</p>
				</div>
				<ShiftRosterBar forceDeclare={activeRoster !== null} />
			</div>
		)
	}

	const currentHour = hourStartIso(nowIso)
	const savedHours = new Set(
		entries.flatMap((entry) =>
			entry.kind === "HOURLY_CONTROL" && entry.hourIso ? [entry.hourIso] : []
		)
	)
	const tasks = deriveShiftTasks(world, nowIso, entries, openMovements)
	const overdue = overdueHours(nowIso, savedHours)
	const progress = closeProgress(nowIso, savedHours, openMovements.length)
	const pumpHoursSaved =
		tasks.find((task) => task.id === ShiftTaskId.PUMPS)?.status === ShiftTaskStatus.SAVED

	// First tank in movement still without a reading this hour.
	const pendingTankId = tanksInMovement(world, openMovements).find(
		(tankId) =>
			!entries.some(
				(entry) =>
					entry.kind === "TANK_READING" && entry.tankId === tankId && entry.at >= currentHour
			)
	)

	function openTask(id: ShiftTaskId) {
		if (id === ShiftTaskId.HOURLY) focusHourlyRow(currentHour)
		else if (id === ShiftTaskId.TANKS) setOpenKind(EntryKind.TANK_READING)
		else setOpenKind(EntryKind.PUMP_RUN)
	}

	return (
		<div className="gap-page flex flex-col">
			<div className="gap-y-page grid gap-x-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
				<NowPanel hourIso={currentHour} tasks={tasks} onOpen={openTask} />
				<OverduePanel hours={overdue} onComplete={focusHourlyRow} />
			</div>

			<section aria-label="Control horario" className="min-w-0">
				<InstrumentBezel label="Control horario" sublabel="Día operacional de 07:00 a 07:00">
					<HourlyGrid />
				</InstrumentBezel>
			</section>

			<div className="gap-y-page grid gap-x-4 lg:grid-cols-3">
				<OpenMovementsPanel nowIso={nowIso} />
				<ShiftNotesPanel nowIso={nowIso} />
				<CloseProgressPanel progress={progress} pumpHoursSaved={pumpHoursSaved} />
			</div>

			{/* The crew of the shift lives at the bottom of the sidebar (SidebarRoster). */}
			<ShiftRecords onNewEntry={() => setOpenKind(EntryKind.TANK_READING)} />

			<EntryDialog kind={openKind} onKindChange={setOpenKind} tankId={pendingTankId} />
		</div>
	)
}
