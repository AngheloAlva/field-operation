"use client"

/**
 * AmendReasonField — the short reason every correction must carry.
 * Rendered by the capture forms only in amend mode.
 */

import { useId } from "react"
import { FIELD_INPUT_CLASS, FIELD_LABEL_CLASS } from "./formKit"

export interface AmendReasonFieldProps {
	value: string
	onChange: (value: string) => void
}

export function AmendReasonField({ value, onChange }: AmendReasonFieldProps) {
	const fieldId = useId()
	return (
		<div className="flex flex-col gap-1">
			<label htmlFor={fieldId} className={FIELD_LABEL_CLASS}>
				Motivo de la corrección
			</label>
			<input
				id={fieldId}
				type="text"
				value={value}
				onChange={(event) => onChange(event.target.value)}
				placeholder="Ej.: error de digitación"
				maxLength={120}
				className={FIELD_INPUT_CLASS}
			/>
		</div>
	)
}
