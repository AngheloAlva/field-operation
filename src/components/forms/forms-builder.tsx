"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import {
	ArrowDown01Icon,
	ArrowUp01Icon,
	Delete02Icon,
	PlusSignIcon,
} from "@hugeicons/core-free-icons"
import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { ChecklistPreview } from "@/components/forms/checklist-preview"
import { PhoneFrame } from "@/components/terrain/phone-frame"
import { cn } from "@/lib/utils"
import { itemsOfForm } from "@/lib/domain/forms"
import type { FormItem, FormItemType } from "@/lib/domain/types"
import { FORM_ITEM_TYPE_LABEL } from "@/lib/labels"
import { useAppStore } from "@/lib/store"
import { selectFormUsage } from "@/lib/store/selectors"

const ITEM_TYPES = Object.keys(FORM_ITEM_TYPE_LABEL) as FormItemType[]

function ItemEditor({ item, first, last }: { item: FormItem; first: boolean; last: boolean }) {
	const updateFormItem = useAppStore((s) => s.updateFormItem)
	const removeFormItem = useAppStore((s) => s.removeFormItem)
	const moveFormItem = useAppStore((s) => s.moveFormItem)

	return (
		<div className="flex flex-col gap-2 px-4 py-3">
			<div className="flex items-center gap-2">
				<span className="text-muted-foreground w-5 shrink-0 text-right text-xs tabular-nums">
					{item.order}
				</span>
				<Input
					aria-label={`Etiqueta del ítem ${item.order}`}
					value={item.label}
					onChange={(e) => updateFormItem(item.id, { label: e.target.value })}
					className="h-8 flex-1 text-sm"
				/>
				<NativeSelect
					size="sm"
					aria-label={`Tipo del ítem ${item.order}`}
					value={item.type}
					onChange={(e) => updateFormItem(item.id, { type: e.target.value as FormItemType })}
				>
					{ITEM_TYPES.map((type) => (
						<NativeSelectOption key={type} value={type}>
							{FORM_ITEM_TYPE_LABEL[type]}
						</NativeSelectOption>
					))}
				</NativeSelect>
			</div>
			<div className="flex flex-wrap items-center gap-x-4 gap-y-2 pl-7">
				<label className="flex items-center gap-1.5 text-xs">
					<Switch
						size="sm"
						checked={item.required}
						onCheckedChange={(checked) => updateFormItem(item.id, { required: checked })}
					/>
					Obligatorio
				</label>
				<label className="flex items-center gap-1.5 text-xs">
					<Switch
						size="sm"
						checked={item.criticality === "CRITICAL"}
						onCheckedChange={(checked) =>
							updateFormItem(item.id, { criticality: checked ? "CRITICAL" : "NORMAL" })
						}
					/>
					<span
						className={cn(
							item.criticality === "CRITICAL" && "font-medium text-red-700 dark:text-red-400"
						)}
					>
						Crítico
					</span>
				</label>
				<div className="ml-auto flex items-center gap-1">
					<Button
						variant="outline"
						size="icon-xs"
						aria-label={`Subir ítem ${item.order}`}
						disabled={first}
						onClick={() => moveFormItem(item.id, "up")}
					>
						<HugeiconsIcon icon={ArrowUp01Icon} strokeWidth={2} />
					</Button>
					<Button
						variant="outline"
						size="icon-xs"
						aria-label={`Bajar ítem ${item.order}`}
						disabled={last}
						onClick={() => moveFormItem(item.id, "down")}
					>
						<HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} />
					</Button>
					<Button
						variant="ghost"
						size="icon-xs"
						aria-label={`Eliminar ítem ${item.order}`}
						className="text-muted-foreground hover:text-destructive"
						onClick={() => removeFormItem(item.id)}
					>
						<HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />
					</Button>
				</div>
			</div>
			{item.type === "SELECT" && (
				<div className="pl-7">
					<Input
						aria-label={`Opciones del ítem ${item.order}, separadas por coma`}
						key={`${item.id}-options`}
						defaultValue={item.options.join(", ")}
						placeholder="Opciones separadas por coma"
						onChange={(e) =>
							updateFormItem(item.id, {
								options: e.target.value
									.split(",")
									.map((option) => option.trim())
									.filter((option) => option !== ""),
							})
						}
						className="h-8 text-xs"
					/>
				</div>
			)}
		</div>
	)
}

/**
 * Checklist builder (§6.5): pick one of the seeded forms, edit its items
 * (label, type, requirement, criticality, order) and watch the phone-style
 * preview render exactly what the field agent would see. Edits live in the
 * in-memory store; the first edit of a form bumps its version.
 */
export function FormsBuilder() {
	const forms = useAppStore((s) => s.forms)
	const formItems = useAppStore((s) => s.formItems)
	const editedFormIds = useAppStore((s) => s.editedFormIds)
	const addFormItem = useAppStore((s) => s.addFormItem)
	const usage = useAppStore(selectFormUsage)

	const [selectedFormId, setSelectedFormId] = useState(forms[0]?.id ?? "")
	const selectedForm = forms.find((f) => f.id === selectedFormId) ?? null
	const items = selectedForm ? itemsOfForm(formItems, selectedForm.id) : []

	return (
		<div className="gap-y-page grid items-start gap-x-4 xl:grid-cols-[minmax(0,1fr)_auto]">
			<div className="gap-page flex min-w-0 flex-col">
				<div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
					{forms.map((form) => {
						const formUsage = usage.get(form.id)
						const selected = form.id === selectedFormId
						return (
							<button
								key={form.id}
								type="button"
								onClick={() => setSelectedFormId(form.id)}
								aria-pressed={selected}
								className={cn(
									"bg-card flex flex-col gap-1 rounded-xl border p-4 text-left transition-colors",
									selected ? "border-primary ring-primary/30 ring-2" : "hover:border-foreground/30"
								)}
							>
								<span className="flex items-center gap-2 text-sm font-medium">
									{form.name}
									<Badge variant="secondary">v{form.version}</Badge>
									{editedFormIds.includes(form.id) && (
										<Badge variant="outline" className="text-amber-700 dark:text-amber-400">
											Editado
										</Badge>
									)}
								</span>
								<span className="text-muted-foreground text-xs">
									{formUsage?.itemCount ?? 0} ítems ·{" "}
									{formUsage && formUsage.stopCount > 0
										? `${formUsage.stopCount} paradas`
										: "sin paradas asignadas"}
								</span>
								<span className="text-muted-foreground truncate text-xs">
									{formUsage && formUsage.routeNames.length > 0
										? formUsage.routeNames.join(" · ")
										: "Sin rutas asignadas"}
								</span>
							</button>
						)
					})}
				</div>

				{selectedForm && (
					<Card className="gap-0 py-0">
						<CardHeader className="flex-row items-center justify-between border-b py-4 [.border-b]:pb-4">
							<div>
								<CardTitle className="text-sm">
									Ítems de «{selectedForm.name}» · versión {selectedForm.version}
								</CardTitle>
								<p className="text-muted-foreground mt-1 text-xs">
									Los ítems críticos exigen levantar un hallazgo cuando fallan. La primera edición
									crea una nueva versión del formulario.
								</p>
							</div>
							<Button size="sm" variant="outline" onClick={() => addFormItem(selectedForm.id)}>
								<HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} data-icon="inline-start" />
								Agregar ítem
							</Button>
						</CardHeader>
						<CardContent className="divide-y p-0">
							{items.map((item, index) => (
								<ItemEditor
									key={item.id}
									item={item}
									first={index === 0}
									last={index === items.length - 1}
								/>
							))}
							{items.length === 0 && (
								<p className="text-muted-foreground px-4 py-8 text-center text-sm">
									El formulario no tiene ítems.
								</p>
							)}
						</CardContent>
					</Card>
				)}
			</div>

			<div className="mx-auto hidden lg:block">
				<p className="text-muted-foreground mb-2 text-center text-[13px] font-medium tracking-wide uppercase">
					Vista previa en terreno
				</p>
				<PhoneFrame time="09:41" online>
					{/* Keyed per form so preview answers reset when switching forms. */}
					<ChecklistPreview
						key={selectedFormId}
						formName={selectedForm?.name ?? "Checklist"}
						items={items}
					/>
				</PhoneFrame>
			</div>
		</div>
	)
}
