"use client"

/**
 * The entries that stay as forms (tank reading, movement, pump hours) and the
 * records the shift has saved. Forms open in a dialog over the shift screen;
 * so does the detail of a record, with its correction trail.
 */

import { useMemo, useState } from "react"
import { getEffectiveRecords } from "@/ops/lib/capture/ledger"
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
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { Tabs } from "@/ops/components/ui/Tabs"
import { TurnoDialog } from "./TurnoDialog"
import { PANEL_NOTE_CLASS, TONAL_BUTTON_CLASS } from "./turnoKit"

export const EntryKind = {
	TANK_READING: CaptureRecordKind.TANK_READING,
	MOVEMENT: CaptureRecordKind.MOVEMENT,
	PUMP_RUN: CaptureRecordKind.PUMP_RUN,
} as const
export type EntryKind = (typeof EntryKind)[keyof typeof EntryKind]

const ENTRY_TABS = [
	{ id: EntryKind.TANK_READING, label: "Lectura de estanque" },
	{ id: EntryKind.MOVEMENT, label: "Movimiento" },
	{ id: EntryKind.PUMP_RUN, label: "Horas de bomba" },
]

export interface EntryDialogProps {
	/** Form shown (null: the dialog is closed). Owned by ShiftScreen so a task can open one. */
	kind: EntryKind | null
	onKindChange: (kind: EntryKind | null) => void
	/** Tank the reading form opens on. */
	tankId?: string
}

/** One dialog for the three form entries; the tabs switch between them. */
export function EntryDialog({ kind, onKindChange, tankId }: EntryDialogProps) {
	return (
		<TurnoDialog open={kind !== null} onClose={() => onKindChange(null)} title="Nuevo registro">
			{kind && (
				<>
					<Tabs
						tabs={ENTRY_TABS}
						activeTab={kind}
						onTabChange={(id) => onKindChange(id as EntryKind)}
						ariaLabel="Tipo de registro"
					/>
					{kind === EntryKind.TANK_READING && (
						<TankReadingForm key={`tank-${tankId ?? ""}`} initialTankId={tankId} />
					)}
					{kind === EntryKind.MOVEMENT && <MovementForm />}
					{kind === EntryKind.PUMP_RUN && <PumpRunForm />}
				</>
			)}
		</TurnoDialog>
	)
}

export interface ShiftRecordsProps {
	onNewEntry: () => void
}

/** Records of the session in force; opening one shows its trail and the way to correct it. */
export function ShiftRecords({ onNewEntry }: ShiftRecordsProps) {
	const world = useOpsStore((state) => state.world)
	const records = useCaptureStore((state) => state.records)
	const [detailId, setDetailId] = useState<string | null>(null)

	// The hourly control is corrected on its own sheet, so it stays out of this list.
	const listed = useMemo(
		() =>
			getEffectiveRecords(records).filter(
				(record) => record.kind !== CaptureRecordKind.HOURLY_CONTROL
			),
		[records]
	)

	return (
		<section aria-label="Registros del turno" className="min-w-0">
			<InstrumentBezel
				label="Registros del turno"
				sublabel={listed.length === 1 ? "1 guardado" : `${listed.length} guardados`}
				actions={
					<button type="button" onClick={onNewEntry} className={TONAL_BUTTON_CLASS}>
						Nuevo registro
					</button>
				}
				className="h-full"
			>
				{listed.length === 0 ? (
					<p className={`${PANEL_NOTE_CLASS} p-4`}>
						Aquí quedan las lecturas, movimientos, horas de bomba y novedades que guarde el turno.
					</p>
				) : (
					<ul className="divide-y">
						{listed.map((record) => (
							<li
								key={record.id}
								className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3"
							>
								<div className="min-w-0 flex-1 basis-56">
									<p className="text-[14px] leading-snug">
										<span className="font-medium">{CAPTURE_KIND_LABELS[record.kind]}.</span>{" "}
										{describeCaptureValues(record.kind, record.values, world)}
									</p>
									<p className={PANEL_NOTE_CLASS}>
										<span className="font-mono">{record.id}</span> ·{" "}
										<ShiftStamp rosterId={record.captureMeta.rosterId} /> · guardado{" "}
										{formatDateTime(record.captureMeta.enteredAt)}
										{record.warnings.length > 0 && (
											<span className="text-ops-warning ml-2 font-medium">
												{record.warnings.length}{" "}
												{record.warnings.length === 1 ? "advertencia" : "advertencias"}
											</span>
										)}
									</p>
								</div>
								<button
									type="button"
									onClick={() => setDetailId(record.id)}
									className={TONAL_BUTTON_CLASS}
								>
									Ver o corregir
								</button>
							</li>
						))}
					</ul>
				)}
			</InstrumentBezel>

			<TurnoDialog
				open={detailId !== null}
				onClose={() => setDetailId(null)}
				title="Detalle del registro"
			>
				{detailId && <AmendmentTrail recordId={detailId} />}
			</TurnoDialog>
		</section>
	)
}
