"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import { Camera01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import type { FormItem } from "@/lib/domain/types"
import { photoPlaceholder } from "@/lib/seed/photos"
import { SIM_FORM_ITEMS, SIM_FORM_NAME, useSimulationStore } from "@/lib/store/simulation"

function OptionPills({
	item,
	value,
	options,
	danger,
	onSelect,
}: {
	item: FormItem
	value: string
	options: Array<{ value: string; label: string }>
	/** Value that should render highlighted as a problem (critical failure). */
	danger?: string
	onSelect: (value: string) => void
}) {
	return (
		<div className="flex flex-wrap gap-1.5" role="group" aria-label={item.label}>
			{options.map((option) => {
				const selected = value === option.value
				const isDanger = danger !== undefined && option.value === danger
				return (
					<button
						key={option.value}
						type="button"
						aria-pressed={selected}
						onClick={() => onSelect(option.value)}
						className={cn(
							"rounded-full border px-3 py-1 text-xs font-medium transition-colors",
							selected && isDanger
								? "border-red-600 bg-red-600/10 text-red-700 dark:text-red-400"
								: selected
									? "border-primary bg-primary text-primary-foreground"
									: "text-muted-foreground hover:border-foreground/40"
						)}
					>
						{option.label}
					</button>
				)
			})}
		</div>
	)
}

/**
 * The seeded checklist rendered as the mobile form: yes/no, choice, number,
 * text, and a simulated photo capture. Submitting records the check-in; a
 * failed critical item routes to the finding screen.
 */
export function ChecklistForm() {
	const answers = useSimulationStore((s) => s.answers)
	const photoTaken = useSimulationStore((s) => s.photoTaken)
	const draft = useSimulationStore((s) => s.draft)
	const setAnswer = useSimulationStore((s) => s.setAnswer)
	const capturePhoto = useSimulationStore((s) => s.capturePhoto)
	const submitChecklist = useSimulationStore((s) => s.submitChecklist)

	const criticalFailed = SIM_FORM_ITEMS.some(
		(item) => item.criticality === "CRITICAL" && answers[item.id] === "true"
	)
	const canSubmit = SIM_FORM_ITEMS.every((item) => {
		if (!item.required) return true
		if (item.type === "PHOTO") return photoTaken
		return (answers[item.id] ?? "") !== ""
	})

	return (
		<section aria-label={SIM_FORM_NAME} className="flex flex-col gap-4 px-4 pb-4">
			<h3 className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
				{SIM_FORM_NAME}
			</h3>

			{SIM_FORM_ITEMS.map((item) => (
				<div key={item.id} className="flex flex-col gap-1.5">
					<p className="text-xs font-medium">
						{item.label}
						{!item.required && <span className="text-muted-foreground"> (opcional)</span>}
					</p>

					{item.type === "BOOLEAN" && (
						<>
							<OptionPills
								item={item}
								value={answers[item.id] ?? ""}
								options={
									item.criticality === "CRITICAL"
										? [
												{ value: "false", label: "No" },
												{ value: "true", label: "Sí" },
											]
										: [
												{ value: "true", label: "Sí" },
												{ value: "false", label: "No" },
											]
								}
								danger={item.criticality === "CRITICAL" ? "true" : undefined}
								onSelect={(value) => setAnswer(item.id, value)}
							/>
							{item.criticality === "CRITICAL" && answers[item.id] === "true" && (
								<p className="text-xs text-red-700 dark:text-red-400">
									Ítem crítico con falla: al guardar se levantará un hallazgo.
								</p>
							)}
						</>
					)}

					{item.type === "SELECT" && (
						<OptionPills
							item={item}
							value={answers[item.id] ?? ""}
							options={item.options.map((option) => ({ value: option, label: option }))}
							onSelect={(value) => setAnswer(item.id, value)}
						/>
					)}

					{item.type === "NUMBER" && (
						<Input
							type="number"
							inputMode="numeric"
							value={answers[item.id] ?? ""}
							onChange={(e) => setAnswer(item.id, e.target.value)}
							className="h-8 text-xs"
						/>
					)}

					{item.type === "TEXT" && (
						<Textarea
							rows={2}
							placeholder="Escriba una observación…"
							value={answers[item.id] ?? ""}
							onChange={(e) => setAnswer(item.id, e.target.value)}
							className="text-xs"
						/>
					)}

					{item.type === "PHOTO" &&
						(photoTaken && draft ? (
							// eslint-disable-next-line @next/next/no-img-element
							<img
								src={photoPlaceholder(draft.photoHash)}
								alt={`Fotografía capturada · ${item.label}`}
								className="h-24 w-auto self-start rounded-lg border"
							/>
						) : (
							<button
								type="button"
								onClick={capturePhoto}
								className="text-muted-foreground hover:border-foreground/40 hover:text-foreground flex h-24 w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-xs transition-colors"
							>
								<HugeiconsIcon icon={Camera01Icon} className="size-5" strokeWidth={1.8} />
								Capturar fotografía
							</button>
						))}
				</div>
			))}

			<Button
				onClick={submitChecklist}
				disabled={!canSubmit}
				variant={criticalFailed ? "destructive" : "default"}
				className="mt-1 w-full"
			>
				{criticalFailed ? "Guardar y levantar hallazgo" : "Guardar registro"}
			</Button>
		</section>
	)
}
