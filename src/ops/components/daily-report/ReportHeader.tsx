"use client"

/**
 * Header of the daily report: what it covers, which day is on screen, where
 * the report is in its life (in progress, closed, reviewed) and what can be
 * done with it.
 */

import { HugeiconsIcon } from "@hugeicons/react"
import {
	ArrowLeft01Icon,
	ArrowRight01Icon,
	CheckmarkBadge01Icon,
	CheckmarkCircle02Icon,
	Clock01Icon,
	Download01Icon,
	File01Icon,
	SquareLock02Icon,
} from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { CaptureSelect } from "@/ops/components/capture/CaptureSelect"
import { StatusBadge } from "@/ops/components/ui/StatusBadge"
import { cn } from "@/ops/lib/cn"
import { formatFullDate, formatPeriod, formatStamp } from "@/ops/lib/daily-report/format"
import { REPORT_STATUS_LABEL, ReportStatus, type DailyReport } from "@/ops/lib/daily-report/types"
import { REPORT_ROLE_LABEL, ReportRole } from "@/ops/store/dailyReportStore"

interface ReportHeaderProps {
	report: DailyReport
	/** Dates that have a report, oldest first. */
	dates: readonly string[]
	role: ReportRole
	onRoleChange: (role: ReportRole) => void
	onDateChange: (date: string) => void
	onOpenDocument: () => void
	onDownloadPdf: () => void
	onMarkReviewed: () => void
}

interface Step {
	status: ReportStatus
	done: boolean
	who: string
	when: string
}

/** What each step of the report's life looks like: in progress, closed, reviewed. */
const STEP_ICON = {
	[ReportStatus.IN_PROGRESS]: Clock01Icon,
	[ReportStatus.CLOSED]: SquareLock02Icon,
	[ReportStatus.REVIEWED]: CheckmarkBadge01Icon,
} as const satisfies Record<ReportStatus, typeof Clock01Icon>

function steps(report: DailyReport): Step[] {
	const operator = report.closed?.name ?? "Operador de turno"
	return [
		{
			status: ReportStatus.IN_PROGRESS,
			done: true,
			who: operator,
			when: `desde ${formatStamp(report.periodStart)}`,
		},
		{
			status: ReportStatus.CLOSED,
			done: report.closed !== null,
			who: operator,
			when: report.closed ? formatStamp(report.closed.at) : "Pendiente",
		},
		{
			status: ReportStatus.REVIEWED,
			done: report.reviewed !== null,
			who: report.reviewed?.name ?? "Jefatura de Sala de Control",
			when: report.reviewed ? formatStamp(report.reviewed.at) : "Pendiente de revisión",
		},
	]
}

export function ReportHeader({
	report,
	dates,
	role,
	onRoleChange,
	onDateChange,
	onOpenDocument,
	onDownloadPdf,
	onMarkReviewed,
}: ReportHeaderProps) {
	const index = dates.indexOf(report.date)
	const previous = index > 0 ? dates[index - 1] : null
	const next = index < dates.length - 1 ? dates[index + 1] : null
	const pendingReview = report.status === ReportStatus.CLOSED

	return (
		<header className="flex flex-col gap-3 px-1">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0">
					<div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
						<h1 className="text-base font-semibold">Informe diario</h1>
						<StatusBadge
							variant={report.status === ReportStatus.REVIEWED ? "ok" : "warning"}
							label={REPORT_STATUS_LABEL[report.status]}
						/>
					</div>
					<p className="text-muted-foreground mt-0.5 text-xs">
						Sala de Control · período de 24 horas:{" "}
						<span className="text-foreground font-medium tabular-nums">
							{formatPeriod(report.periodStart, report.periodEnd)}
						</span>
					</p>
				</div>

				<div className="grid grid-cols-2 gap-2 max-sm:w-full sm:flex sm:flex-wrap sm:items-center">
					<Button
						variant="outline"
						className="min-h-11 sm:min-h-9"
						aria-label="Ver como documento"
						onClick={onOpenDocument}
					>
						<HugeiconsIcon icon={File01Icon} strokeWidth={1.8} data-icon="inline-start" />
						<span className="max-sm:hidden">Ver como documento</span>
						<span className="sm:hidden">Documento</span>
					</Button>
					<Button
						variant="outline"
						className="min-h-11 sm:min-h-9"
						aria-label="Descargar PDF"
						onClick={onDownloadPdf}
					>
						<HugeiconsIcon icon={Download01Icon} strokeWidth={1.8} data-icon="inline-start" />
						Descargar PDF
					</Button>
					{role === ReportRole.HEAD && pendingReview && (
						<Button className="min-h-11 max-sm:col-span-2 sm:min-h-9" onClick={onMarkReviewed}>
							<HugeiconsIcon
								icon={CheckmarkCircle02Icon}
								strokeWidth={1.8}
								data-icon="inline-start"
							/>
							Marcar como revisado
						</Button>
					)}
				</div>
			</div>

			<div className="bg-card rounded-xl border">
				<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 px-3 py-2.5">
					<div className="flex items-center gap-1.5">
						<Button
							variant="outline"
							size="icon"
							className="size-11 sm:size-9"
							aria-label="Día anterior"
							disabled={previous === null}
							onClick={() => previous && onDateChange(previous)}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
						</Button>
						<label className="sr-only" htmlFor="informe-fecha">
							Fecha del informe
						</label>
						<CaptureSelect
							id="informe-fecha"
							value={report.date}
							onValueChange={onDateChange}
							items={dates.map((date) => ({ value: date, label: formatFullDate(date) }))}
							triggerClassName="bg-background border-border focus-visible:ring-primary w-auto rounded-lg px-3 text-sm font-medium focus-visible:ring-2 data-[size=default]:h-11 sm:data-[size=default]:h-9"
						/>
						<Button
							variant="outline"
							size="icon"
							className="size-11 sm:size-9"
							aria-label="Día siguiente"
							disabled={next === null}
							onClick={() => next && onDateChange(next)}
						>
							<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} />
						</Button>
					</div>

					<div
						role="group"
						aria-label="Ver como"
						className="flex items-center gap-2 text-[13px] font-medium"
					>
						<span className="text-muted-foreground tracking-wide uppercase">Ver como</span>
						<span className="flex overflow-hidden rounded-lg border">
							{Object.values(ReportRole).map((option) => (
								<button
									key={option}
									type="button"
									aria-pressed={role === option}
									onClick={() => onRoleChange(option)}
									className={cn(
										"focus-visible:ring-primary min-h-11 px-3 text-xs transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset sm:min-h-9",
										role === option
											? "bg-primary/10 text-primary"
											: "text-muted-foreground hover:text-foreground"
									)}
								>
									{REPORT_ROLE_LABEL[option]}
								</button>
							))}
						</span>
					</div>
				</div>
				<ol
					aria-label="Estado del informe"
					className="grid gap-x-6 gap-y-2.5 border-t px-3 py-2.5 sm:grid-cols-3"
				>
					{steps(report).map((step) => (
						<li
							key={step.status}
							aria-current={step.status === report.status ? "step" : undefined}
							className="flex items-start gap-2.5"
						>
							<HugeiconsIcon
								icon={STEP_ICON[step.status]}
								strokeWidth={2}
								aria-hidden
								className={cn(
									"mt-px size-[18px] shrink-0",
									step.done ? "text-primary" : "text-muted-foreground/60"
								)}
							/>
							<span className="grid leading-tight">
								<span className={cn("text-xs font-medium", !step.done && "text-muted-foreground")}>
									{REPORT_STATUS_LABEL[step.status]}
								</span>
								<span className="text-muted-foreground text-[13px] tabular-nums">
									{step.done ? `${step.who} · ${step.when}` : step.when}
								</span>
							</span>
						</li>
					))}
				</ol>
			</div>
		</header>
	)
}
