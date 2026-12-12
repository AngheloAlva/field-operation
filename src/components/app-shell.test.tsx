// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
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

import { resetDemoStores } from "@/ops/components/turno/turnoTestKit"
import { useCaptureStore } from "@/ops/store/captureStore"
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

describe("AppShell shift crew", () => {
	function renderShell() {
		window.localStorage.setItem("field-operation:tour-seen", "1")
		render(
			<AppShell>
				<p>contenido</p>
			</AppShell>
		)
	}

	it("lists the crew of the shift in course at the bottom of the sidebar", () => {
		const world = resetDemoStores()
		renderShell()
		const crew = within(screen.getByRole("region", { name: "Dotación del turno" }))
		const roster = useCaptureStore.getState().activeRoster!
		expect(roster.operatorIds.length).toBeGreaterThan(0)
		for (const id of roster.operatorIds) {
			const name = world.operators.find((operator) => operator.id === id)!.name
			expect(crew.getByText(name)).toBeTruthy()
		}
		// The crew is changed from the same place, in a dialog
		fireEvent.click(crew.getByRole("button", { name: "Cambiar dotación" }))
		expect(screen.getByRole("dialog", { name: "Cambiar dotación" })).toBeTruthy()
	})

	it("shows no crew while the shift in course has not declared one", () => {
		resetDemoStores()
		useCaptureStore.setState({ activeRoster: null })
		renderShell()
		expect(screen.queryByRole("region", { name: "Dotación del turno" })).toBeNull()
	})
})
