// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({
	usePathname: () => "/linea",
	useRouter: () => ({ push: vi.fn() }),
}))
const resetDemo = vi.fn()
vi.mock("@/lib/reset-demo", () => ({ resetDemo: () => resetDemo() }))

// jsdom has no matchMedia; the sidebar uses it to detect phones.
window.matchMedia = ((query: string) => ({
	matches: false,
	media: query,
	addEventListener: () => {},
	removeEventListener: () => {},
})) as unknown as typeof window.matchMedia

import { AppShell } from "./app-shell"

afterEach(cleanup)

describe("AppShell «Reiniciar demo»", () => {
	it("is in the sidebar on every screen and restores the initial data", () => {
		window.localStorage.setItem("field-operation:tour-seen", "1")
		render(
			<AppShell>
				<p>contenido</p>
			</AppShell>
		)
		fireEvent.click(screen.getByRole("button", { name: "Reiniciar demo" }))
		expect(resetDemo).toHaveBeenCalledTimes(1)
	})
})

describe("AppShell with patrol hidden", () => {
	it("shows the operation entries and none of the patrol ones", () => {
		window.localStorage.setItem("field-operation:tour-seen", "1")
		render(
			<AppShell>
				<p>contenido</p>
			</AppShell>
		)
		expect(screen.getByRole("link", { name: "Sala de control" })).toBeTruthy()
		expect(screen.getByRole("link", { name: "Glosario" })).toBeTruthy()
		for (const hidden of [
			"Torre de control",
			"Ejecuciones",
			"Integridad de rondas",
			"Solicitudes",
			"Terreno",
			"Formularios",
			"Puntos y rutas",
		]) {
			expect(screen.queryByRole("link", { name: hidden })).toBeNull()
		}
		expect(screen.queryByText("Patrullaje")).toBeNull()
		expect(screen.queryByText(/Rondas contratadas/)).toBeNull()
	})
})

describe("AppShell header", () => {
	it("carries the time, the shift and the theme switch, and no demo notice", () => {
		window.localStorage.setItem("field-operation:tour-seen", "1")
		render(
			<AppShell>
				<p>contenido</p>
			</AppShell>
		)
		const header = screen.getByRole("banner")
		expect(header.textContent).toMatch(/Turno/)
		expect(screen.getByRole("switch", { name: "Modo oscuro" })).toBeTruthy()
		expect(header.textContent).not.toMatch(/Empresa ficticia|Datos simulados/)
	})
})
