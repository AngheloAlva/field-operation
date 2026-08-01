import { describe, expect, it } from "vitest"

import {
	addFormItem,
	itemsOfForm,
	moveFormItem,
	removeFormItem,
	updateFormItem,
} from "@/lib/domain/forms"
import type { FormItem } from "@/lib/domain/types"

const item = (id: string, formId: string, order: number, extra: Partial<FormItem> = {}): FormItem => ({
	id,
	formId,
	order,
	label: `Item ${order}`,
	type: "BOOLEAN",
	required: true,
	options: [],
	criticality: "NORMAL",
	...extra,
})

/** Two forms interleaved in one flat array, like the store holds them. */
const ITEMS: FormItem[] = [
	item("a-1", "form-a", 1),
	item("b-1", "form-b", 1),
	item("a-2", "form-a", 2, { type: "SELECT", options: ["X", "Y"] }),
	item("b-2", "form-b", 2),
	item("a-3", "form-a", 3),
]

describe("itemsOfForm", () => {
	it("returns only the form's items, sorted by order", () => {
		expect(itemsOfForm(ITEMS, "form-a").map((i) => i.id)).toEqual(["a-1", "a-2", "a-3"])
		expect(itemsOfForm(ITEMS, "form-b").map((i) => i.id)).toEqual(["b-1", "b-2"])
	})
})

describe("moveFormItem", () => {
	it("moves an item up by swapping orders with its previous sibling", () => {
		const next = moveFormItem(ITEMS, "a-2", "up")
		expect(itemsOfForm(next, "form-a").map((i) => i.id)).toEqual(["a-2", "a-1", "a-3"])
		expect(itemsOfForm(next, "form-a").map((i) => i.order)).toEqual([1, 2, 3])
	})

	it("moves an item down by swapping orders with its next sibling", () => {
		const next = moveFormItem(ITEMS, "a-2", "down")
		expect(itemsOfForm(next, "form-a").map((i) => i.id)).toEqual(["a-1", "a-3", "a-2"])
	})

	it("does not touch other forms' items", () => {
		const next = moveFormItem(ITEMS, "a-2", "up")
		expect(itemsOfForm(next, "form-b")).toEqual(itemsOfForm(ITEMS, "form-b"))
	})

	it("is a no-op at the boundaries and for unknown ids", () => {
		expect(moveFormItem(ITEMS, "a-1", "up")).toBe(ITEMS)
		expect(moveFormItem(ITEMS, "a-3", "down")).toBe(ITEMS)
		expect(moveFormItem(ITEMS, "missing", "up")).toBe(ITEMS)
	})
})

describe("addFormItem", () => {
	it("appends a BOOLEAN item at the end of the form with default values", () => {
		const next = addFormItem(ITEMS, "form-a")
		const added = itemsOfForm(next, "form-a").at(-1)!
		expect(added.formId).toBe("form-a")
		expect(added.order).toBe(4)
		expect(added.type).toBe("BOOLEAN")
		expect(added.required).toBe(true)
		expect(added.criticality).toBe("NORMAL")
		expect(added.options).toEqual([])
	})

	it("generates unique ids across repeated additions", () => {
		const once = addFormItem(ITEMS, "form-a")
		const twice = addFormItem(once, "form-b")
		const ids = twice.map((i) => i.id)
		expect(new Set(ids).size).toBe(ids.length)
	})

	it("starts at order 1 on an empty form", () => {
		const next = addFormItem([], "form-x")
		expect(next).toHaveLength(1)
		expect(next[0].order).toBe(1)
	})
})

describe("removeFormItem", () => {
	it("removes the item and renumbers the remaining siblings 1..n", () => {
		const next = removeFormItem(ITEMS, "a-2")
		expect(itemsOfForm(next, "form-a").map((i) => i.id)).toEqual(["a-1", "a-3"])
		expect(itemsOfForm(next, "form-a").map((i) => i.order)).toEqual([1, 2])
	})

	it("leaves other forms untouched and ignores unknown ids", () => {
		expect(itemsOfForm(removeFormItem(ITEMS, "a-2"), "form-b")).toEqual(
			itemsOfForm(ITEMS, "form-b")
		)
		expect(removeFormItem(ITEMS, "missing")).toBe(ITEMS)
	})
})

describe("updateFormItem", () => {
	it("applies a shallow patch to the item", () => {
		const next = updateFormItem(ITEMS, "a-1", { label: "Editado", required: false })
		const updated = next.find((i) => i.id === "a-1")!
		expect(updated.label).toBe("Editado")
		expect(updated.required).toBe(false)
	})

	it("clears options when the type stops being SELECT", () => {
		const next = updateFormItem(ITEMS, "a-2", { type: "TEXT" })
		expect(next.find((i) => i.id === "a-2")!.options).toEqual([])
	})

	it("seeds two placeholder options when switching to SELECT without options", () => {
		const next = updateFormItem(ITEMS, "a-1", { type: "SELECT" })
		expect(next.find((i) => i.id === "a-1")!.options).toHaveLength(2)
	})

	it("keeps existing options when the item stays SELECT", () => {
		const next = updateFormItem(ITEMS, "a-2", { label: "Otra" })
		expect(next.find((i) => i.id === "a-2")!.options).toEqual(["X", "Y"])
	})
})
