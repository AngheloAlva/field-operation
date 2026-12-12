"use client"

/**
 * ShiftRosterBar — declare the shift crew (MV-10, PLAN_MEJORAS_VENTA §6.3).
 *
 * Every record of the shift is attributed to this crew: no record carries an
 * individual author, so the roster is declared once and can be changed later.
 * When no roster is declared it shows the declaration form (workstation +
 * operators on duty, all pre-checked as the sensible default); once declared
 * it shows the current crew with the option to re-declare.
 */

import { useId, useState } from "react"
import { useOpsStore } from "@/ops/store/worldStore"
import { useCaptureStore } from "@/ops/store/captureStore"
import { cn } from "@/ops/lib/cn"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { TurnoDialog } from "@/ops/components/turno/TurnoDialog"
import { CaptureSelect } from "./CaptureSelect"
import {
	FIELD_LABEL_CLASS,
	GHOST_BUTTON_CLASS,
	PRIMARY_BUTTON_CLASS,
	formatDateTime,
	workstationLabel,
} from "./formKit"

export interface ShiftRosterBarProps {
	/**
	 * Show the declaration form even when a roster exists: the one on record
	 * belongs to a shift that is over, so the new shift has to declare its own.
	 */
	forceDeclare?: boolean
}

export function ShiftRosterBar({ forceDeclare = false }: ShiftRosterBarProps = {}) {
	const world = useOpsStore((s) => s.world)
	const activeRoster = useCaptureStore((s) => s.activeRoster)
	const declareRoster = useCaptureStore((s) => s.declareRoster)

	const [editing, setEditing] = useState(false)
	// null → default: every seed operator on duty (the crew IS ~5 people).
	const [selectedIds, setSelectedIds] = useState<string[] | null>(null)
	const [workstationId, setWorkstationId] = useState<string>("")
	const [error, setError] = useState<string | null>(null)

	const workstationFieldId = useId()

	if (!world) {
		return (
			<p className="text-muted-foreground text-[13px]">
				Los datos del oleoducto aún no están disponibles.
			</p>
		)
	}

	const effectiveWorkstationId = workstationId || (world.workstations[0]?.id ?? "")
	const effectiveSelection = selectedIds ?? world.operators.map((o) => o.id)

	function toggleOperator(id: string) {
		setSelectedIds((current) => {
			const base = current ?? world!.operators.map((o) => o.id)
			return base.includes(id) ? base.filter((x) => x !== id) : [...base, id]
		})
	}

	function handleDeclare(e: React.FormEvent) {
		e.preventDefault()
		const result = declareRoster({
			workstationId: effectiveWorkstationId,
			operatorIds: effectiveSelection,
		})
		if (!result.ok) {
			setError(result.message)
			return
		}
		setError(null)
		setEditing(false)
	}

	// ------------------------------------------------------------------
	// Declaration form — on its own when the shift opens, in a dialog to change the crew
	// ------------------------------------------------------------------
	const form = (
		<form onSubmit={handleDeclare} className="flex flex-col gap-3" noValidate>
			<div className="flex flex-col gap-1">
				<label htmlFor={workstationFieldId} className={FIELD_LABEL_CLASS}>
					Estación de trabajo
				</label>
				<CaptureSelect
					id={workstationFieldId}
					value={effectiveWorkstationId}
					onValueChange={setWorkstationId}
					items={world.workstations.map((w) => ({ value: w.id, label: w.label }))}
				/>
			</div>

			<fieldset className="flex flex-col gap-1">
				<legend className={FIELD_LABEL_CLASS}>Operadores en turno</legend>
				<ul className="mt-1 flex flex-col gap-1">
					{world.operators.map((op) => {
						const checked = effectiveSelection.includes(op.id)
						return (
							<li key={op.id}>
								<label
									className={cn(
										"flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-[14px] transition-colors",
										checked
											? "border-primary/40 bg-primary/5 text-foreground"
											: "border-border text-muted-foreground hover:text-foreground"
									)}
								>
									<input
										type="checkbox"
										checked={checked}
										onChange={() => toggleOperator(op.id)}
										className="accent-primary h-4 w-4"
									/>
									<span className="text-muted-foreground font-mono text-[13px]">{op.initials}</span>
									{op.name}
								</label>
							</li>
						)
					})}
				</ul>
			</fieldset>

			{error && (
				<p role="alert" className="text-ops-critical text-[13px] leading-snug">
					{error}
				</p>
			)}

			<div className="flex justify-end gap-2">
				{editing && (
					<button
						type="button"
						onClick={() => {
							setEditing(false)
							setError(null)
						}}
						className={GHOST_BUTTON_CLASS}
					>
						Cancelar
					</button>
				)}
				<button type="submit" className={cn(PRIMARY_BUTTON_CLASS, editing && "w-auto")}>
					Declarar turno
				</button>
			</div>
		</form>
	)

	// ------------------------------------------------------------------
	// Declared view — the current crew
	// ------------------------------------------------------------------
	if (activeRoster && !forceDeclare) {
		return (
			<section aria-label="Dotación del turno" className="min-w-0">
				<InstrumentBezel
					label="Dotación del turno"
					sublabel={`${activeRoster.operatorIds.length} en turno`}
					actions={
						<button
							type="button"
							onClick={() => setEditing(true)}
							className="bg-primary/12 text-primary hover:bg-primary/20 focus-visible:ring-primary/40 inline-flex min-h-9 items-center rounded-lg px-3 text-[14px] font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:outline-none"
						>
							Cambiar dotación
						</button>
					}
					className="h-full"
				>
					<p className="text-muted-foreground px-4 pt-3 text-[13px]">
						{workstationLabel(world, activeRoster.workstationId)} · desde{" "}
						{formatDateTime(activeRoster.startedAt)}
					</p>
					<ul className="flex flex-wrap gap-2 p-4 pt-2.5">
						{activeRoster.operatorIds.map((id) => {
							const op = world.operators.find((o) => o.id === id)
							return (
								<li
									key={id}
									className="bg-muted/60 flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-[14px]"
								>
									<span
										className="bg-primary/15 text-primary inline-flex size-7 items-center justify-center rounded-full font-mono text-[13px] font-medium"
										aria-hidden="true"
									>
										{op?.initials ?? "?"}
									</span>
									{op?.name ?? id}
								</li>
							)
						})}
					</ul>
				</InstrumentBezel>

				<TurnoDialog
					open={editing}
					onClose={() => {
						setEditing(false)
						setError(null)
					}}
					title="Cambiar dotación"
					description="Los registros ya guardados conservan la dotación con la que se hicieron."
				>
					{form}
				</TurnoDialog>
			</section>
		)
	}

	// ------------------------------------------------------------------
	// Opening the shift: the declaration is the only thing on the page
	// ------------------------------------------------------------------
	return (
		<section aria-label="Declarar dotación del turno">
			<InstrumentBezel label="Declarar dotación del turno">
				<div className="flex flex-col gap-3 p-4">
					<p className="text-muted-foreground text-[13px] leading-snug">
						Se declara una vez al abrir el turno. Los registros quedan asociados al turno y a esta
						dotación.
					</p>
					{form}
				</div>
			</InstrumentBezel>
		</section>
	)
}
