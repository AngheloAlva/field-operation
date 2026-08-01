import { describe, expect, it } from "vitest"

import {
	draftWorkRequestFromFinding,
	nextWorkRequestCode,
	nextWorkRequestStatus,
	priorityForSeverity,
	WORK_REQUEST_STATUS_FLOW,
} from "@/lib/domain/work-requests"
import type { Finding, WorkRequest } from "@/lib/domain/types"

const finding: Finding = {
	id: "fnd-001",
	executionId: "exe-0001",
	checkInId: "chk-00001",
	severity: "CRITICAL",
	title: "Filtración visible en válvula",
	description: "Goteo menor en brida de la válvula.",
	photoUrls: [],
	status: "OPEN",
	workRequestId: null,
	createdAt: "2026-07-28T11:00:00.000Z",
}

const wr = (code: string): WorkRequest => ({
	id: `wr-${code}`,
	code,
	title: "x",
	description: "x",
	priority: "MEDIUM",
	status: "NEW",
	assigneeId: null,
	createdAt: "2026-07-28T11:00:00.000Z",
	findingId: "fnd-001",
})

describe("priorityForSeverity", () => {
	it("maps each finding severity to a work request priority", () => {
		expect(priorityForSeverity("LOW")).toBe("LOW")
		expect(priorityForSeverity("MEDIUM")).toBe("MEDIUM")
		expect(priorityForSeverity("HIGH")).toBe("HIGH")
		expect(priorityForSeverity("CRITICAL")).toBe("URGENT")
	})
})

describe("nextWorkRequestCode", () => {
	it("increments the highest existing numeric suffix, zero-padded", () => {
		expect(nextWorkRequestCode([wr("SOL-2026-0847"), wr("SOL-2026-0860")])).toBe("SOL-2026-0861")
	})

	it("keeps the prefix of the highest existing code", () => {
		expect(nextWorkRequestCode([wr("SOL-2025-0099")])).toBe("SOL-2025-0100")
	})

	it("starts a fresh series when there are no work requests", () => {
		expect(nextWorkRequestCode([])).toBe("SOL-2026-0001")
	})
})

describe("draftWorkRequestFromFinding", () => {
	it("prefills title, description and severity-derived priority", () => {
		const draft = draftWorkRequestFromFinding(finding)
		expect(draft.title).toBe(finding.title)
		expect(draft.description).toBe(finding.description)
		expect(draft.priority).toBe("URGENT")
	})
})

describe("work request status flow", () => {
	it("advances NEW → SCHEDULED → IN_PROGRESS → DONE", () => {
		expect(WORK_REQUEST_STATUS_FLOW).toEqual(["NEW", "SCHEDULED", "IN_PROGRESS", "DONE"])
		expect(nextWorkRequestStatus("NEW")).toBe("SCHEDULED")
		expect(nextWorkRequestStatus("SCHEDULED")).toBe("IN_PROGRESS")
		expect(nextWorkRequestStatus("IN_PROGRESS")).toBe("DONE")
	})

	it("is terminal at DONE", () => {
		expect(nextWorkRequestStatus("DONE")).toBeNull()
	})
})
