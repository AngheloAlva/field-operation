/**
 * Pure logic of the finding → work request conversion (§2, §6.7).
 *
 * A finding never ends in a report: it becomes a work request in the existing
 * operational cycle. These functions derive the draft, the next code in the
 * series and the status flow; the store only wires them to state.
 */
import type {
	Finding,
	Severity,
	WorkRequest,
	WorkRequestPriority,
	WorkRequestStatus,
} from "@/lib/domain/types"

/** Lifecycle of a work request, in order. */
export const WORK_REQUEST_STATUS_FLOW: readonly WorkRequestStatus[] = [
	"NEW",
	"SCHEDULED",
	"IN_PROGRESS",
	"DONE",
]

/** The status after the given one, or null when the flow ends. */
export function nextWorkRequestStatus(status: WorkRequestStatus): WorkRequestStatus | null {
	const index = WORK_REQUEST_STATUS_FLOW.indexOf(status)
	return WORK_REQUEST_STATUS_FLOW[index + 1] ?? null
}

/** A critical finding demands urgent work; the rest map one to one. */
export function priorityForSeverity(severity: Severity): WorkRequestPriority {
	return severity === "CRITICAL" ? "URGENT" : severity
}

const FALLBACK_CODE_PREFIX = "SOL-2026"

/**
 * Next code in the series: keeps the prefix of the highest existing code and
 * increments its numeric suffix, zero-padded to 4 digits.
 */
export function nextWorkRequestCode(existing: WorkRequest[]): string {
	let prefix = FALLBACK_CODE_PREFIX
	let max = 0
	for (const workRequest of existing) {
		const match = /^(.*)-(\d+)$/.exec(workRequest.code)
		if (!match) continue
		const value = Number(match[2])
		if (value > max) {
			max = value
			prefix = match[1]
		}
	}
	return `${prefix}-${String(max + 1).padStart(4, "0")}`
}

export interface WorkRequestDraft {
	title: string
	description: string
	priority: WorkRequestPriority
}

/** Prefilled conversion form: the person edits, the system suggests. */
export function draftWorkRequestFromFinding(finding: Finding): WorkRequestDraft {
	return {
		title: finding.title,
		description: finding.description,
		priority: priorityForSeverity(finding.severity),
	}
}
