// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { STATUS_SPEC, StatusIcon, StatusKind } from "./StatusIcon"

afterEach(cleanup)

describe("StatusIcon", () => {
	it.each(Object.values(StatusKind))(
		"%s renders an svg with its Spanish accessible name",
		(kind) => {
			render(<StatusIcon status={kind} />)
			const img = screen.getByRole("img", { name: `Estado: ${STATUS_SPEC[kind].label}` })
			expect(img.querySelector("svg")).not.toBeNull()
		}
	)

	it("hides the icon from assistive tech when decorative", () => {
		const { container } = render(<StatusIcon status={StatusKind.CRITICAL} decorative />)
		expect(screen.queryByRole("img")).toBeNull()
		expect(container.firstElementChild?.getAttribute("aria-hidden")).toBe("true")
		expect(container.querySelector("svg")).not.toBeNull()
	})

	it("does not blink or pulse a critical state", () => {
		const { container } = render(<StatusIcon status={StatusKind.CRITICAL} />)
		expect(container.innerHTML).not.toContain("animate-pulse")
	})
})
