import { vi } from "vitest"

// jsdom does not implement HTMLDialogElement.showModal/close. Component tests
// assert rendered DOM state, so no-op mocks are enough. Node-environment tests
// have no HTMLDialogElement and skip this.
if (typeof HTMLDialogElement !== "undefined") {
	HTMLDialogElement.prototype.showModal = vi.fn()
	HTMLDialogElement.prototype.close = vi.fn()
}
