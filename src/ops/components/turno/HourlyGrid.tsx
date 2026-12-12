"use client"

/**
 * HourlyGrid — the hourly control as a sheet, like the spreadsheet it
 * replaces: one row per hour of the operational day (07:00 to 07:00), the
 * earlier hours in sight, the hour in course highlighted and focused.
 *
 * Keyboard: Tab walks the cells, Enter goes down a row, the arrows move
 * between cells. A row saves itself when the operator leaves it complete;
 * changing a row that was already saved asks for a short reason first.
 * A value in the wrong format is not accepted; an unusual one is marked in
 * its cell and explained in the line above the sheet, which always takes the
 * same room, so nothing on the screen moves.
 */

import { useEffect, useMemo, useRef, useState } from "react"
import type { FocusEvent, KeyboardEvent } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Alert02Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import type { Tank } from "@/ops/lib/domain"
import { formatTime } from "@/lib/labels"
import { hourStartIso } from "@/ops/lib/clock"
import { cn } from "@/ops/lib/cn"
import {
	HOURLY_FIELDS,
	HourlyField,
	calculateHourly,
	demoReceivingTank,
	draftFromInput,
	emptyDraft,
	formatHourlyCell,
	hourlyCellWarning,
	inputFromDraft,
	operationalDayHours,
	operationalDayStart,
	parseHourlyCell,
	sameHourlyValues,
} from "@/ops/lib/turno/hourly"
import type { HourlyControlInput, HourlyDraft, NumericHourlyField } from "@/ops/lib/turno/hourly"
import { useDemoNow } from "@/ops/hooks/useDemoNow"
import { useOpsStore } from "@/ops/store/worldStore"
import { CommitStatus, effectiveHourlyRows, useCaptureStore } from "@/ops/store/captureStore"
import { CaptureSelect } from "@/ops/components/capture/CaptureSelect"
import { shortStationName } from "@/ops/components/shared/stationName"

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

const COLUMN_LABEL: Record<HourlyField, string> = {
	originM3: "Vol. origen",
	destinationM3: "Vol. destino",
	tankId: "Estanque receptor",
	levelMm: "Nivel",
	temperatureF: "Temperatura",
	apiGravity: "API",
}

const COLUMN_UNIT: Record<HourlyField, string> = {
	originM3: "m³",
	destinationM3: "m³",
	tankId: "",
	levelMm: "mm",
	temperatureF: "°F",
	apiGravity: "°API",
}

/** Keys the sheet handles on the tank cell instead of letting them open its list. */
const GRID_KEYS = new Set(["Enter", "ArrowUp", "ArrowDown"])

const KEYBOARD_HINT =
	"Tab avanza · Enter baja a la hora siguiente · las flechas mueven entre celdas"

/** DOM id of one cell; also how the rest of the shift screen sends focus here. */
export function hourlyCellId(hourIso: string, field: HourlyField): string {
	return `hc-${hourIso.slice(0, 13)}-${field}`
}

function isNumericField(field: HourlyField): field is NumericHourlyField {
	return field !== HourlyField.TANK
}

/**
 * Send focus to an hour of the sheet: its first empty cell, or its first cell
 * when the row is complete. Returns false when the row is not editable yet.
 */
export function focusHourlyRow(hourIso: string): boolean {
	const cells = HOURLY_FIELDS.map((field) =>
		document.getElementById(hourlyCellId(hourIso, field))
	).filter((cell): cell is HTMLElement => cell !== null)
	if (cells.length === 0) return false
	const target =
		cells.find((cell) => cell instanceof HTMLInputElement && cell.value === "") ?? cells[0]
	target.focus({ preventScroll: true })
	target.scrollIntoView?.({ block: "center", inline: "nearest" })
	return true
}

function signed(value: number): string {
	return value.toLocaleString("es-CL", {
		maximumFractionDigits: 1,
		useGrouping: "always",
		signDisplay: "exceptZero",
	})
}

function whole(value: number): string {
	return value.toLocaleString("es-CL", { maximumFractionDigits: 0, useGrouping: "always" })
}

interface CellRef {
	hourIso: string
	field: HourlyField
}

interface PendingCorrection {
	hourIso: string
	recordId: string
	input: HourlyControlInput
}

export interface HourlyGridProps {
	/** Focus the hour in course when the sheet mounts (off on touch screens). */
	autoFocus?: boolean
}

export function HourlyGrid({ autoFocus = true }: HourlyGridProps) {
	const world = useOpsStore((state) => state.world)
	const records = useCaptureStore((state) => state.records)
	const nowIso = useDemoNow()

	const [drafts, setDrafts] = useState<Record<string, HourlyDraft>>({})
	const [active, setActive] = useState<CellRef | null>(null)
	const [refused, setRefused] = useState<(CellRef & { message: string }) | null>(null)
	const [correction, setCorrection] = useState<PendingCorrection | null>(null)
	const [reason, setReason] = useState("")

	const scrollRef = useRef<HTMLDivElement>(null)
	const reasonRef = useRef<HTMLInputElement>(null)
	/** Set before focus is moved by code, so the blur it causes does not save the row twice. */
	const skipBlurRef = useRef(false)
	// The tank list is a popup: focus leaving the cell for it is not leaving the row.
	const tankListOpenRef = useRef(false)
	const focusedOnceRef = useRef(false)

	const savedRows = useMemo(() => effectiveHourlyRows(records), [records])
	const savedByHour = useMemo(
		() => new Map(savedRows.map((record) => [record.values.hourIso, record])),
		[savedRows]
	)

	const currentHour = hourStartIso(nowIso)
	const hours = useMemo(() => operationalDayHours(operationalDayStart(nowIso)), [nowIso])
	const tanks: Tank[] = world?.tanks ?? []
	const tankItems = useMemo(
		() =>
			(world?.tanks ?? []).map((tank) => {
				const station = world?.stations.find((candidate) => candidate.id === tank.stationId)
				return {
					value: tank.id,
					label: `${tank.tag}${station ? ` · ${shortStationName(station.name)}` : ""}`,
				}
			}),
		[world]
	)
	const fallbackTankId = world ? (demoReceivingTank(world)?.id ?? "") : ""

	/** What a row holds before the operator touches it: its saved values, or blank with the usual tank. */
	function baseDraft(hourIso: string): HourlyDraft {
		const saved = savedByHour.get(hourIso)
		if (saved) return draftFromInput(saved.values)
		const earlier = savedRows.filter((row) => row.values.hourIso < hourIso).at(-1)
		return emptyDraft(earlier?.values.tankId ?? fallbackTankId)
	}

	function draftOf(hourIso: string): HourlyDraft {
		return drafts[hourIso] ?? baseDraft(hourIso)
	}

	const editableHours = hours.filter((hour) => hour <= currentHour)

	// Focus the hour in course once, with the earlier hours left in sight above it.
	useEffect(() => {
		if (!autoFocus || focusedOnceRef.current) return
		focusedOnceRef.current = true
		const finePointer = window.matchMedia?.("(pointer: fine)").matches ?? true
		const container = scrollRef.current
		const row = container?.querySelector<HTMLElement>("[data-current-hour]")
		if (container && row) {
			container.scrollTop = Math.max(
				0,
				row.offsetTop - container.clientHeight + row.offsetHeight * 2
			)
		}
		if (!finePointer) return
		const cells = HOURLY_FIELDS.map((field) =>
			document.getElementById(hourlyCellId(currentHour, field))
		)
		const target =
			cells.find((cell) => cell instanceof HTMLInputElement && cell.value === "") ?? cells[0]
		target?.focus({ preventScroll: true })
	}, [autoFocus, currentHour])

	useEffect(() => {
		if (correction) reasonRef.current?.focus()
	}, [correction])

	if (!world) return null

	// -----------------------------------------------------------------------
	// Editing
	// -----------------------------------------------------------------------

	function dropDraft(hourIso: string) {
		setDrafts((current) => {
			if (!(hourIso in current)) return current
			const next = { ...current }
			delete next[hourIso]
			return next
		})
	}

	function updateCell(hourIso: string, field: HourlyField, value: string) {
		setDrafts((current) => ({
			...current,
			[hourIso]: { ...(current[hourIso] ?? baseDraft(hourIso)), [field]: value },
		}))
		if (refused?.hourIso === hourIso && refused.field === field) setRefused(null)
	}

	/**
	 * Leaving a cell: a value in the wrong format is not accepted (the cell goes
	 * back to what it held), a good one is shown in the house format.
	 */
	function settleCell(hourIso: string, field: HourlyField): HourlyDraft {
		const draft = draftOf(hourIso)
		if (!isNumericField(field)) return draft
		const raw = draft[field].trim()
		let settled = raw
		if (raw !== "") {
			const value = parseHourlyCell(field, raw)
			if (value === null) {
				settled = baseDraft(hourIso)[field]
				setRefused({
					hourIso,
					field,
					message: `No se aceptó «${raw}» en ${COLUMN_LABEL[field]} de las ${formatTime(hourIso)}: escriba solo números, por ejemplo 1.234,5.`,
				})
			} else {
				settled = formatHourlyCell(field, value)
			}
		}
		if (settled === draft[field]) return draft
		const next = { ...draft, [field]: settled }
		setDrafts((current) => ({ ...current, [hourIso]: next }))
		return next
	}

	/** Leaving a row: save it when complete; a changed saved row waits for its reason. */
	function leaveRow(hourIso: string, draft: HourlyDraft): "saved" | "correction" | "idle" {
		const input = inputFromDraft(hourIso, draft)
		if (!input) return "idle"
		// Read the ledger fresh: a save made earlier in this same event is already in it.
		const saved = effectiveHourlyRows(useCaptureStore.getState().records).find(
			(record) => record.values.hourIso === hourIso
		)
		if (saved) {
			if (sameHourlyValues(saved.values, input)) {
				dropDraft(hourIso)
				return "idle"
			}
			if (correction?.hourIso !== hourIso) setReason("")
			setCorrection({ hourIso, recordId: saved.id, input })
			return "correction"
		}
		const result = useCaptureStore.getState().commitHourlyControl(input)
		if (result.status === CommitStatus.COMMITTED) {
			dropDraft(hourIso)
			return "saved"
		}
		setRefused({
			hourIso,
			field: HourlyField.ORIGIN,
			message: result.status === CommitStatus.BLOCKED ? result.issues[0].message : result.message,
		})
		return "idle"
	}

	function moveFocus(hourIso: string, field: HourlyField): boolean {
		const target = document.getElementById(hourlyCellId(hourIso, field))
		if (!target) return false
		target.focus()
		if (target instanceof HTMLInputElement) target.select()
		return true
	}

	function handleBlur(event: FocusEvent<HTMLElement>, hourIso: string, field: HourlyField) {
		if (skipBlurRef.current) {
			skipBlurRef.current = false
			return
		}
		const settled = settleCell(hourIso, field)
		const next = event.relatedTarget instanceof HTMLElement ? event.relatedTarget : null
		const sameRow = next?.closest("[data-hour]")?.getAttribute("data-hour") === hourIso
		if (!sameRow) leaveRow(hourIso, settled)
	}

	function handleKeyDown(event: KeyboardEvent<HTMLElement>, hourIso: string, field: HourlyField) {
		const rowIndex = editableHours.indexOf(hourIso)
		const fieldIndex = HOURLY_FIELDS.indexOf(field)
		const target = event.currentTarget

		switch (event.key) {
			case "Enter": {
				event.preventDefault()
				const outcome = leaveRow(hourIso, settleCell(hourIso, field))
				const below = editableHours[rowIndex + 1]
				if (outcome !== "correction" && below) {
					skipBlurRef.current = true
					if (!moveFocus(below, field)) skipBlurRef.current = false
				}
				return
			}
			case "ArrowDown":
			case "ArrowUp": {
				event.preventDefault()
				const other = editableHours[rowIndex + (event.key === "ArrowDown" ? 1 : -1)]
				if (other) moveFocus(other, field)
				return
			}
			case "ArrowLeft":
			case "ArrowRight": {
				const forward = event.key === "ArrowRight"
				if (target instanceof HTMLInputElement) {
					const collapsed = target.selectionStart === target.selectionEnd
					const atEdge = forward
						? target.selectionEnd === target.value.length
						: target.selectionStart === 0
					if (!collapsed || !atEdge) return
				}
				const neighbour = HOURLY_FIELDS[fieldIndex + (forward ? 1 : -1)]
				if (!neighbour) return
				event.preventDefault()
				moveFocus(hourIso, neighbour)
				return
			}
			case "Escape": {
				dropDraft(hourIso)
				setRefused(null)
				if (correction?.hourIso === hourIso) setCorrection(null)
				return
			}
		}
	}

	function saveCorrection() {
		if (!correction || reason.trim() === "") return
		const result = useCaptureStore
			.getState()
			.amendRecord(correction.recordId, correction.input, reason)
		if (result.status !== CommitStatus.COMMITTED) {
			setRefused({
				hourIso: correction.hourIso,
				field: HourlyField.ORIGIN,
				message: result.status === CommitStatus.BLOCKED ? result.issues[0].message : result.message,
			})
			return
		}
		const hourIso = correction.hourIso
		dropDraft(hourIso)
		setCorrection(null)
		setReason("")
		moveFocus(hourIso, HourlyField.ORIGIN)
	}

	function discardCorrection() {
		if (!correction) return
		const hourIso = correction.hourIso
		dropDraft(hourIso)
		setCorrection(null)
		setReason("")
		moveFocus(hourIso, HourlyField.ORIGIN)
	}

	// -----------------------------------------------------------------------
	// Derived view
	// -----------------------------------------------------------------------

	const view = hours.map((hourIso) => {
		const draft = draftOf(hourIso)
		const numbers = {
			originM3: parseHourlyCell(HourlyField.ORIGIN, draft.originM3),
			destinationM3: parseHourlyCell(HourlyField.DESTINATION, draft.destinationM3),
			levelMm: parseHourlyCell(HourlyField.LEVEL, draft.levelMm),
			temperatureF: parseHourlyCell(HourlyField.TEMPERATURE, draft.temperatureF),
			apiGravity: parseHourlyCell(HourlyField.API, draft.apiGravity),
		}
		return { hourIso, draft, numbers, input: inputFromDraft(hourIso, draft) }
	})

	const calculated = calculateHourly(
		view.map((row) => ({
			hourIso: row.hourIso,
			originM3: row.numbers.originM3,
			destinationM3: row.numbers.destinationM3,
			tankId: row.draft.tankId,
			levelMm: row.numbers.levelMm,
		})),
		tanks
	)

	function warningOf(index: number, field: NumericHourlyField): string | null {
		const row = view[index]
		const value = row.numbers[field]
		if (value === null) return null
		const tank = tanks.find((candidate) => candidate.id === row.draft.tankId)
		return hourlyCellWarning(field, value, tank, view[index - 1]?.input ?? undefined)
	}

	const activeIndex = active ? hours.indexOf(active.hourIso) : -1
	const activeWarning =
		active && activeIndex >= 0 && isNumericField(active.field)
			? warningOf(activeIndex, active.field)
			: null

	return (
		<div className="flex flex-col">
			{/* One line of feedback that always takes the same room. */}
			<div
				id="hourly-grid-feedback"
				aria-live="polite"
				className="flex h-14 items-center overflow-hidden border-b px-4 text-[13px] leading-snug"
			>
				{correction ? (
					<div className="flex w-full items-center gap-2">
						<label htmlFor="hourly-correction-reason" className="shrink-0 font-medium">
							Motivo de la corrección de las {formatTime(correction.hourIso)}
						</label>
						<input
							id="hourly-correction-reason"
							ref={reasonRef}
							type="text"
							value={reason}
							maxLength={120}
							onChange={(event) => setReason(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === "Enter") {
									event.preventDefault()
									saveCorrection()
								} else if (event.key === "Escape") {
									event.preventDefault()
									discardCorrection()
								}
							}}
							placeholder="Ej.: error de digitación"
							className="bg-background focus-visible:border-primary focus-visible:ring-primary/30 h-9 min-w-0 flex-1 rounded-md border px-2 text-[14px] focus-visible:ring-2 focus-visible:outline-none"
						/>
						<span className="text-muted-foreground shrink-0 max-md:hidden">
							Enter guarda · Esc descarta
						</span>
					</div>
				) : refused ? (
					<p role="alert" className="text-ops-critical line-clamp-2 flex items-start gap-2">
						<HugeiconsIcon icon={Alert02Icon} size={16} className="mt-0.5 shrink-0" aria-hidden />
						{refused.message}
					</p>
				) : activeWarning && active ? (
					<p className="text-ops-warning line-clamp-2 flex items-start gap-2">
						<HugeiconsIcon icon={Alert02Icon} size={16} className="mt-0.5 shrink-0" aria-hidden />
						<span>
							<span className="font-medium">
								{formatTime(active.hourIso)} · {COLUMN_LABEL[active.field]}:
							</span>{" "}
							{activeWarning} Se puede guardar igual.
						</span>
					</p>
				) : (
					<p className="text-muted-foreground line-clamp-2">{KEYBOARD_HINT}</p>
				)}
			</div>

			<div ref={scrollRef} className="relative max-h-[27rem] overflow-auto">
				<table className="w-full min-w-[60rem] border-separate border-spacing-0 text-[14px]">
					<caption className="sr-only">
						Control horario del día operacional, de 07:00 a 07:00
					</caption>
					<thead>
						<tr className="text-foreground/80 text-[13px]">
							<th
								scope="col"
								className="bg-card sticky top-0 left-0 z-30 border-r border-b px-3 py-2 text-left font-medium"
							>
								Hora
							</th>
							{HOURLY_FIELDS.map((field) => (
								<th
									key={field}
									scope="col"
									className={cn(
										"bg-card sticky top-0 z-20 border-b px-2 py-2 font-medium whitespace-nowrap",
										field === HourlyField.TANK ? "text-left" : "text-right"
									)}
								>
									{field === HourlyField.TEMPERATURE ? "Temp." : COLUMN_LABEL[field]}
									<span className="text-muted-foreground block font-normal">
										{COLUMN_UNIT[field] || "\u00a0"}
									</span>
								</th>
							))}
							{["Dif. hora", "Dif. acumulada", "Vol. estanque"].map((label) => (
								<th
									key={label}
									scope="col"
									className="bg-muted sticky top-0 z-20 border-b px-3 py-2 text-right font-medium whitespace-nowrap"
								>
									{label}
									<span className="text-muted-foreground block font-normal">m³</span>
								</th>
							))}
							<th
								scope="col"
								className="bg-card sticky top-0 z-20 border-b border-l px-3 py-2 text-left font-medium"
							>
								Estado
							</th>
						</tr>
					</thead>
					<tbody>
						{view.map((row, index) => {
							const { hourIso, draft } = row
							const isCurrent = hourIso === currentHour
							const editable = hourIso <= currentHour
							const saved = savedByHour.get(hourIso)
							const dirty = hourIso in drafts
							const calc = calculated.get(hourIso)
							const awaitingReason = correction?.hourIso === hourIso
							const rowTone = isCurrent ? "bg-primary/[0.07]" : "bg-card"

							return (
								<tr
									key={hourIso}
									data-hour={hourIso}
									data-current-hour={isCurrent ? "" : undefined}
									aria-current={isCurrent ? "time" : undefined}
									className={cn(!editable && "text-muted-foreground")}
								>
									<th
										scope="row"
										className={cn(
											"sticky left-0 z-10 border-r border-b px-3 text-left font-mono font-medium tabular-nums",
											isCurrent ? "bg-primary text-primary-foreground" : "bg-card"
										)}
									>
										{formatTime(hourIso)}
									</th>

									{HOURLY_FIELDS.map((field) => {
										const id = hourlyCellId(hourIso, field)
										const label = `${COLUMN_LABEL[field]} de las ${formatTime(hourIso)}`
										if (!editable) {
											return <td key={field} className="h-10 border-b" aria-label={label} />
										}
										if (!isNumericField(field)) {
											return (
												<td key={field} className={cn("border-b p-0.5", rowTone)}>
													<CaptureSelect
														id={id}
														ariaLabel={label}
														value={draft.tankId}
														onValueChange={(next) => updateCell(hourIso, field, next)}
														items={tankItems}
														onOpenChange={(open) => {
															tankListOpenRef.current = open
														}}
														onTriggerFocus={() => setActive({ hourIso, field })}
														onTriggerBlur={(event) => {
															// Focus moves into the open list: the cell is still being edited.
															if (!tankListOpenRef.current) handleBlur(event, hourIso, field)
														}}
														onTriggerKeyDown={(event) => {
															// Enter and the arrows move through the sheet; Space opens the list.
															if (GRID_KEYS.has(event.key)) event.preventBaseUIHandler()
															handleKeyDown(event, hourIso, field)
														}}
														triggerClassName="focus-visible:border-primary focus-visible:ring-primary/30 w-full min-w-36 rounded-md bg-transparent px-1.5 text-[14px] focus-visible:ring-2 data-[size=default]:h-9"
													/>
												</td>
											)
										}
										const warning = warningOf(index, field)
										return (
											<td key={field} className={cn("relative border-b p-0.5", rowTone)}>
												<input
													id={id}
													type="text"
													inputMode="decimal"
													autoComplete="off"
													aria-label={label}
													aria-describedby={warning ? "hourly-grid-feedback" : undefined}
													data-warning={warning ? "" : undefined}
													title={warning ?? undefined}
													value={draft[field]}
													onChange={(event) => updateCell(hourIso, field, event.target.value)}
													onFocus={(event) => {
														setActive({ hourIso, field })
														event.currentTarget.select()
													}}
													onBlur={(event) => handleBlur(event, hourIso, field)}
													onKeyDown={(event) => handleKeyDown(event, hourIso, field)}
													className={cn(
														"focus-visible:ring-primary/30 h-9 w-full min-w-[4.5rem] rounded-md border bg-transparent px-2 text-right font-mono tabular-nums focus-visible:ring-2 focus-visible:outline-none",
														warning
															? "border-ops-warning bg-ops-warning-bg pl-7"
															: "focus-visible:border-primary border-transparent"
													)}
												/>
												{warning && (
													<HugeiconsIcon
														icon={Alert02Icon}
														size={15}
														aria-hidden
														className="text-ops-warning pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
													/>
												)}
											</td>
										)
									})}

									<td className="bg-muted/60 border-b px-3 text-right font-mono tabular-nums">
										{calc?.hourDiffM3 == null ? "" : signed(calc.hourDiffM3)}
									</td>
									<td className="bg-muted/60 border-b px-3 text-right font-mono tabular-nums">
										{calc?.accumulatedDiffM3 == null ? "" : signed(calc.accumulatedDiffM3)}
									</td>
									<td className="bg-muted/60 border-b px-3 text-right font-mono tabular-nums">
										{calc?.tankVolumeM3 == null ? "" : whole(calc.tankVolumeM3)}
									</td>

									<td
										className={cn("border-b border-l px-3 text-[13px] whitespace-nowrap", rowTone)}
									>
										{awaitingReason ? (
											<span className="text-ops-warning font-medium">Falta el motivo</span>
										) : dirty ? (
											<span className="text-foreground/80">Sin guardar</span>
										) : saved ? (
											<span
												className="text-ops-ok inline-flex items-center gap-1.5"
												title={
													saved.captureMeta.reason
														? `Motivo de la corrección: ${saved.captureMeta.reason}`
														: undefined
												}
											>
												<HugeiconsIcon icon={CheckmarkCircle02Icon} size={15} aria-hidden />
												{saved.captureMeta.supersedesId ? "Corregido" : "Guardado"}{" "}
												<span className="font-mono tabular-nums">
													{formatTime(saved.captureMeta.enteredAt)}
												</span>
											</span>
										) : isCurrent ? (
											<span className="font-medium">Pendiente</span>
										) : editable ? (
											<span className="text-ops-warning inline-flex items-center gap-1.5 font-medium">
												<HugeiconsIcon icon={Alert02Icon} size={15} aria-hidden />
												Atrasado
											</span>
										) : null}
									</td>
								</tr>
							)
						})}
					</tbody>
				</table>
			</div>
		</div>
	)
}
