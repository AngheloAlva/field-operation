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
