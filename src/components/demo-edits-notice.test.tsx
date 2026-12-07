// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

// The map canvas needs WebGL; the notices under test do not.
vi.mock("@/components/ui/map", () => {
	const Pass = ({ children }: { children?: React.ReactNode }) => <>{children}</>
	return {
		Map: Pass,
		MapControls: Pass,
		MapMarker: Pass,
		MapRoute: Pass,
		MarkerContent: Pass,
		MarkerTooltip: Pass,
		useMap: () => ({ map: null, isLoaded: false }),
	}
})

const resetDemo = vi.fn()
vi.mock("@/lib/reset-demo", () => ({ resetDemo: () => resetDemo() }))

import AdminPage from "@/app/admin/page"
import FormulariosPage from "@/app/formularios/page"
import { useAppStore } from "@/lib/store"
import { DEMO_EDITS_NOTICE } from "./demo-edits-notice"

afterEach(cleanup)

describe("changes are not kept in this demo", () => {
	it("says so on Puntos y rutas", () => {
		render(<AdminPage />)
		expect(screen.getByRole("note").textContent).toContain(DEMO_EDITS_NOTICE)
	})

	it("says so on the checklist builder", () => {
		render(<FormulariosPage />)
		expect(screen.getByRole("note").textContent).toContain(DEMO_EDITS_NOTICE)
	})

	it("repeats it next to «Guardar cambios» when editing a checkpoint", () => {
		render(<AdminPage />)
		const first = useAppStore.getState().checkpoints[0]
		fireEvent.click(screen.getByRole("button", { name: `Editar ${first.label}` }))
		const dialog = screen.getByRole("dialog")
		expect(within(dialog).getByText(/no se guardan/)).toBeTruthy()
	})

	it("offers «Reiniciar demo», which restores the initial data", () => {
		render(<FormulariosPage />)
		fireEvent.click(
			within(screen.getByRole("note")).getByRole("button", { name: "Reiniciar demo" })
		)
		expect(resetDemo).toHaveBeenCalledTimes(1)
	})
})
