// @vitest-environment jsdom
/**
 * ReadingDetail: the attention line for low points ties the reading to the
 * next patrol round (nearest checkpoint within ±3 km, link to /terreno).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"

// These cases describe the demo with patrol enabled; the hidden state is
// covered in src/integration/patrol-hidden.test.tsx.
vi.mock("@/lib/features", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/features")>()),
	PATRULLAJE_HABILITADO: true,
}))

vi.mock("next/navigation", () => ({
	useSearchParams: vi.fn(() => new URLSearchParams()),
	useRouter: vi.fn(() => ({ replace: vi.fn() })),
	usePathname: vi.fn(() => "/proteccion-catodica"),
}))

import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { useAppStore } from "@/lib/store"
import { EntityType, useSelectionStore } from "@/ops/store/selectionStore"
import { ReadingDetail } from "./ReadingDetail"

const world = seedData as unknown as PipelineWorld
const initialApp = useAppStore.getState()

function select(key: string) {
	act(() => useSelectionStore.getState().selectEntity(key, EntityType.CATHODIC_POINT))
}

beforeEach(() => {
	useAppStore.setState(initialApp, true)
	useSelectionStore.getState().clearSelection()
})

afterEach(cleanup)

describe("ReadingDetail attention line", () => {
	it("shows the next-round point of attention for a critical point", () => {
		render(<ReadingDetail world={world} />)
		select("34:SEG-0002")
		expect(screen.getByText("Punto de atención para la próxima ronda")).toBeTruthy()
		expect(screen.getByText(/KP 034 · Portezuelo/)).toBeTruthy()
		const link = screen.getByRole("link", { name: /Ver ronda en Terreno/ })
		expect(link.getAttribute("href")).toBe("/terreno")
	})

	it("says so when no checkpoint is within tolerance", () => {
		useAppStore.setState({ checkpoints: [] })
		render(<ReadingDetail world={world} />)
		select("34:SEG-0002")
		expect(screen.getByText("Punto de atención para la próxima ronda")).toBeTruthy()
		expect(screen.getByText("Sin punto de control cercano (±3 km)")).toBeTruthy()
		expect(screen.queryByRole("link", { name: /Ver ronda en Terreno/ })).toBeNull()
	})

	it("does not show it for a protected (OK) point", () => {
		render(<ReadingDetail world={world} />)
		select("0:SEG-0002")
		expect(screen.queryByText("Punto de atención para la próxima ronda")).toBeNull()
	})
})
