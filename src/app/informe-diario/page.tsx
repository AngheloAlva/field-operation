"use client"

/**
 * Informe diario — /informe-diario.
 *
 * The daily report of the control room: what happened in the 24 hours up to
 * 07:00. The screen leads with the summary and what needs attention, then the
 * detail; «Ver como documento» shows the same report in the formal layout that
 * is printed and archived.
 *
 * - ?fecha=YYYY-MM-DD picks the report; without it the demo day opens.
 * - ?vista=documento opens the formal document.
 * - Reviews live in the session store, so «Reiniciar demo» restores them.
 */

import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowLeft01Icon, PrinterIcon } from "@hugeicons/core-free-icons"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Suspense, useCallback, useEffect, useMemo, useState } from "react"

import { Button } from "@/components/ui/button"
import { AttentionList } from "@/ops/components/daily-report/AttentionList"
import {
	MaterialsTable,
	ObservationsList,
	VisitsTable,
	WorksTable,
} from "@/ops/components/daily-report/DetailTables"
import { DocumentView } from "@/ops/components/daily-report/DocumentView"
import { OperatorClosePanel } from "@/ops/components/daily-report/OperatorClosePanel"
import { ReportHeader } from "@/ops/components/daily-report/ReportHeader"
import { StockGrid } from "@/ops/components/daily-report/StockGrid"
import { SummaryRow } from "@/ops/components/daily-report/SummaryRow"
import { Timeline } from "@/ops/components/daily-report/Timeline"
import { WeekTrend } from "@/ops/components/daily-report/WeekTrend"
import { useWorldData } from "@/ops/hooks/useWorldData"
import { buildDailyReports, reportForDate, weekTrend } from "@/ops/lib/daily-report/build"
import { formatPeriod } from "@/ops/lib/daily-report/format"
import type { ReportCategory } from "@/ops/lib/daily-report/types"
import {
	REPORT_ROLE_PARAM,
	REPORT_ROLE_PARAM_VALUE,
	ReportRole,
	useDailyReportStore,
	withSessionReview,
} from "@/ops/store/dailyReportStore"
import { useMaintenanceStore } from "@/ops/store/maintenanceStore"

const DOCUMENT_VIEW = "documento"

function Loading() {
	return (
		<div className="flex flex-1 items-center justify-center p-6">
			<span className="text-muted-foreground font-mono text-[13px]">Cargando informe…</span>
		</div>
	)
}

function InformeDiarioBody() {
	const { world } = useWorldData()
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const dateParam = searchParams.get("fecha")
	const documentView = searchParams.get("vista") === DOCUMENT_VIEW
	const roleParam = searchParams.get(REPORT_ROLE_PARAM)

	const role = useDailyReportStore((s) => s.role)
	const setRole = useDailyReportStore((s) => s.setRole)
	const reviews = useDailyReportStore((s) => s.reviews)
	const markReviewed = useDailyReportStore((s) => s.markReviewed)
	const statusOverrides = useMaintenanceStore((s) => s.overrides.workOrderStatuses)

	// The view opens according to the role the link names: the operator's
	// screens link here as operator, everything else keeps the role in use.
	useEffect(() => {
		const linked = Object.values(ReportRole).find(
			(option) => REPORT_ROLE_PARAM_VALUE[option] === roleParam
		)
		if (linked) setRole(linked)
	}, [roleParam, setRole])

	const [category, setCategory] = useState<ReportCategory | null>(null)
	const [query, setQuery] = useState("")
	const [highlighted, setHighlighted] = useState<string | null>(null)
	const [printPending, setPrintPending] = useState(false)

	const reports = useMemo(() => (world ? buildDailyReports(world) : []), [world])
	const report = useMemo(
		() =>
			reports.length > 0 ? withSessionReview(reportForDate(reports, dateParam), reviews) : null,
		[reports, dateParam, reviews]
	)
	const dates = useMemo(() => reports.map((r) => r.date), [reports])
	const trend = useMemo(() => weekTrend(reports), [reports])

	const navigate = useCallback(
		(next: { date?: string; document?: boolean }) => {
			const params = new URLSearchParams()
			const date = next.date ?? report?.date
			if (date && date !== dates.at(-1)) params.set("fecha", date)
			if (next.document ?? documentView) params.set("vista", DOCUMENT_VIEW)
			const search = params.toString()
			router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false })
		},
		[router, pathname, report?.date, dates, documentView]
	)

	const changeDate = useCallback(
		(date: string) => {
			setCategory(null)
			setQuery("")
			setHighlighted(null)
			navigate({ date })
		},
		[navigate]
	)

	// «Requiere atención» links: show every entry again, then go to the target.
	const goToAnchor = useCallback((anchor: string) => {
		setCategory(null)
		setQuery("")
		setHighlighted(anchor)
		requestAnimationFrame(() => {
			const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
			document
				.getElementById(anchor)
				?.scrollIntoView?.({ behavior: reduceMotion ? "auto" : "smooth", block: "start" })
		})
	}, [])

	// «Descargar PDF» opens the document and hands it to the browser's print dialog.
	useEffect(() => {
		if (!printPending || !documentView) return
		const timer = window.setTimeout(() => {
			setPrintPending(false)
			window.print()
		}, 150)
		return () => window.clearTimeout(timer)
	}, [printPending, documentView])

	if (!world) return <Loading />
	if (!report) {
		return (
			<div className="flex flex-1 items-center justify-center p-6">
				<p className="text-muted-foreground text-sm">Sin informes diarios para estos datos.</p>
			</div>
		)
	}

	if (documentView) {
		return (
			<div className="gap-page flex flex-1 flex-col p-4 print:p-0">
				<div className="flex flex-wrap items-center justify-between gap-3 px-1 print:hidden">
					<div>
						<h1 className="text-base font-semibold">Informe diario · documento</h1>
						<p className="text-muted-foreground text-xs tabular-nums">
							Versión para imprimir y archivar ·{" "}
							{formatPeriod(report.periodStart, report.periodEnd)}
						</p>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						<Button
							variant="outline"
							className="min-h-11 sm:min-h-9"
							onClick={() => navigate({ document: false })}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={1.8} data-icon="inline-start" />
							Volver al informe
						</Button>
						<Button className="min-h-11 sm:min-h-9" onClick={() => window.print()}>
							<HugeiconsIcon icon={PrinterIcon} strokeWidth={1.8} data-icon="inline-start" />
							Imprimir o guardar como PDF
						</Button>
					</div>
				</div>
				<DocumentView report={report} />
			</div>
		)
	}

	return (
		<div className="gap-page flex min-w-0 flex-1 flex-col p-4">
			{role === ReportRole.OPERATOR && <OperatorClosePanel />}

			<ReportHeader
				report={report}
				dates={dates}
				role={role}
				onRoleChange={setRole}
				onDateChange={changeDate}
				onOpenDocument={() => navigate({ document: true })}
				onDownloadPdf={() => {
					setPrintPending(true)
					navigate({ document: true })
				}}
				onMarkReviewed={() => markReviewed(report.date)}
			/>

			<SummaryRow summary={report.summary} previous={report.previous} />

			<AttentionList items={report.attention} onNavigate={goToAnchor} />

			<StockGrid tanks={report.tanks} totalM3={report.summary.stockM3} />

			<Timeline
				entries={report.timeline}
				category={category}
				query={query}
				onCategoryChange={setCategory}
				onQueryChange={setQuery}
				highlightedId={highlighted}
			/>

			<WorksTable
				works={report.works}
				statusOverrides={statusOverrides}
				openWorkOrders={report.summary.openWorkOrders}
			/>

			<VisitsTable visits={report.visits} externalPeople={report.externalPeople} />

			<div className="gap-y-page grid items-start gap-x-4 lg:grid-cols-2">
				<MaterialsTable materials={report.materials} />
				<ObservationsList observations={report.observations} />
			</div>

			<WeekTrend points={trend} selectedDate={report.date} onSelect={changeDate} />
		</div>
	)
}

export default function InformeDiarioPage() {
	return (
		<Suspense fallback={<Loading />}>
			<InformeDiarioBody />
		</Suspense>
	)
}
