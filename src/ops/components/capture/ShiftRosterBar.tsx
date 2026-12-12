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
import { CaptureSelect } from "./CaptureSelect"
import {
	FIELD_LABEL_CLASS,
	GHOST_BUTTON_CLASS,
	MONO_STYLE,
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
			<p className="text-muted-foreground text-[13px]" style={MONO_STYLE}>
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
	// Declared view — the current crew
	// ------------------------------------------------------------------
	if (activeRoster && !editing && !forceDeclare) {
		return (
			<section
				aria-label="Dotación del turno"
				className="bg-card flex flex-col gap-2 rounded-lg border p-3"
			>
				<header className="flex items-center justify-between gap-2">
					<h3 className={FIELD_LABEL_CLASS} style={MONO_STYLE}>
						Dotación del turno
					</h3>
					<span className="text-muted-foreground text-[12px]" style={MONO_STYLE}>
						{workstationLabel(world, activeRoster.workstationId)} · desde{" "}
						{formatDateTime(activeRoster.startedAt)}
					</span>
				</header>

				<ul className="flex flex-wrap gap-1.5">
					{activeRoster.operatorIds.map((id) => {
						const op = world.operators.find((o) => o.id === id)
						return (
							<li
								key={id}
								className="bg-muted/40 text-foreground/75 flex items-center gap-1.5 rounded-md border px-2 py-1 text-[13px]"
							>
								<span
									className="bg-primary/10 text-primary inline-flex h-5 w-5 items-center justify-center text-[11px] font-medium"
									aria-hidden="true"
									style={MONO_STYLE}
								>
									{op?.initials ?? "?"}
								</span>
								{op?.name ?? id}
							</li>
						)
					})}
				</ul>

				<div>
					<button
						type="button"
						onClick={() => setEditing(true)}
						className={GHOST_BUTTON_CLASS}
						style={MONO_STYLE}
					>
						Cambiar dotación
					</button>
				</div>
			</section>
		)
	}

	// ------------------------------------------------------------------
	// Declaration form
	// ------------------------------------------------------------------
	return (
		<section
			aria-label="Declarar dotación del turno"
			className="bg-card flex flex-col gap-3 rounded-lg border p-3"
		>
			<header>
				<h3 className={FIELD_LABEL_CLASS} style={MONO_STYLE}>
					Declarar dotación del turno
				</h3>
				<p className="text-muted-foreground mt-1 text-[13px] leading-snug">
					Se declara una vez al abrir el turno. Los registros quedan asociados al turno y a esta
					dotación.
				</p>
			</header>

			<form onSubmit={handleDeclare} className="flex flex-col gap-3" noValidate>
				<div className="flex flex-col gap-1">
					<label htmlFor={workstationFieldId} className={FIELD_LABEL_CLASS} style={MONO_STYLE}>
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
					<legend className={FIELD_LABEL_CLASS} style={MONO_STYLE}>
						Operadores en turno
					</legend>
					<ul className="mt-1 flex flex-col gap-1">
						{world.operators.map((op) => {
							const checked = effectiveSelection.includes(op.id)
							return (
								<li key={op.id}>
									<label
										className={cn(
											"flex cursor-pointer items-center gap-2.5 border px-3 py-2 text-[14px] transition-colors",
											checked
												? "border-foreground/25 bg-muted/40 text-foreground"
												: "border-border bg-card text-muted-foreground hover:text-foreground/75"
										)}
									>
										<input
											type="checkbox"
											checked={checked}
											onChange={() => toggleOperator(op.id)}
											className="accent-primary h-4 w-4"
										/>
										<span style={MONO_STYLE} className="text-muted-foreground text-[12px]">
											{op.initials}
										</span>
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

				<div className="flex gap-2">
					{activeRoster && !forceDeclare && (
						<button
							type="button"
							onClick={() => {
								setEditing(false)
								setError(null)
							}}
							className={GHOST_BUTTON_CLASS}
							style={MONO_STYLE}
						>
							Cancelar
						</button>
					)}
					<button type="submit" className={PRIMARY_BUTTON_CLASS} style={MONO_STYLE}>
						Declarar turno
					</button>
				</div>
			</form>
		</section>
	)
}
