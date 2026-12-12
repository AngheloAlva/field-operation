"use client"

/**
 * OpenMovementsPanel — movements in course, each with its start, the time
 * elapsed and a way to register its end. The end is entered in a dialog, so
 * the list keeps its shape.
 */

import { useState } from "react"
import { formatTime } from "@/lib/labels"
import { parseVolumeInput } from "@/ops/lib/capture/preview"
import { formatDuration } from "@/ops/lib/daily-report/format"
import { elapsedMinutes } from "@/ops/lib/turno/movements"
import type { OpenMovement } from "@/ops/lib/turno/movements"
import { CommitStatus } from "@/ops/store/captureStore"
import { useTurnoStore } from "@/ops/store/turnoStore"
import { useOpsStore } from "@/ops/store/worldStore"
import { MOVEMENT_TYPE_LABELS, formatM3, nodeName } from "@/ops/components/capture/formKit"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { TurnoDialog } from "./TurnoDialog"
import {
	INLINE_INPUT_CLASS,
	INLINE_LABEL_CLASS,
	PANEL_NOTE_CLASS,
	QUIET_BUTTON_CLASS,
	SOLID_BUTTON_CLASS,
	TIME_INPUT_PROPS,
	TONAL_BUTTON_CLASS,
	instantFromTime,
	timeInputValue,
} from "./turnoKit"

export interface OpenMovementsPanelProps {
	nowIso: string
}

export function OpenMovementsPanel({ nowIso }: OpenMovementsPanelProps) {
	const world = useOpsStore((state) => state.world)
	const movements = useTurnoStore((state) => state.openMovements)
	const [closingId, setClosingId] = useState<string | null>(null)
	const [closedNote, setClosedNote] = useState<string | null>(null)

	const closing = movements.find((movement) => movement.id === closingId)
	const describe = (movement: OpenMovement) =>
		`${MOVEMENT_TYPE_LABELS[movement.type]}: ${nodeName(world, movement.fromNodeId)} → ${nodeName(world, movement.toNodeId)}`

	return (
		<section aria-label="Movimientos en curso" className="min-w-0">
			<InstrumentBezel
				label="Movimientos en curso"
				sublabel={movements.length === 0 ? "Ninguno" : `${movements.length} abiertos`}
				className="h-full"
			>
				{movements.length === 0 ? (
					<p className={`${PANEL_NOTE_CLASS} p-4`}>No hay movimientos abiertos.</p>
				) : (
					<ul className="divide-y">
						{movements.map((movement) => (
							<li
								key={movement.id}
								className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3"
							>
								<div className="min-w-0 flex-1 basis-48">
									<p className="text-[15px] font-medium">{describe(movement)}</p>
									<p className={PANEL_NOTE_CLASS}>
										Inicio{" "}
										<span className="font-mono tabular-nums">{formatTime(movement.startedAt)}</span>{" "}
										· {formatDuration(elapsedMinutes(movement.startedAt, nowIso))} en curso ·
										programado{" "}
										<span className="font-mono whitespace-nowrap tabular-nums">
											{formatM3(movement.programmedM3)}
										</span>
									</p>
								</div>
								<button
									type="button"
									onClick={() => {
										setClosingId(movement.id)
										setClosedNote(null)
									}}
									className={TONAL_BUTTON_CLASS}
								>
									Registrar término
								</button>
							</li>
						))}
					</ul>
				)}
				{closedNote && (
					<p role="status" className="text-ops-ok border-t px-4 py-2.5 text-[13px]">
						{closedNote}
					</p>
				)}
			</InstrumentBezel>

			<TurnoDialog
				open={closing !== undefined}
				onClose={() => setClosingId(null)}
				title="Registrar término"
				description={closing ? describe(closing) : undefined}
			>
				{closing && (
					<FinishForm
						key={closing.id}
						movement={closing}
						nowIso={nowIso}
						onCancel={() => setClosingId(null)}
						onFinished={(recordId) => {
							setClosingId(null)
							setClosedNote(`Término guardado: registro ${recordId}.`)
						}}
					/>
				)}
			</TurnoDialog>
		</section>
	)
}

interface FinishFormProps {
	movement: OpenMovement
	nowIso: string
	onCancel: () => void
	onFinished: (recordId: string) => void
}

function FinishForm({ movement, nowIso, onCancel, onFinished }: FinishFormProps) {
	const finishMovement = useTurnoStore((state) => state.finishMovement)
	// Null until the operator edits it: the field follows the clock meanwhile.
	const [time, setTime] = useState<string | null>(null)
	const [volume, setVolume] = useState("")
	const [error, setError] = useState<string | null>(null)

	const shownTime = time ?? timeInputValue(nowIso)
	const endedAt = instantFromTime(shownTime, nowIso)
	const volumeM3 = parseVolumeInput(volume)
	const timeId = `${movement.id}-fin-hora`
	const volumeId = `${movement.id}-fin-volumen`

	function submit(event: React.FormEvent) {
		event.preventDefault()
		if (!endedAt || volumeM3 === null) {
			setError("Indique la hora de término y el volumen final.")
			return
		}
		if (Date.parse(endedAt) <= Date.parse(movement.startedAt)) {
			setError("La hora de término debe ser posterior al inicio.")
			return
		}
		const result = finishMovement(movement.id, { endedAt, volumeM3 })
		if (!result) return
		if (result.status === CommitStatus.COMMITTED) {
			onFinished(result.record.id)
			return
		}
		setError(result.status === CommitStatus.BLOCKED ? result.issues[0].message : result.message)
	}

	return (
		<form
			onSubmit={submit}
			aria-label={`Registrar término de ${MOVEMENT_TYPE_LABELS[movement.type]}`}
			className="flex flex-col gap-3"
			noValidate
		>
			<div className="grid grid-cols-2 gap-3">
				<div className="flex flex-col gap-1">
					<label htmlFor={volumeId} className={INLINE_LABEL_CLASS}>
						Volumen final (m³)
					</label>
					<input
						id={volumeId}
						type="text"
						inputMode="decimal"
						autoFocus
						value={volume}
						onChange={(event) => {
							setVolume(event.target.value)
							setError(null)
						}}
						placeholder={Math.round(movement.programmedM3).toLocaleString("es-CL")}
						className={`${INLINE_INPUT_CLASS} text-right font-mono tabular-nums`}
					/>
				</div>
				<div className="flex flex-col gap-1">
					<label htmlFor={timeId} className={INLINE_LABEL_CLASS}>
						Hora de término
					</label>
					<input
						id={timeId}
						{...TIME_INPUT_PROPS}
						value={shownTime}
						onChange={(event) => setTime(event.target.value)}
						className={`${INLINE_INPUT_CLASS} font-mono tabular-nums`}
					/>
				</div>
			</div>
			{/* Reserved line: the message appears without moving the buttons. */}
			<p role="alert" className="text-ops-critical min-h-5 text-[13px] leading-snug">
				{error}
			</p>
			<div className="flex justify-end gap-2">
				<button type="button" onClick={onCancel} className={QUIET_BUTTON_CLASS}>
					Cancelar
				</button>
				<button type="submit" className={SOLID_BUTTON_CLASS}>
					Guardar
				</button>
			</div>
		</form>
	)
}
