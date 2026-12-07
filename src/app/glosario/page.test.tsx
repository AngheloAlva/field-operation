// @vitest-environment jsdom
/**
 * /glosario: every term grouped by category, accent-insensitive search over
 * label and definitions, and an empty state.
 */

import { describe, it, expect, afterEach } from "vitest"
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react"
import { GLOSSARY, GLOSSARY_CATEGORIES } from "@/ops/lib/glossary/glossary"
import GlosarioPage from "./page"

const TOTAL = Object.keys(GLOSSARY).length

afterEach(cleanup)

function search(value: string) {
	fireEvent.change(screen.getByRole("searchbox", { name: "Buscar concepto" }), {
		target: { value },
	})
}

describe("GlosarioPage", () => {
	it("renders the Spanish title with the term count", () => {
		render(<GlosarioPage />)
		expect(screen.getByRole("heading", { level: 1, name: /^Glosario/ })).toBeTruthy()
		expect(screen.getByText(`${TOTAL} términos`)).toBeTruthy()
	})

	it("lists every term once, inside its category section", () => {
		render(<GlosarioPage />)
		expect(screen.getAllByRole("article")).toHaveLength(TOTAL)
		for (const category of GLOSSARY_CATEGORIES) {
			const section = screen.getByRole("region", { name: category })
			const expected = Object.values(GLOSSARY).filter((t) => t.category === category)
			expect(within(section).getAllByRole("article")).toHaveLength(expected.length)
		}
	})

	it("filters by label ignoring accents and case", () => {
		render(<GlosarioPage />)
		search("PROTECCION CATODICA")
		expect(screen.getByRole("heading", { level: 2, name: "Protección catódica" })).toBeTruthy()
		expect(screen.getAllByRole("article").length).toBeLessThan(TOTAL)
	})

	it("shows an empty state when nothing matches", () => {
		render(<GlosarioPage />)
		search("zzzz")
		expect(screen.queryAllByRole("article")).toHaveLength(0)
		expect(screen.getByRole("status").textContent).toContain("Sin resultados para")
	})
})

describe("GLOSSARY wording", () => {
	it("uses Spanish only in definitions", () => {
		for (const term of Object.values(GLOSSARY)) {
			const text = `${term.label} ${term.short} ${term.long ?? ""}`
			expect(text, term.id).not.toMatch(/\bshipper/i)
		}
	})
})
