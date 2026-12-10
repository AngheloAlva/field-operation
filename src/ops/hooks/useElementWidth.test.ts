// @vitest-environment jsdom
import { createElement } from "react"
import { act, cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useElementWidth } from "./useElementWidth"

function Probe({ fallback }: { fallback: number }) {
	const [ref, width] = useElementWidth<HTMLDivElement>(fallback)
	return createElement("div", { ref, "data-testid": "probe" }, String(width))
}

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

describe("useElementWidth", () => {
	it("returns the fallback when ResizeObserver does not exist", () => {
		vi.stubGlobal("ResizeObserver", undefined)
		const { container } = render(createElement(Probe, { fallback: 760 }))
		expect(container.textContent).toBe("760")
	})

	it("returns the fallback before the first measurement, then the observed width", () => {
		let notify: ResizeObserverCallback = () => undefined
		const disconnect = vi.fn()
		class StubObserver {
			constructor(callback: ResizeObserverCallback) {
				notify = callback
			}
			observe() {}
			unobserve() {}
			disconnect = disconnect
		}
		vi.stubGlobal("ResizeObserver", StubObserver)

		const { container, unmount } = render(createElement(Probe, { fallback: 760 }))
		expect(container.textContent).toBe("760")

		act(() => {
			notify([{ contentRect: { width: 912.4 } } as ResizeObserverEntry], {} as ResizeObserver)
		})
		expect(container.textContent).toBe("912")

		unmount()
		expect(disconnect).toHaveBeenCalled()
	})
})
