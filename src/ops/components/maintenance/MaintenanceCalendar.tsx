"use client"

/**
 * MaintenanceCalendar — in-house month grid (Monday–Sunday, es-CL).
 *
 * Month navigation via maintenanceStore.prevMonth / nextMonth; tasks placed
 * from bucketTasksByMonth. Clicking a task selects its equipment in
 * selectionStore. Task status is computed against the demo date (`now`).
 * Below `sm` the grid shows status icons only and an agenda list below it
 * carries the task names (the cells are too narrow for text).
 */

import { useMemo } from "react"
import type { PipelineWorld } from "@/ops/lib/domain"
import { bucketTasksByMonth, TaskStatus } from "@/ops/lib/maintenance/selectors"
import type { CalendarBucket } from "@/ops/lib/maintenance/selectors"
import { useMaintenanceStore } from "@/ops/store/maintenanceStore"
import { useSelectionStore, EntityType } from "@/ops/store/selectionStore"
import { MaintenanceFrequency } from "@/ops/lib/domain"
import { StatusIcon, StatusKind } from "@/ops/components/shared/StatusIcon"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { cn } from "@/ops/lib/cn"
import { monthLabel } from "./labels"

const DAY_HEADERS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]

interface DayCell {
	/** Day of month, or null for padding cells. */
	day: number | null
}

/** Build a 7-column month grid (Monday first). `month` is 1-based. */
function buildMonthGrid(year: number, month: number): DayCell[] {
	const startOffset = (new Date(year, month - 1, 1).getDay() + 6) % 7
	const daysInMonth = new Date(year, month, 0).getDate()

	const cells: DayCell[] = []
	for (let i = 0; i < startOffset; i++) cells.push({ day: null })
	for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d })
	while (cells.length % 7 !== 0) cells.push({ day: null })
	return cells
}

interface BucketDescription {
	status: StatusKind
	/** Tailwind color override for the icon (completed tasks read as muted). */
	iconClass?: string
	title: string
}

function describeBucket(bucket: CalendarBucket): BucketDescription {
	if (bucket.isCompleted) {
		return {
			status: StatusKind.OK,
			iconClass: "text-muted-foreground",
			title: `${bucket.taskName} (completada)`,
		}
	}
	if (bucket.taskStatus === TaskStatus.OVERDUE) {
		return { status: StatusKind.CRITICAL, title: `${bucket.taskName} — vencida` }
	}
	if (bucket.frequency === MaintenanceFrequency.BY_HOURS) {
		return { status: StatusKind.IN_PROGRESS, title: `${bucket.taskName} — por horas` }
	}
	return {
		status: bucket.taskStatus === TaskStatus.UPCOMING ? StatusKind.WARNING : StatusKind.OK,
		title: `${bucket.taskName} — ${bucket.taskStatus === TaskStatus.UPCOMING ? "próxima" : "al día"}`,
	}
}

interface TaskDotProps {
	bucket: CalendarBucket
	onClickTask: (bucket: CalendarBucket) => void
	/** Hide the name below `sm` (icon only). */
	compact?: boolean
}

function TaskDot({ bucket, onClickTask, compact = false }: TaskDotProps) {
	const { status, iconClass, title } = describeBucket(bucket)
	const canClick = !!bucket.equipmentId

	return (
		<button
			type="button"
			onClick={() => canClick && onClickTask(bucket)}
			disabled={!canClick}
			title={title}
			aria-label={title}
			className={cn(
				"focus-visible:ring-primary flex w-full items-center gap-1 rounded px-0.5 py-0.5 text-left focus-visible:ring-2 focus-visible:outline-none max-sm:pointer-events-none",
				"text-foreground text-[11px] leading-tight",
				canClick ? "hover:bg-muted cursor-pointer" : "cursor-default"
			)}
		>
			<StatusIcon status={status} size={12} className={iconClass} decorative />
			<span
				className={cn(
					"truncate",
					compact && "hidden sm:inline",
					bucket.isCompleted && "text-muted-foreground line-through"
				)}
			>
				{bucket.taskName}
			</span>
		</button>
	)
}

interface MaintenanceCalendarProps {
	world: PipelineWorld
	/** Reference date (ISO YYYY-MM-DD): the demo date, not the real clock. */
	now: string
}

export function MaintenanceCalendar({ world, now }: MaintenanceCalendarProps) {
	const calendarYear = useMaintenanceStore((s) => s.calendarYear)
	const calendarMonth = useMaintenanceStore((s) => s.calendarMonth)
	const prevMonth = useMaintenanceStore((s) => s.prevMonth)
	const nextMonth = useMaintenanceStore((s) => s.nextMonth)
	const overrides = useMaintenanceStore((s) => s.overrides)

	const selectEntity = useSelectionStore((s) => s.selectEntity)

	const gridCells = useMemo(
		() => buildMonthGrid(calendarYear, calendarMonth),
		[calendarYear, calendarMonth]
	)

	const buckets = useMemo(
		() => bucketTasksByMonth(world, calendarYear, calendarMonth, overrides, now),
		[world, calendarYear, calendarMonth, overrides, now]
	)

	const bucketsByDay = useMemo(() => {
		const map = new Map<number, CalendarBucket[]>()
		for (const b of buckets) {
			const list = map.get(b.day) ?? []
			list.push(b)
			map.set(b.day, list)
		}
		return map
	}, [buckets])

	const agenda = useMemo(() => [...buckets].sort((a, b) => a.day - b.day), [buckets])

	function handleTaskClick(bucket: CalendarBucket) {
		if (bucket.equipmentId) selectEntity(bucket.equipmentId, EntityType.EQUIPMENT)
	}

	const label = monthLabel(calendarYear, calendarMonth)

	const weeks: DayCell[][] = []
	for (let i = 0; i < gridCells.length; i += 7) weeks.push(gridCells.slice(i, i + 7))

	return (
		<InstrumentBezel label="Calendario" sublabel={label}>
			<div className="flex flex-col">
				<div className="flex items-center justify-between border-b px-2 py-1 sm:px-4">
					<button
						type="button"
						onClick={prevMonth}
						aria-label="Mes anterior"
						className="text-muted-foreground hover:text-foreground focus-visible:ring-primary min-h-11 rounded-md px-3 text-[12px] font-medium tracking-wide uppercase focus-visible:ring-2 focus-visible:outline-none"
					>
						‹ Anterior
					</button>
					<h2 className="text-foreground text-[13px] font-semibold tracking-wide capitalize tabular-nums">
						{label}
					</h2>
					<button
						type="button"
						onClick={nextMonth}
						aria-label="Mes siguiente"
						className="text-muted-foreground hover:text-foreground focus-visible:ring-primary min-h-11 rounded-md px-3 text-[12px] font-medium tracking-wide uppercase focus-visible:ring-2 focus-visible:outline-none"
					>
						Siguiente ›
					</button>
				</div>

				<div className="grid grid-cols-7 border-b">
					{DAY_HEADERS.map((d) => (
						<div
							key={d}
							className="text-muted-foreground px-1 py-1.5 text-center text-[11px] font-medium tracking-wide uppercase"
						>
							{d}
						</div>
					))}
				</div>

				<div>
					{weeks.map((week, wIdx) => (
						<div key={wIdx} className="grid grid-cols-7 border-b last:border-b-0">
							{week.map((cell, cIdx) => {
								const dayBuckets = cell.day ? (bucketsByDay.get(cell.day) ?? []) : []
								return (
									<div
										key={cIdx}
										className={cn(
											"min-h-14 min-w-0 border-r p-1 last:border-r-0 sm:min-h-[72px]",
											cell.day === null && "bg-muted/30"
										)}
									>
										{cell.day !== null && (
											<>
												<div className="text-muted-foreground mb-1 text-right font-mono text-[11px] font-medium tabular-nums">
													{cell.day}
												</div>
												<div className="flex flex-col gap-0.5 overflow-hidden max-sm:flex-row max-sm:flex-wrap">
													{dayBuckets.map((b) => (
														<TaskDot
															key={`${b.planId}:${b.taskId}`}
															bucket={b}
															onClickTask={handleTaskClick}
															compact
														/>
													))}
												</div>
											</>
										)}
									</div>
								)
							})}
						</div>
					))}
				</div>

				{buckets.length === 0 && (
					<div className="flex items-center justify-center border-t py-6">
						<p className="text-muted-foreground text-[12px] tracking-wide uppercase">
							Sin tareas en este período.
						</p>
					</div>
				)}

				{agenda.length > 0 && (
					<ul className="divide-y border-t sm:hidden" aria-label={`Tareas de ${label}`}>
						{agenda.map((b) => {
							const { status, iconClass, title } = describeBucket(b)
							return (
								<li key={`${b.planId}:${b.taskId}`}>
									<button
										type="button"
										onClick={() => handleTaskClick(b)}
										disabled={!b.equipmentId}
										className="focus-visible:ring-primary flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left text-[13px] focus-visible:ring-2 focus-visible:outline-none"
									>
										<span className="text-muted-foreground w-6 shrink-0 text-right font-mono tabular-nums">
											{b.day}
										</span>
										<StatusIcon status={status} size={12} className={iconClass} decorative />
										<span
											className={cn(
												"min-w-0",
												b.isCompleted && "text-muted-foreground line-through"
											)}
										>
											{title}
										</span>
									</button>
								</li>
							)
						})}
					</ul>
				)}
			</div>
		</InstrumentBezel>
	)
}
