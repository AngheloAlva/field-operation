// @vitest-environment jsdom
import { render, cleanup } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import seedData from "@/ops/lib/data/seed.json"
import type { PipelineWorld } from "@/ops/lib/domain"
import { CommandRail } from "./CommandRail"

afterEach(cleanup)

const seedWorld = seedData as unknown as PipelineWorld

describe("CommandRail number format", () => {
	it("shows readouts in es-CL: thousands with a dot, decimals with a comma", () => {
		const { container } = render(<CommandRail world={seedWorld} />)
		const text = container.textContent ?? ""
		// No bare 4+ digit integer (thousands must be grouped) and no dot decimals.
		expect(text).not.toMatch(/(?<![\d.,])\d{4,}(?![\d.,])\s*m³\/h/)
		expect(text).not.toMatch(/\d\.\d\s*%/)
		expect(text).toMatch(/\d,\d\s*%/)
	})
})
