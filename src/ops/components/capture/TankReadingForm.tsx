"use client"

/**
 * TankReadingForm — a gauged tank level (MV-11, PLAN_MEJORAS_VENTA §6.1 #1).
 *
 * The operator picks a tank and types the level in millimetres, which is what
 * the gauge reads; the volume is calculated. The value is validated AT ENTRY
 * (lib/capture/validate): impossible data (above capacity, negative)
 * hard-blocks the save button; unusual data (diff beyond tolerance,
 * implausible jump) warns but passes. A valid entry is saved straight through
 * captureStore, attributed to the shift in course, so the hero / balance /
 * descuadre update live.
 *
 * With `amendRecordId` the same form corrects an existing record with ledger
 * semantics: it asks for a short reason and the commit creates a NEW record
 * superseding the original (MV-8).
 */

import { useId, useState } from "react"
import type { PipelineWorld } from "@/ops/lib/domain"
import { validateTankReading, hasBlockingIssue } from "@/ops/lib/capture/validate"
import type { CaptureIssue, TankReadingInput } from "@/ops/lib/capture/validate"
import {
	deriveTankReadingPreview,
	parseDecimalInput,
	parseVolumeInput,
} from "@/ops/lib/capture/preview"
import { levelM3ToMm, levelMmToM3 } from "@/ops/lib/turno/hourly"
import { useOpsStore } from "@/ops/store/worldStore"
import { useSimulationStore } from "@/ops/store/simulationStore"
import { useCaptureStore, CommitStatus, CaptureRecordKind } from "@/ops/store/captureStore"
import type { CaptureRecord } from "@/ops/store/captureStore"
import { shortStationName } from "@/ops/components/shared/stationName"
import { AmendReasonField } from "./AmendReasonField"
import { IssueList } from "./IssueList"
import { DerivedPreview } from "./DerivedPreview"
import { CaptureSelect } from "./CaptureSelect"
import { RecordTimeField, useRecordTime } from "./RecordTimeField"
import {
	FIELD_INPUT_CLASS,
	FIELD_LABEL_CLASS,
	PRIMARY_BUTTON_CLASS,
	formatM3,
	formatMm,
} from "./formKit"

export interface TankReadingFormProps {
	/** When set, the form amends this ledger record instead of creating a fresh one. */
	amendRecordId?: string
	/** Tank the form opens on (ignored when amending). */
	initialTankId?: string
	onCommitted?: (record: CaptureRecord) => void
}

interface FeedbackMessage {
	tone: "ok" | "critical"
	text: string
}

function signedM3(value: number): string {
	return `${value >= 0 ? "+" : ""}${formatM3(value)}`
}

export function TankReadingForm({
	amendRecordId,
	initialTankId,
	onCommitted,
}: TankReadingFormProps) {
	const world: PipelineWorld | null = useOpsStore((s) => s.world)
	const records = useCaptureStore((s) => s.records)

	const original = amendRecordId ? records.find((r) => r.id === amendRecordId) : undefined
	const originalReading = original?.kind === CaptureRecordKind.TANK_READING ? original : undefined

	const [tankId, setTankId] = useState<string>(
		() => originalReading?.values.tankId ?? initialTankId ?? world?.tanks[0]?.id ?? ""
	)
	const [level, setLevel] = useState<string>(() => {
		if (!originalReading) return ""
		const originalTank = world?.tanks.find((t) => t.id === originalReading.values.tankId)
		const levelMm =
			originalReading.values.levelMm ??
			(originalTank ? levelM3ToMm(originalTank, originalReading.values.levelM3) : null)
		return levelMm === null ? "" : Math.round(levelMm).toLocaleString("es-CL")
	})
	const [temperature, setTemperature] = useState<string>("")
	const [time, setTime] = useState<string | null>(null)
	const [reason, setReason] = useState("")
	const [feedback, setFeedback] = useState<FeedbackMessage | null>(null)
	const [commitIssues, setCommitIssues] = useState<CaptureIssue[]>([])

	const tankFieldId = useId()
	const levelFieldId = useId()
	const tempFieldId = useId()

	const tank = world?.tanks.find((t) => t.id === tankId)
	const liveLevel = useSimulationStore((state) => state.tankLevels[tankId])
	const recordTime = useRecordTime(time)
	const parsedLevelMm = parseVolumeInput(level)
	const parsedTemp = parseDecimalInput(temperature)

	const input: TankReadingInput | null =
		parsedLevelMm !== null && tank && recordTime.at
			? {
					tankId,
					levelM3: levelMmToM3(tank, parsedLevelMm),
					levelMm: parsedLevelMm,
					temperatureF: parsedTemp ?? undefined,
					at: recordTime.at,
				}
			: null

	// MV-6 — validation AT ENTRY, not in a later report. Cheap enough to run
	// on every render (array lookups over the world), so no memo bookkeeping.
	const entryIssues: CaptureIssue[] =
		world && input ? validateTankReading(world, input, liveLevel) : []
	const preview =
		world && input
			? deriveTankReadingPreview(world, input.tankId, input.levelM3, input.temperatureF, liveLevel)
			: null

	const blocked = hasBlockingIssue(entryIssues)
	const canConfirm = input !== null && !blocked && (!amendRecordId || reason.trim() !== "")

	if (!world) {
		return (
			<p className="text-muted-foreground text-[13px]">
				Los datos del oleoducto aún no están disponibles.
			</p>
		)
	}

	if (amendRecordId && !originalReading) {
		return (
			<p role="alert" className="text-ops-critical text-[13px]">
				El registro a corregir no existe o no es una lectura de estanque.
			</p>
		)
	}

	function save() {
		if (!input) return
		const store = useCaptureStore.getState()
		const result = amendRecordId
			? store.amendRecord(amendRecordId, input, reason)
			: store.commitTankReading(input)

		switch (result.status) {
			case CommitStatus.COMMITTED: {
				const warnCount = result.warnings.length
				setCommitIssues([])
				setFeedback({
					tone: "ok",
					text: `Registro ${result.record.id} guardado${
						warnCount > 0 ? ` (${warnCount} advertencia${warnCount > 1 ? "s" : ""})` : ""
					}. El nivel ya se refleja en el diagrama y el balance.`,
				})
				if (!amendRecordId) {
					setLevel("")
					setTemperature("")
					setTime(null)
				}
				onCommitted?.(result.record)
				break
			}
			case CommitStatus.BLOCKED:
				setFeedback(null)
				setCommitIssues(result.issues)
				break
			case CommitStatus.REJECTED:
				setCommitIssues([])
				setFeedback({ tone: "critical", text: result.message })
				break
		}
	}

	return (
		<form
			aria-label={amendRecordId ? "Corregir lectura de estanque" : "Lectura de estanque"}
			className="flex flex-col gap-3"
			onSubmit={(e) => {
				e.preventDefault()
				if (canConfirm) save()
			}}
			noValidate
		>
			<div className="flex flex-col gap-1">
				<label htmlFor={tankFieldId} className={FIELD_LABEL_CLASS}>
					Estanque
				</label>
				<CaptureSelect
					id={tankFieldId}
					value={tankId}
					onValueChange={setTankId}
					items={world.tanks.map((t) => {
						const station = world.stations.find((s) => s.id === t.stationId)
						return {
							value: t.id,
							label: `${t.tag}${station ? ` · ${shortStationName(station.name)}` : ""}`,
						}
					})}
				/>
				{tank && (
					<p className="text-muted-foreground text-[13px]">
						Stock actual:{" "}
						<span className="font-mono tabular-nums">
							{formatM3(liveLevel ?? tank.currentLevelM3)}
						</span>{" "}
						· Capacidad: <span className="font-mono tabular-nums">{formatM3(tank.capacityM3)}</span>{" "}
						· Altura: <span className="font-mono tabular-nums">{formatMm(tank.heightMm)}</span>
					</p>
				)}
			</div>

			<div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
				<div className="flex flex-col gap-1">
					<label htmlFor={levelFieldId} className={FIELD_LABEL_CLASS}>
						Nivel (mm)
					</label>
					<input
						id={levelFieldId}
						type="text"
						inputMode="decimal"
						value={level}
						onChange={(e) => {
							setLevel(e.target.value)
							setFeedback(null)
							setCommitIssues([])
						}}
						placeholder={
							tank
								? Math.round(levelM3ToMm(tank, liveLevel ?? tank.currentLevelM3)).toLocaleString(
										"es-CL"
									)
								: "0"
						}
						className={`${FIELD_INPUT_CLASS} font-mono`}
					/>
				</div>

				<div className="flex flex-col gap-1">
					<label htmlFor={tempFieldId} className={FIELD_LABEL_CLASS}>
						Temperatura (°F), opcional
					</label>
					<input
						id={tempFieldId}
						type="text"
						inputMode="decimal"
						value={temperature}
						onChange={(e) => setTemperature(e.target.value)}
						placeholder={tank ? tank.temperatureF.toFixed(0) : "60"}
						className={`${FIELD_INPUT_CLASS} font-mono`}
					/>
				</div>

				<RecordTimeField value={time} onChange={setTime} />
			</div>

			<DerivedPreview
				rows={[
					{ label: "Volumen calculado", value: preview ? formatM3(preview.newStockM3) : null },
					{
						label: "Variación respecto de la lectura anterior",
						value: preview ? signedM3(preview.deltaM3) : null,
					},
				]}
				details={[
					{
						label: "Volumen a 15 °C",
						value: preview ? formatM3(preview.volumes.volume15CM3) : null,
					},
					{
						label: "Volumen a 60 °F",
						value: preview ? formatM3(preview.volumes.volume60FM3) : null,
					},
					{
						label: "Descuadre estimado",
						value: preview
							? `${formatM3(preview.mismatch.afterM3)} (${preview.mismatch.afterPct.toLocaleString("es-CL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %)`
							: null,
					},
					{
						label: "Base térmica",
						value: preview ? `${preview.temperatureF.toLocaleString("es-CL")} °F` : null,
					},
				]}
			/>

			{amendRecordId && <AmendReasonField value={reason} onChange={setReason} />}

			{/* Room for one message is always there, so a warning does not push the button. */}
			<div className="flex min-h-14 flex-col justify-end gap-2">
				<IssueList issues={[...entryIssues, ...commitIssues]} />
				{feedback && (
					<p
						role={feedback.tone === "critical" ? "alert" : "status"}
						className={
							feedback.tone === "ok"
								? "border-ops-ok bg-ops-ok-bg text-ops-ok border-l-2 px-3 py-2 text-[13px] leading-snug"
								: "text-ops-critical text-[13px] leading-snug"
						}
					>
						{feedback.text}
					</p>
				)}
			</div>

			<button type="submit" disabled={!canConfirm} className={PRIMARY_BUTTON_CLASS}>
				{amendRecordId ? "Guardar corrección" : "Guardar"}
			</button>
		</form>
	)
}
