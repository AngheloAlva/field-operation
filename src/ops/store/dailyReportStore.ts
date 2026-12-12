"use client"

/**
 * Session state of the daily report: who is looking at it and which reports
 * the head of the control room has reviewed during this visit.
 *
 * Nothing is persisted, so «Reiniciar demo» (a page reload) puts every
 * report back in the state the dataset gives it.
 */

import { create } from "zustand"

import { DEMO_TODAY } from "@/lib/seed/random"
import { demoNowIso } from "@/ops/lib/clock"
import { OPERATOR_ROLE, REPORT_REVIEWER } from "@/ops/lib/daily-report/plan"
import { ReportStatus, type DailyReport, type ReportSignature } from "@/ops/lib/daily-report/types"

export const ReportRole = { OPERATOR: "OPERATOR", HEAD: "HEAD" } as const
export type ReportRole = (typeof ReportRole)[keyof typeof ReportRole]

export const REPORT_ROLE_LABEL: Record<ReportRole, string> = {
	OPERATOR: "Operador",
	HEAD: "Jefatura",
}

/** Query parameter that opens the report in a given role's view. */
export const REPORT_ROLE_PARAM = "rol"
export const REPORT_ROLE_PARAM_VALUE: Record<ReportRole, string> = {
	OPERATOR: "operador",
	HEAD: "jefatura",
}

/** Link the operator's screens use: the report opens in the operator's view. */
export const OPERATOR_REPORT_HREF = `/informe-diario?${REPORT_ROLE_PARAM}=${REPORT_ROLE_PARAM_VALUE.OPERATOR}`

/** The demo clock does not run, so a review is stamped at a fixed morning hour. */
export const REVIEW_STAMP = `${DEMO_TODAY}T08:45:00.000Z`

interface DailyReportState {
	role: ReportRole
	/** Reviews made in this session, by report date. */
	reviews: Record<string, ReportSignature>
	/**
	 * Close of the report in course, made in this session. The daily report is
	 * a signed document, so this is the one record that names a person: whoever
	 * closes it, chosen from the crew of the shift.
	 */
	currentClose: ReportSignature | null
	setRole: (role: ReportRole) => void
	markReviewed: (date: string) => void
	/** Close the report in course in the name of a member of the crew. */
	closeCurrentReport: (name: string) => void
}

export const useDailyReportStore = create<DailyReportState>()((set, get) => ({
	// The report is written for the head of the control room, so the demo opens as them.
	role: ReportRole.HEAD,
	reviews: {},
	currentClose: null,
	setRole: (role) => set({ role }),
	closeCurrentReport: (name) => {
		if (get().currentClose || name.trim() === "") return
		set({ currentClose: { name: name.trim(), role: OPERATOR_ROLE, at: demoNowIso() } })
	},
	markReviewed: (date) => {
		if (get().role !== ReportRole.HEAD || get().reviews[date]) return
		set({ reviews: { ...get().reviews, [date]: { ...REPORT_REVIEWER, at: REVIEW_STAMP } } })
	},
}))

/** The report as the session sees it: a review made here closes its last step. */
export function withSessionReview(
	report: DailyReport,
	reviews: Record<string, ReportSignature>
): DailyReport {
	const review = reviews[report.date]
	if (!review || report.status === ReportStatus.REVIEWED) return report
	return { ...report, status: ReportStatus.REVIEWED, reviewed: review }
}
