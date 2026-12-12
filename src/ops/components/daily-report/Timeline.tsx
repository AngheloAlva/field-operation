"use client"

/**
 * Operational log of the 24 hours. A movement is one entry with its start,
 * end, duration, route and volumes in fields, instead of two free-text lines.
 * Entries can be filtered by category and searched.
 */

import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowDown01Icon, Search01Icon } from "@hugeicons/core-free-icons"
import { useMemo, useState } from "react"

import { StatusIcon, StatusKind } from "@/ops/components/shared/StatusIcon"
import { cn } from "@/ops/lib/cn"
import {
	formatDuration,
	formatM3,
	formatMm,
	formatNumber,
	formatPct,
	formatSigned,
	formatTempF,
	formatTime,
	formatWeekday,
} from "@/ops/lib/daily-report/format"
import {
	REPORT_CATEGORY_LABEL,
	ReportCategory,
	type EntryField,
	type TimelineEntry,
} from "@/ops/lib/daily-report/types"
import { ReportBlock } from "./parts"

/** Lowercase and without accents, so «recepcion» finds «Recepción». */
function normalize(text: string): string {
	return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
}

/** The measured fields of an entry, in reading order. */
export function entryFields(entry: TimelineEntry): EntryField[] {
	const fields: EntryField[] = []
	if (entry.netM3 !== undefined) {
		fields.push({
			label: entry.inProgress ? "Volumen neto al cierre" : "Volumen neto",
			value: formatM3(entry.netM3),
		})
	}
	if (entry.grossM3 !== undefined) {
		fields.push({ label: "Volumen bruto", value: formatM3(entry.grossM3) })
	}
	if (entry.programmedM3 !== undefined && entry.netM3 !== undefined) {
		fields.push({
			label: "Programado",
			value: `${formatM3(entry.programmedM3)} · avance ${formatPct((entry.netM3 / entry.programmedM3) * 100, 0)}`,
		})
	}
	if (entry.originM3 !== undefined) {
		fields.push({ label: "Medición de origen", value: formatM3(entry.originM3) })
	}
	if (entry.diffM3 !== undefined && entry.diffPct !== undefined) {
		fields.push({
			label: "Diferencia origen-destino",
			value: `${formatSigned(entry.diffM3)} m³ (${formatSigned(entry.diffPct, 2)} %)`,
		})
	}
	const single = entry.levels.length === 1
	for (const level of entry.levels) {
		const suffix = single ? "" : ` ${level.tag}`
		fields.push({ label: `Nivel inicial${suffix}`, value: formatMm(level.startMm) })
		fields.push({
			label: entry.inProgress ? `Nivel al cierre${suffix}` : `Nivel final${suffix}`,
			value: formatMm(level.endMm),
		})
	}
	if (entry.netM3 !== undefined && entry.temperatureF !== undefined) {
		fields.push({ label: "Temperatura", value: formatTempF(entry.temperatureF) })
	}
	if (entry.netM3 !== undefined && entry.apiGravity !== undefined) {
		fields.push({ label: "API", value: formatNumber(entry.apiGravity, 1) })
	}
	return [...fields, ...entry.fields]
}

function searchText(entry: TimelineEntry): string {
	return normalize(
		[
			entry.title,
			REPORT_CATEGORY_LABEL[entry.category],
			entry.origin,
			entry.destination,
			...entryFields(entry).flatMap((f) => [f.label, f.value]),
		]
			.filter(Boolean)
			.join(" ")
	)
}

export function filterTimeline(
	entries: readonly TimelineEntry[],
	category: ReportCategory | null,
	query: string
): TimelineEntry[] {
	const needle = normalize(query.trim())
	return entries.filter(
		(entry) =>
			(category === null || entry.category === category) &&
			(needle === "" || searchText(entry).includes(needle))
	)
}

interface TimelineProps {
	entries: readonly TimelineEntry[]
	category: ReportCategory | null
	query: string
	onCategoryChange: (category: ReportCategory | null) => void
	onQueryChange: (query: string) => void
	/** Entry the reader just jumped to from «Requiere atención». */
	highlightedId: string | null
}

/** The one figure worth reading without opening the entry: the volume moved, or its first detail. */
export function mainDatum(entry: TimelineEntry): string | null {
	if (entry.netM3 !== undefined) return `${formatNumber(entry.netM3)} m³`
	return entry.fields[0]?.value ?? null
}

/**
 * One entry, collapsed to a line (time, category, title, main figure) with
 * the detail on opening it. Entries that need attention come open, and so
 * does the one the reader just jumped to.
 */
function EntryRow({ entry, highlighted }: { entry: TimelineEntry; highlighted: boolean }) {
	const [open, setOpen] = useState(entry.flagged)
	const instant = entry.durationMin === null
	const fields = entryFields(entry)
	const datum = mainDatum(entry)
	return (
		<li
			id={`entrada-${entry.id}`}
			className={cn(
				"scroll-mt-20 transition-colors",
				highlighted && "bg-primary/5",
				entry.flagged && "border-l-ops-warning border-l-2"
			)}
		>
			<details
				open={open || highlighted}
				onToggle={(event) => setOpen(event.currentTarget.open)}
				className="group"
			>
				<summary className="hover:bg-muted/50 focus-visible:ring-primary flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
					<span className="w-28 shrink-0 font-mono text-sm font-semibold tabular-nums">
						{formatTime(entry.startedAt)}
						{!instant && (
							<span className="text-muted-foreground font-normal">
								{" – "}
								{entry.endedAt ? formatTime(entry.endedAt) : "en curso"}
							</span>
						)}
					</span>
					<span className="text-muted-foreground shrink-0 rounded-md border px-1.5 py-0.5 text-[13px] font-medium">
						{REPORT_CATEGORY_LABEL[entry.category]}
					</span>
					<span className="min-w-0 flex-1 basis-48 text-sm font-medium sm:truncate">
						{entry.title}
					</span>
					{entry.flagged && (
						<span className="text-ops-warning inline-flex shrink-0 items-center gap-1 text-[13px] font-medium">
							<StatusIcon status={StatusKind.WARNING} size={14} decorative />
							Requiere atención
						</span>
					)}
					{datum && (
						<span className="shrink-0 text-sm font-medium tabular-nums sm:max-w-56 sm:truncate">
							{datum}
						</span>
					)}
					<HugeiconsIcon
						icon={ArrowDown01Icon}
						strokeWidth={1.8}
						aria-hidden
						className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-180"
					/>
				</summary>

				<div className="px-4 pt-1 pb-3 sm:pl-[8.75rem]">
					<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
						{entry.durationMin !== null && (
							<span className="text-muted-foreground tabular-nums">
								{entry.inProgress
									? `${formatDuration(entry.durationMin)} al cierre`
									: formatDuration(entry.durationMin)}
							</span>
						)}
						{entry.inProgress && (
							<span className="bg-primary/10 text-primary rounded-md px-1.5 py-0.5 font-medium">
								En curso al cierre
							</span>
						)}
						{entry.origin && entry.destination && (
							<span className="text-muted-foreground">
								<span className="sr-only">Origen: </span>
								{entry.origin}
								<span aria-hidden> → </span>
								<span className="sr-only">. Destino: </span>
								{entry.destination}
							</span>
						)}
					</div>
					{fields.length > 0 && (
						<dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 md:grid-cols-3 xl:grid-cols-4">
							{fields.map((field) => (
								<div key={field.label} className="min-w-0">
									<dt className="text-muted-foreground text-[13px] leading-tight">{field.label}</dt>
									<dd className="text-[13px] font-medium tabular-nums">{field.value}</dd>
								</div>
							))}
						</dl>
					)}
				</div>
			</details>
		</li>
	)
}

export function Timeline({
	entries,
	category,
	query,
	onCategoryChange,
	onQueryChange,
	highlightedId,
}: TimelineProps) {
	const visible = useMemo(
		() => filterTimeline(entries, category, query),
		[entries, category, query]
	)
	const counts = useMemo(() => {
		const map = new Map<ReportCategory, number>()
		for (const entry of entries) map.set(entry.category, (map.get(entry.category) ?? 0) + 1)
		return map
	}, [entries])

	/** Entries grouped by calendar day: the period always spans two. */
	const days = useMemo(() => {
		const groups: Array<{ day: string; entries: TimelineEntry[] }> = []
		for (const entry of visible) {
			const day = entry.startedAt.slice(0, 10)
			const last = groups.at(-1)
			if (last && last.day === day) last.entries.push(entry)
			else groups.push({ day, entries: [entry] })
		}
		return groups
	}, [visible])

	const chip = (active: boolean) =>
		cn(
			"focus-visible:ring-primary inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:outline-none sm:min-h-9",
			active
				? "border-primary bg-primary/10 text-primary"
				: "text-muted-foreground hover:text-foreground"
		)

	return (
		<ReportBlock
			id="bloque-novedades"
			label="Novedades operacionales"
			sublabel={
				visible.length === entries.length
					? `${entries.length} entradas`
					: `${visible.length} de ${entries.length} entradas`
			}
		>
			<div className="flex flex-col gap-3 border-b px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
				<div
					role="group"
					aria-label="Filtrar por categoría"
					className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0"
				>
					<button
						type="button"
						aria-pressed={category === null}
						onClick={() => onCategoryChange(null)}
						className={chip(category === null)}
					>
						Todas
						<span className="tabular-nums opacity-70">{entries.length}</span>
					</button>
					{Object.values(ReportCategory).map((option) => (
						<button
							key={option}
							type="button"
							aria-pressed={category === option}
							disabled={!counts.has(option)}
							onClick={() => onCategoryChange(category === option ? null : option)}
							className={cn(chip(category === option), "disabled:opacity-40")}
						>
							{REPORT_CATEGORY_LABEL[option]}
							<span className="tabular-nums opacity-70">{counts.get(option) ?? 0}</span>
						</button>
					))}
				</div>
				<label className="relative block shrink-0 lg:w-64">
					<span className="sr-only">Buscar en las novedades</span>
					<HugeiconsIcon
						icon={Search01Icon}
						strokeWidth={1.8}
						className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
					/>
					<input
						type="search"
						value={query}
						onChange={(event) => onQueryChange(event.target.value)}
						placeholder="Buscar estanque, cargador, equipo…"
						className="bg-background focus-visible:ring-primary h-11 w-full rounded-lg border pr-3 pl-9 text-sm focus-visible:ring-2 focus-visible:outline-none sm:h-9"
					/>
				</label>
			</div>

			{visible.length === 0 ? (
				<p className="text-muted-foreground px-4 py-8 text-center text-sm">
					Ninguna novedad coincide con el filtro.{" "}
					<button
						type="button"
						className="text-primary font-medium underline-offset-2 hover:underline"
						onClick={() => {
							onCategoryChange(null)
							onQueryChange("")
						}}
					>
						Ver todas
					</button>
				</p>
			) : (
				days.map((group) => (
					<div key={group.day}>
						<h3 className="bg-muted/40 text-muted-foreground border-b px-4 py-1.5 text-[13px] font-medium tracking-wide uppercase not-first:border-t">
							{formatWeekday(group.day)}
						</h3>
						<ol className="divide-y">
							{group.entries.map((entry) => (
								<EntryRow
									key={entry.id}
									entry={entry}
									highlighted={highlightedId === `entrada-${entry.id}`}
								/>
							))}
						</ol>
					</div>
				))
			)}
		</ReportBlock>
	)
}
