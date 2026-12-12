// @vitest-environment jsdom
/**
 * Tests for the theme switch (mejoras-ux.md, Prioridad 6): it turns the dark
 * theme on and off, remembers the choice, and the stored choice is applied
 * before the first paint.
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { render, screen, cleanup, fireEvent } from "@testing-library/react"
import { ThemeToggle } from "./theme-toggle"
import { THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from "@/lib/theme"

const root = document.documentElement

beforeEach(() => {
	localStorage.clear()
	root.classList.remove("dark", "light")
})
afterEach(cleanup)

describe("ThemeToggle", () => {
	it("switches to the dark theme and back, and remembers the choice", () => {
		render(<ThemeToggle />)
		const toggle = screen.getByRole("switch", { name: "Modo oscuro" })
		expect(toggle.getAttribute("aria-checked")).toBe("false")

		fireEvent.click(toggle)
		expect(root.classList.contains("dark")).toBe(true)
		expect(toggle.getAttribute("aria-checked")).toBe("true")
		expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark")

		fireEvent.click(toggle)
		expect(root.classList.contains("dark")).toBe(false)
		expect(root.classList.contains("light")).toBe(true)
		expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light")
	})

	it("prints in light and puts the dark screen back afterwards", () => {
		render(<ThemeToggle />)
		fireEvent.click(screen.getByRole("switch", { name: "Modo oscuro" }))
		window.dispatchEvent(new Event("beforeprint"))
		expect(root.classList.contains("dark")).toBe(false)
		window.dispatchEvent(new Event("afterprint"))
		expect(root.classList.contains("dark")).toBe(true)
	})
})

describe("THEME_INIT_SCRIPT", () => {
	const run = () => new Function(THEME_INIT_SCRIPT)()

	it("applies a stored dark choice before the app renders", () => {
		localStorage.setItem(THEME_STORAGE_KEY, "dark")
		run()
		expect(root.classList.contains("dark")).toBe(true)
	})

	it("defaults to light when nothing is stored", () => {
		run()
		expect(root.classList.contains("dark")).toBe(false)
		expect(root.classList.contains("light")).toBe(true)
	})
})
