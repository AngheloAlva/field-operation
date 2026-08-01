/**
 * Pure editing operations for the checklist builder (§6.5).
 *
 * Every function takes the flat `formItems` array the store holds (items of
 * every form interleaved) and returns a new array touching only the target
 * form's items. `order` is always kept dense (1..n) per form. No-ops return
 * the input array unchanged so store subscribers skip re-rendering.
 */
import type { FormItem } from "@/lib/domain/types"

/** Items of one form, sorted by order. */
export function itemsOfForm(items: FormItem[], formId: string): FormItem[] {
	return items.filter((i) => i.formId === formId).sort((a, b) => a.order - b.order)
}

/** Renumbers a form's items 1..n by current order, leaving other forms alone. */
function renumber(items: FormItem[], formId: string): FormItem[] {
	const newOrder = new Map(itemsOfForm(items, formId).map((item, index) => [item.id, index + 1]))
	return items.map((item) => {
		const order = newOrder.get(item.id)
		return order === undefined || order === item.order ? item : { ...item, order }
	})
}

/** Swaps the item's order with its previous/next sibling in the same form. */
export function moveFormItem(
	items: FormItem[],
	itemId: string,
	direction: "up" | "down"
): FormItem[] {
	const item = items.find((i) => i.id === itemId)
	if (!item) return items
	const siblings = itemsOfForm(items, item.formId)
	const index = siblings.findIndex((i) => i.id === itemId)
	const neighbor = siblings[direction === "up" ? index - 1 : index + 1]
	if (!neighbor) return items
	return items.map((i) => {
		if (i.id === item.id) return { ...i, order: neighbor.order }
		if (i.id === neighbor.id) return { ...i, order: item.order }
		return i
	})
}

/** Unique id for a builder-created item: fi-new-<n> over the whole dataset. */
function nextItemId(items: FormItem[]): string {
	let max = 0
	for (const item of items) {
		const match = /^fi-new-(\d+)$/.exec(item.id)
		if (match) max = Math.max(max, Number(match[1]))
	}
	return `fi-new-${max + 1}`
}

/** Appends a default BOOLEAN item at the end of the form. */
export function addFormItem(items: FormItem[], formId: string): FormItem[] {
	const siblings = itemsOfForm(items, formId)
	const added: FormItem = {
		id: nextItemId(items),
		formId,
		order: (siblings.at(-1)?.order ?? 0) + 1,
		label: "Nuevo ítem",
		type: "BOOLEAN",
		required: true,
		options: [],
		criticality: "NORMAL",
	}
	return [...items, added]
}

/** Removes the item and renumbers the remaining siblings 1..n. */
export function removeFormItem(items: FormItem[], itemId: string): FormItem[] {
	const item = items.find((i) => i.id === itemId)
	if (!item) return items
	return renumber(
		items.filter((i) => i.id !== itemId),
		item.formId
	)
}

const DEFAULT_SELECT_OPTIONS = ["Opción 1", "Opción 2"]

/**
 * Applies a shallow patch. Options follow the type: leaving SELECT clears
 * them, and entering SELECT without options seeds two placeholders so the
 * preview never renders an empty choice.
 */
export function updateFormItem(
	items: FormItem[],
	itemId: string,
	patch: Partial<Omit<FormItem, "id" | "formId">>
): FormItem[] {
	return items.map((item) => {
		if (item.id !== itemId) return item
		const updated = { ...item, ...patch }
		if (updated.type !== "SELECT") {
			updated.options = []
		} else if (updated.options.length === 0) {
			updated.options = [...DEFAULT_SELECT_OPTIONS]
		}
		return updated
	})
}
