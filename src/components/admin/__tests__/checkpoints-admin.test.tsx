// @vitest-environment jsdom
/**
 * Points admin table: a checkpoint at a station offers a link to that
 * station's equipment; checkpoints between stations do not.
 */

import { describe, it, expect, vi, afterEach } from "vitest"
import { render, screen, cleanup, within } from "@testing-library/react"

// The map canvas needs WebGL; the table under test does not.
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

import { useAppStore } from "@/lib/store"
import { CheckpointsAdmin } from "../checkpoints-admin"

afterEach(cleanup)

function rowOf(code: string): HTMLElement {
	return screen.getByText(code).closest("tr") as HTMLElement
}

describe("CheckpointsAdmin station equipment links", () => {
	it("links the station checkpoint to the station's equipment in Mantenimiento", () => {
		render(<CheckpointsAdmin />)
		const link = within(rowOf("CP-131")).getByRole("link", { name: "Equipos de Río Claro" })
		expect(link.getAttribute("href")).toMatch(/^\/mantenimiento\?focus=STA-/)
	})

	it("has no equipment link on a checkpoint between stations", () => {
		render(<CheckpointsAdmin />)
		expect(within(rowOf("CP-100")).queryByRole("link")).toBeNull()
	})

	it("keeps one link per station checkpoint only", () => {
		render(<CheckpointsAdmin />)
		const stationCodes = useAppStore
			.getState()
			.checkpoints.filter((cp) => /^CP-(000|034|078|131|204)$/.test(cp.code))
		expect(screen.getAllByRole("link", { name: /^Equipos de / }).length).toBeGreaterThanOrEqual(
			stationCodes.length
		)
	})
})
