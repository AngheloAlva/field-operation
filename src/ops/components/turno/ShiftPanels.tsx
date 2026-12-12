"use client"

/**
 * The three read-only blocks of the shift screen: what is due this hour, the
 * hours left without a row, and how far the day is from its 07:00 close.
 * Presentational: ShiftScreen derives the data and owns the actions.
 */

import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import {
	Alert02Icon,
	ArrowRight01Icon,
	CheckmarkCircle02Icon,
	Clock01Icon,
} from "@hugeicons/core-free-icons"
import { formatDay, formatTime } from "@/lib/labels"
import { cn } from "@/ops/lib/cn"
import { HOURS_PER_DAY } from "@/ops/lib/turno/hourly"
import { SHIFT_TASK_STATUS_LABEL, ShiftTaskStatus } from "@/ops/lib/turno/tasks"
import type { CloseProgress, ShiftTask, ShiftTaskId } from "@/ops/lib/turno/tasks"
import { OPERATOR_REPORT_HREF } from "@/ops/store/dailyReportStore"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { LINK_CLASS, PANEL_BODY_CLASS, PANEL_NOTE_CLASS, TONAL_BUTTON_CLASS } from "./turnoKit"

const STATUS_TONE: Record<ShiftTaskStatus, string> = {
	pending: "bg-muted text-foreground",
	saved: "bg-ops-ok-bg text-ops-ok",
	late: "bg-ops-warning-bg text-ops-warning",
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
				"inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-medium",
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
		<section aria-label="Qué toca ahora" className="min-w-0">
			<InstrumentBezel label="Qué toca ahora" sublabel={`Hora en curso ${formatTime(hourIso)}`}>
				<ul className="divide-y">
					{tasks.map((task) => (
						<li key={task.id}>
							<button
								type="button"
								onClick={() => onOpen(task.id)}
								className="hover:bg-muted/50 focus-visible:ring-primary/40 flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
							>
								<span className="min-w-0">
									<span className="block text-[15px] font-medium">{task.title}</span>
									<span className={cn(PANEL_NOTE_CLASS, "block")}>{task.detail}</span>
								</span>
								<span className="flex shrink-0 items-center gap-2">
									<TaskStatusPill status={task.status} />
									<HugeiconsIcon
										icon={ArrowRight01Icon}
										size={16}
										className="text-muted-foreground"
										aria-hidden
									/>
								</span>
							</button>
						</li>
					))}
				</ul>
			</InstrumentBezel>
		</section>
	)
}

export interface OverduePanelProps {
	hours: readonly string[]
	onComplete: (hourIso: string) => void
}

export function OverduePanel({ hours, onComplete }: OverduePanelProps) {
	return (
		<section aria-label="Horas atrasadas" className="min-w-0">
			<InstrumentBezel
				label="Horas atrasadas"
				sublabel={hours.length === 0 ? "Al día" : `${hours.length} sin registrar`}
				className="h-full"
			>
				{hours.length === 0 ? (
					<p className={cn(PANEL_NOTE_CLASS, "flex items-center gap-2 p-4")}>
						<HugeiconsIcon
							icon={CheckmarkCircle02Icon}
							size={16}
							className="text-ops-ok shrink-0"
							aria-hidden
						/>
						Todas las horas transcurridas están registradas.
					</p>
				) : (
					<ul className="divide-y">
						{hours.map((hourIso) => (
							<li
								key={hourIso}
								className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5"
							>
								<span className="text-ops-warning flex items-center gap-2 text-[14px] font-medium">
									<HugeiconsIcon icon={Alert02Icon} size={16} className="shrink-0" aria-hidden />
									<span>
										Control horario de las{" "}
										<span className="font-mono tabular-nums">{formatTime(hourIso)}</span>
									</span>
								</span>
								<button
									type="button"
									onClick={() => onComplete(hourIso)}
									className={TONAL_BUTTON_CLASS}
								>
									Completar
								</button>
							</li>
						))}
					</ul>
				)}
			</InstrumentBezel>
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
		<section aria-label="Avance hacia el cierre" className="min-w-0">
			<InstrumentBezel
				label="Avance hacia el cierre"
				sublabel={`Cierra el ${formatDay(progress.closeIso)} a las ${formatTime(progress.closeIso)}`}
				className="h-full"
			>
				<div className={PANEL_BODY_CLASS}>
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

					<Link href={OPERATOR_REPORT_HREF} className={cn(LINK_CLASS, "self-start")}>
						Ver informe del día
						<HugeiconsIcon icon={ArrowRight01Icon} size={15} aria-hidden />
					</Link>
				</div>
			</InstrumentBezel>
		</section>
	)
}
