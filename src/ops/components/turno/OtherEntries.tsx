"use client"

/**
 * OtherEntries — the entry types that stay as forms (tank reading, movement,
 * pump hours), opened in place inside the shift screen, and the records the
 * shift has saved, each with its correction trail.
 */

import { useMemo, useState } from "react"
import { getEffectiveRecords } from "@/ops/lib/capture/ledger"
import { cn } from "@/ops/lib/cn"
import { CaptureRecordKind, useCaptureStore } from "@/ops/store/captureStore"
import { useOpsStore } from "@/ops/store/worldStore"
import { AmendmentTrail } from "@/ops/components/capture/AmendmentTrail"
import { MovementForm } from "@/ops/components/capture/MovementForm"
import { PumpRunForm } from "@/ops/components/capture/PumpRunForm"
import { ShiftStamp } from "@/ops/components/capture/ShiftStamp"
import { TankReadingForm } from "@/ops/components/capture/TankReadingForm"
import {
	CAPTURE_KIND_LABELS,
	describeCaptureValues,
	formatDateTime,
} from "@/ops/components/capture/formKit"
import { OUTLINE_BUTTON_CLASS, PANEL_CLASS, PANEL_NOTE_CLASS, PANEL_TITLE_CLASS } from "./turnoKit"

export const EntryKind = {
	TANK_READING: CaptureRecordKind.TANK_READING,
	MOVEMENT: CaptureRecordKind.MOVEMENT,
	PUMP_RUN: CaptureRecordKind.PUMP_RUN,
} as const
export type EntryKind = (typeof EntryKind)[keyof typeof EntryKind]

const ENTRY_LABEL: Record<EntryKind, string> = {
	TANK_READING: "Lectura de estanque",
	MOVEMENT: "Movimiento",
	PUMP_RUN: "Horas de bomba",
}

const ENTRY_KINDS: readonly EntryKind[] = [
	EntryKind.TANK_READING,
	EntryKind.MOVEMENT,
	EntryKind.PUMP_RUN,
]

export interface OtherEntriesProps {
	/** Form open right now (null: none). Owned by ShiftScreen so a task can open one. */
	openKind: EntryKind | null
	onOpenKindChange: (kind: EntryKind | null) => void
	/** Tank the reading form opens on. */
	tankId?: string
}

export function OtherEntries({ openKind, onOpenKindChange, tankId }: OtherEntriesProps) {
	return (
		<section id="turno-otros" aria-labelledby="turno-otros-titulo" className={PANEL_CLASS}>
			<h2 id="turno-otros-titulo" className={PANEL_TITLE_CLASS}>
				Otros registros
			</h2>
			<div className="flex flex-wrap gap-2" role="group" aria-label="Tipo de registro">
				{ENTRY_KINDS.map((kind) => (
					<button
						key={kind}
						type="button"
						aria-expanded={openKind === kind}
						onClick={() => onOpenKindChange(openKind === kind ? null : kind)}
						className={cn(
							OUTLINE_BUTTON_CLASS,
							openKind === kind && "border-primary bg-primary/10 text-primary"
						)}
					>
						{ENTRY_LABEL[kind]}
					</button>
				))}
			</div>

			{openKind && (
				<div className="max-w-[40rem] rounded-lg border p-3 sm:p-4">
					{openKind === EntryKind.TANK_READING && (
						<TankReadingForm key={`tank-${tankId ?? ""}`} initialTankId={tankId} />
					)}
					{openKind === EntryKind.MOVEMENT && <MovementForm />}
					{openKind === EntryKind.PUMP_RUN && <PumpRunForm />}
				</div>
			)}
		</section>
	)
}

/** Records of the session in force, with the trail and the way to correct them. */
export function ShiftRecords() {
	const world = useOpsStore((state) => state.world)
	const records = useCaptureStore((state) => state.records)
	const [trailRecordId, setTrailRecordId] = useState<string | null>(null)

	// The hourly control is corrected on its own sheet, so it stays out of this list.
	const listed = useMemo(
		() =>
			getEffectiveRecords(records).filter(
				(record) => record.kind !== CaptureRecordKind.HOURLY_CONTROL
			),
		[records]
	)

	return (
		<section aria-labelledby="turno-registros" className={PANEL_CLASS}>
			<h2 id="turno-registros" className={PANEL_TITLE_CLASS}>
				Registros del turno
			</h2>
			{listed.length === 0 ? (
				<p className={PANEL_NOTE_CLASS}>
					Aquí quedan las lecturas, movimientos, horas de bomba y novedades que guarde el turno.
				</p>
			) : (
				<ul className="flex flex-col gap-2">
					{listed.map((record) => {
						const expanded = trailRecordId === record.id
						return (
							<li key={record.id} className="flex flex-col gap-1.5 rounded-lg border p-3">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<span className="text-[14px] font-medium">
										<span className="font-mono">{record.id}</span> ·{" "}
										{CAPTURE_KIND_LABELS[record.kind]}
									</span>
									<button
										type="button"
										aria-expanded={expanded}
										onClick={() => setTrailRecordId(expanded ? null : record.id)}
										className={OUTLINE_BUTTON_CLASS}
									>
										{expanded ? "Ocultar detalle" : "Ver o corregir"}
									</button>
								</div>
								<p className="text-[14px] leading-snug">
									{describeCaptureValues(record.kind, record.values, world)}
								</p>
								<p className={PANEL_NOTE_CLASS}>
									<ShiftStamp rosterId={record.captureMeta.rosterId} /> · guardado{" "}
									{formatDateTime(record.captureMeta.enteredAt)}
									{record.warnings.length > 0 && (
										<span className="text-ops-warning ml-2 font-medium">
											{record.warnings.length}{" "}
											{record.warnings.length === 1 ? "advertencia" : "advertencias"}
										</span>
									)}
								</p>
								{expanded && <AmendmentTrail recordId={record.id} />}
							</li>
						)
					})}
				</ul>
			)}
		</section>
	)
}
