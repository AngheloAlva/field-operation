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
import { REPORT_REVIEWER } from "@/ops/lib/daily-report/plan"
import { ReportStatus, type DailyReport, type ReportSignature } from "@/ops/lib/daily-report/types"

export const ReportRole = { OPERATOR: "OPERATOR", HEAD: "HEAD" } as const
export type ReportRole = (typeof ReportRole)[keyof typeof ReportRole]

export const REPORT_ROLE_LABEL: Record<ReportRole, string> = {
	OPERATOR: "Operador",
	HEAD: "Jefatura",
}

/** The demo clock does not run, so a review is stamped at a fixed morning hour. */
export const REVIEW_STAMP = `${DEMO_TODAY}T08:45:00.000Z`

interface DailyReportState {
	role: ReportRole
	/** Reviews made in this session, by report date. */
	reviews: Record<string, ReportSignature>
	setRole: (role: ReportRole) => void
	markReviewed: (date: string) => void
}

export const useDailyReportStore = create<DailyReportState>()((set, get) => ({
	// The report is written for the head of the control room, so the demo opens as them.
	role: ReportRole.HEAD,
	reviews: {},
	setRole: (role) => set({ role }),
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
