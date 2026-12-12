"use client"

/**
 * ShiftNotesPanel — what the shift has already written down, plus one row to
 * add a new note in place: time, type and description, Enter to save.
 */

import { useState } from "react"
import { formatTime } from "@/lib/labels"
import { operationalDayStart } from "@/ops/lib/turno/hourly"
import { shiftLabelOf } from "@/ops/lib/capture/shift"
import { CommitStatus, useCaptureStore } from "@/ops/store/captureStore"
import { useOpsStore } from "@/ops/store/worldStore"
import { SHIFT_NOTE_TYPE_OPTIONS } from "@/ops/components/capture/formKit"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import {
	INLINE_INPUT_CLASS,
	PANEL_NOTE_CLASS,
	TIME_INPUT_PROPS,
	instantFromTime,
	timeInputValue,
} from "./turnoKit"

function typeLabel(type: string): string {
	return SHIFT_NOTE_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? type
}

export interface ShiftNotesPanelProps {
	nowIso: string
}

export function ShiftNotesPanel({ nowIso }: ShiftNotesPanelProps) {
	const world = useOpsStore((state) => state.world)
	// Null until the operator edits it: the field follows the clock meanwhile.
	const [time, setTime] = useState<string | null>(null)
	const [type, setType] = useState<string>(SHIFT_NOTE_TYPE_OPTIONS[0].value)
	const [description, setDescription] = useState("")
	const [error, setError] = useState<string | null>(null)

	const dayStart = operationalDayStart(nowIso)
	const notes = (world?.shiftLogEntries ?? [])
		.filter((entry) => entry.timestamp >= dayStart)
		.sort((a, b) => b.timestamp.localeCompare(a.timestamp))

	const shownTime = time ?? timeInputValue(nowIso)

	function submit(event: React.FormEvent) {
		event.preventDefault()
		const at = instantFromTime(shownTime, nowIso)
		if (!at) {
			setError("Indique la hora como hh:mm.")
			return
		}
		if (description.trim() === "") {
			setError("Escriba la descripción de la novedad.")
			return
		}
		const result = useCaptureStore.getState().commitShiftNote({ type, description, at })
		if (result.status === CommitStatus.COMMITTED) {
			setDescription("")
			setTime(null)
			setError(null)
			return
		}
		setError(result.status === CommitStatus.BLOCKED ? result.issues[0].message : result.message)
	}

	return (
		<section aria-label="Novedades del turno" className="min-w-0">
			<InstrumentBezel
				label="Novedades del turno"
				sublabel={notes.length === 1 ? "1 anotada" : `${notes.length} anotadas`}
				className="h-full"
			>
				{/* One quiet row to add a note: time, type, description, Enter. */}
				<form
					onSubmit={submit}
					aria-label="Agregar novedad"
					className="bg-muted/30 grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2 border-b px-4 py-3"
					noValidate
				>
					<input
						{...TIME_INPUT_PROPS}
						aria-label="Hora de la novedad"
						value={shownTime}
						onChange={(event) => setTime(event.target.value)}
						className={`${INLINE_INPUT_CLASS} px-2 font-mono tabular-nums`}
					/>
					<select
						aria-label="Tipo de novedad"
						value={type}
						onChange={(event) => setType(event.target.value)}
						className={INLINE_INPUT_CLASS}
					>
						{SHIFT_NOTE_TYPE_OPTIONS.map((option) => (
							<option key={option.value} value={option.value}>
								{option.label}
							</option>
						))}
					</select>
					<input
						type="text"
						aria-label="Descripción de la novedad"
						value={description}
						onChange={(event) => {
							setDescription(event.target.value)
							setError(null)
						}}
						placeholder="Escriba la novedad y presione Enter"
						maxLength={280}
						className={`${INLINE_INPUT_CLASS} col-span-2`}
					/>
					{error && (
						<p role="alert" className="text-ops-critical col-span-full text-[13px] leading-snug">
							{error}
						</p>
					)}
					<button type="submit" className="sr-only">
						Guardar novedad
					</button>
				</form>

				{notes.length === 0 ? (
					<p className={`${PANEL_NOTE_CLASS} p-4`}>Aún no hay novedades en este día operacional.</p>
				) : (
					<ol className="divide-y">
						{notes.map((note) => (
							<li
								key={note.id}
								className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-2 px-4 py-2.5 text-[14px] leading-snug"
								title={note.rosterId ? shiftLabelOf(world, note.rosterId) : undefined}
							>
								<span className="font-mono tabular-nums">{formatTime(note.timestamp)}</span>
								<span>
									<span className="font-medium">{typeLabel(note.type)}.</span> {note.description}
								</span>
							</li>
						))}
					</ol>
				)}
			</InstrumentBezel>
		</section>
	)
}
