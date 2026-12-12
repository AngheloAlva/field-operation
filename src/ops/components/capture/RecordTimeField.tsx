"use client"

/**
 * RecordTimeField — the time a reading or event belongs to. It follows the
 * clock until the operator edits it, so a reading can be entered late with
 * its real time.
 */

import { useId } from "react"
import { useDemoNow } from "@/ops/hooks/useDemoNow"
import { TIME_INPUT_PROPS, instantFromTime, timeInputValue } from "@/ops/components/turno/turnoKit"
import { FIELD_INPUT_CLASS, FIELD_LABEL_CLASS } from "./formKit"

export interface RecordTimeFieldProps {
	/** Time typed by the operator, or null while the field follows the clock. */
	value: string | null
	onChange: (value: string) => void
}

/** The instant a form should save with: the typed time, or now. Null when the time is not hh:mm. */
export function useRecordTime(value: string | null): { shown: string; at: string | null } {
	const nowIso = useDemoNow()
	const shown = value ?? timeInputValue(nowIso)
	return { shown, at: instantFromTime(shown, nowIso) }
}

export function RecordTimeField({ value, onChange }: RecordTimeFieldProps) {
	const fieldId = useId()
	const { shown, at } = useRecordTime(value)
	return (
		<div className="flex flex-col gap-1">
			<label htmlFor={fieldId} className={FIELD_LABEL_CLASS}>
				Hora del registro
			</label>
			<input
				id={fieldId}
				{...TIME_INPUT_PROPS}
				value={shown}
				aria-invalid={at === null}
				onChange={(event) => onChange(event.target.value)}
				className={`${FIELD_INPUT_CLASS} max-w-32 font-mono`}
			/>
		</div>
	)
}
