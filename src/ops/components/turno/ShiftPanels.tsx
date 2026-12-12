"use client"

/**
 * The three read-only blocks of the shift screen: what is due this hour, the
 * hours left without a row, and how far the day is from its 07:00 close.
 * Presentational: ShiftScreen derives the data and owns the actions.
 */

import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { Alert02Icon, CheckmarkCircle02Icon, Clock01Icon } from "@hugeicons/core-free-icons"
import { formatDay, formatTime } from "@/lib/labels"
import { cn } from "@/ops/lib/cn"
import { HOURS_PER_DAY } from "@/ops/lib/turno/hourly"
import { OPERATOR_REPORT_HREF } from "@/ops/store/dailyReportStore"
import { SHIFT_TASK_STATUS_LABEL, ShiftTaskStatus } from "@/ops/lib/turno/tasks"
import type { CloseProgress, ShiftTask, ShiftTaskId } from "@/ops/lib/turno/tasks"
import { OUTLINE_BUTTON_CLASS, PANEL_CLASS, PANEL_NOTE_CLASS, PANEL_TITLE_CLASS } from "./turnoKit"

const STATUS_TONE: Record<ShiftTaskStatus, string> = {
	pending: "border-border bg-muted text-foreground",
	saved: "border-ops-ok/40 bg-ops-ok-bg text-ops-ok",
	late: "border-ops-warning/50 bg-ops-warning-bg text-ops-warning",
}

const STATUS_ICON = {
	pending: Clock01Icon,
	saved: CheckmarkCircle02Icon,
	late: Alert02Icon,
} as const

/** Status as icon plus text, never colour alone. */
export function TaskStatusPill({ status }: { status: ShiftTaskStatus }) {
	return (
		<span
			className={cn(
				"inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[13px] font-medium",
				STATUS_TONE[status]
			)}
		>
			<HugeiconsIcon icon={STATUS_ICON[status]} size={15} aria-hidden />
			{SHIFT_TASK_STATUS_LABEL[status]}
		</span>
	)
}

export interface NowPanelProps {
	hourIso: string
	tasks: readonly ShiftTask[]
	onOpen: (id: ShiftTaskId) => void
}

export function NowPanel({ hourIso, tasks, onOpen }: NowPanelProps) {
	return (
		<section aria-labelledby="turno-ahora" className={PANEL_CLASS}>
			<header className="flex flex-wrap items-baseline justify-between gap-2">
				<h2 id="turno-ahora" className={PANEL_TITLE_CLASS}>
					Qué toca ahora
				</h2>
				<p className={PANEL_NOTE_CLASS}>
					Hora en curso: <span className="font-mono tabular-nums">{formatTime(hourIso)}</span>
				</p>
			</header>
			<ul className="flex flex-col gap-2">
				{tasks.map((task) => (
					<li key={task.id}>
						<button
							type="button"
							onClick={() => onOpen(task.id)}
							className="hover:border-primary hover:bg-primary/5 focus-visible:ring-primary/40 flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none"
						>
							<span className="min-w-0">
								<span className="block text-[15px] font-medium">{task.title}</span>
								<span className={cn(PANEL_NOTE_CLASS, "block")}>{task.detail}</span>
							</span>
							<TaskStatusPill status={task.status} />
						</button>
					</li>
				))}
			</ul>
		</section>
	)
}

export interface OverduePanelProps {
	hours: readonly string[]
	onComplete: (hourIso: string) => void
}

export function OverduePanel({ hours, onComplete }: OverduePanelProps) {
	return (
		<section aria-labelledby="turno-atrasadas" className={PANEL_CLASS}>
			<h2 id="turno-atrasadas" className={PANEL_TITLE_CLASS}>
				Horas atrasadas
			</h2>
			{hours.length === 0 ? (
				<p className={cn(PANEL_NOTE_CLASS, "flex items-center gap-2")}>
					<HugeiconsIcon
						icon={CheckmarkCircle02Icon}
						size={16}
						className="text-ops-ok shrink-0"
						aria-hidden
					/>
					Todas las horas transcurridas están registradas.
				</p>
			) : (
				<ul className="flex flex-col gap-2">
					{hours.map((hourIso) => (
						<li
							key={hourIso}
							className="border-ops-warning/50 bg-ops-warning-bg flex min-h-12 items-center justify-between gap-3 rounded-lg border px-3 py-1.5"
						>
							<span className="text-ops-warning flex items-center gap-2 text-[14px] font-medium">
								<HugeiconsIcon icon={Alert02Icon} size={16} className="shrink-0" aria-hidden />
								<span>
									Control horario de las{" "}
									<span className="font-mono tabular-nums">{formatTime(hourIso)}</span> sin
									registrar
								</span>
							</span>
							<button
								type="button"
								onClick={() => onComplete(hourIso)}
								className={cn(OUTLINE_BUTTON_CLASS, "bg-card shrink-0")}
							>
								Completar
							</button>
						</li>
					))}
				</ul>
			)}
		</section>
	)
}

function CheckLine({ ok, children }: { ok: boolean; children: React.ReactNode }) {
	return (
		<li className="flex items-start gap-2 text-[14px] leading-snug">
			<HugeiconsIcon
				icon={ok ? CheckmarkCircle02Icon : Alert02Icon}
				size={16}
				className={cn("mt-0.5 shrink-0", ok ? "text-ops-ok" : "text-ops-warning")}
				aria-hidden
			/>
			<span>{children}</span>
		</li>
	)
}

export interface CloseProgressPanelProps {
	progress: CloseProgress
	pumpHoursSaved: boolean
}

export function CloseProgressPanel({ progress, pumpHoursSaved }: CloseProgressPanelProps) {
	const percent = Math.round((progress.savedHours / HOURS_PER_DAY) * 100)
	return (
		<section aria-labelledby="turno-cierre" className={PANEL_CLASS}>
			<header>
				<h2 id="turno-cierre" className={PANEL_TITLE_CLASS}>
					Avance hacia el cierre
				</h2>
				<p className={PANEL_NOTE_CLASS}>
					El informe diario cierra el {formatDay(progress.closeIso)} a las{" "}
					<span className="font-mono tabular-nums">{formatTime(progress.closeIso)}</span>.
				</p>
			</header>

			<div>
				<div
					role="progressbar"
					aria-label="Horas del día operacional registradas"
					aria-valuemin={0}
					aria-valuemax={HOURS_PER_DAY}
					aria-valuenow={progress.savedHours}
					className="bg-muted h-2.5 overflow-hidden rounded-full"
				>
					<div className="bg-primary h-full rounded-full" style={{ width: `${percent}%` }} />
				</div>
				<p className="mt-1.5 text-[14px]">
					<span className="font-mono font-medium tabular-nums">
						{progress.savedHours} de {HOURS_PER_DAY}
					</span>{" "}
					horas registradas
				</p>
			</div>

			<ul className="flex flex-col gap-1.5">
				<CheckLine ok={progress.missingHours.length === 0}>
					{progress.missingHours.length === 0
						? "Sin horas atrasadas"
						: `Falta registrar: ${progress.missingHours.map(formatTime).join(", ")}`}
				</CheckLine>
				<CheckLine ok={progress.openMovements === 0}>
					{progress.openMovements === 0
						? "Sin movimientos abiertos"
						: `${progress.openMovements} ${progress.openMovements === 1 ? "movimiento" : "movimientos"} sin término`}
				</CheckLine>
				<CheckLine ok={pumpHoursSaved}>
					{pumpHoursSaved
						? "Horas de bombas del turno registradas"
						: "Horas de bombas del turno pendientes"}
				</CheckLine>
			</ul>

			<Link href={OPERATOR_REPORT_HREF} className={cn(OUTLINE_BUTTON_CLASS, "self-start")}>
				Ver informe del día
			</Link>
		</section>
	)
}
