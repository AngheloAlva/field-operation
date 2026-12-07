import { describe, expect, it, vi } from "vitest"

const redirect = vi.fn()
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirect(url) }))

import Home from "./page"

describe("/", () => {
	it("sends the visitor to Vista de la línea", () => {
		Home()
		expect(redirect).toHaveBeenCalledWith("/linea")
	})
})
