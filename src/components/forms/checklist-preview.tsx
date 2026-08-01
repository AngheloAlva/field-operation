"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import { Camera01Icon } from "@hugeicons/core-free-icons"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import type { FormItem } from "@/lib/domain/types"

function PreviewPills({
	label,
	value,
	options,
	danger,
	onSelect,
}: {
	label: string
	value: string
	options: Array<{ value: string; label: string }>
	/** Value rendered as a problem (critical failure). */
	danger?: string
	onSelect: (value: string) => void
}) {
	return (
		<div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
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
 * Interactive phone-style rendering of a checklist under edition (§6.5).
 * Mirrors the field flow (terrain/checklist-form.tsx) but holds its answers
 * locally: the preview never writes check-ins or findings anywhere.
 */
export function ChecklistPreview({ formName, items }: { formName: string; items: FormItem[] }) {
	const [answers, setAnswers] = useState<Record<string, string>>({})
	const [photos, setPhotos] = useState<Record<string, boolean>>({})

	const setAnswer = (itemId: string, value: string) =>
		setAnswers((prev) => ({ ...prev, [itemId]: value }))

	const criticalFailed = items.some(
		(item) => item.criticality === "CRITICAL" && answers[item.id] === "true"
	)
	const canSubmit = items.every((item) => {
		if (!item.required) return true
		if (item.type === "PHOTO") return photos[item.id] === true
		return (answers[item.id] ?? "") !== ""
	})

	return (
		<section aria-label={`Vista previa · ${formName}`} className="flex flex-col gap-4 px-4 py-4">
			<h3 className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
				{formName}
			</h3>

			{items.length === 0 && (
				<p className="text-muted-foreground text-xs">
					El formulario no tiene ítems. Agregue uno desde el editor.
				</p>
			)}

			{items.map((item) => (
				<div key={item.id} className="flex flex-col gap-1.5">
					<p className="text-xs font-medium">
						{item.label || "(sin etiqueta)"}
						{!item.required && <span className="text-muted-foreground"> (opcional)</span>}
					</p>

					{item.type === "BOOLEAN" && (
						<>
							<PreviewPills
								label={item.label}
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
						<PreviewPills
							label={item.label}
							value={answers[item.id] ?? ""}
							options={item.options
								.filter((option) => option.trim() !== "")
								.map((option) => ({ value: option, label: option }))}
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

					{item.type === "PHOTO" && (
						<button
							type="button"
							onClick={() => setPhotos((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
							className={cn(
								"flex h-24 w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-xs transition-colors",
								photos[item.id]
									? "border-emerald-600/50 bg-emerald-600/5 text-emerald-700 dark:text-emerald-400"
									: "text-muted-foreground hover:border-foreground/40 hover:text-foreground"
							)}
						>
							<HugeiconsIcon icon={Camera01Icon} className="size-5" strokeWidth={1.8} />
							{photos[item.id] ? "Fotografía capturada (simulada)" : "Capturar fotografía"}
						</button>
					)}
				</div>
			))}

			{items.length > 0 && (
				<Button
					disabled={!canSubmit}
					variant={criticalFailed ? "destructive" : "default"}
					className="mt-1 w-full"
				>
					{criticalFailed ? "Guardar y levantar hallazgo" : "Guardar registro"}
				</Button>
			)}
		</section>
	)
}
