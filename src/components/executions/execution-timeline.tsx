"use client"

import { useMemo } from "react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { VerdictBadge, VERDICT_COLOR } from "@/components/executions/verdict-badge"
import { cn } from "@/lib/utils"
import type { Checkpoint, FormItem, Response } from "@/lib/domain/types"
import { formatTime } from "@/lib/labels"
import { resolvePhotoUrl } from "@/lib/seed/photos"
import { useAppStore } from "@/lib/store"
import { StationEquipmentLink } from "@/ops/components/equipment/StationEquipmentLink"
import {
	selectFormItemById,
	selectRouteStopsWithCheckpoints,
	type CheckInDetail,
	type ExecutionDetail,
} from "@/lib/store/selectors"

/** Sync delays above this are shown as deferred (normal upload is seconds). */
const DEFERRED_SYNC_MS = 60_000

function formatResponseValue(item: FormItem, response: Response): string {
	if (item.type === "BOOLEAN") return response.value === "true" ? "Sí" : "No"
	if (item.type === "PHOTO") return ""
	return response.value || "—"
}

function ResponseList({ entry, formName }: { entry: CheckInDetail; formName: string | null }) {
	const formItemById = useAppStore(selectFormItemById)
	if (entry.responses.length === 0) return null

	const rows = entry.responses
		.map((response) => ({ response, item: formItemById.get(response.formItemId) ?? null }))
		.filter((r): r is { response: Response; item: FormItem } => r.item !== null)
		.sort((a, b) => a.item.order - b.item.order)

	return (
		<details className="group mt-2">
			<summary className="text-muted-foreground hover:text-foreground cursor-pointer list-none text-xs font-medium select-none">
				<span className="group-open:hidden">
					Ver checklist{formName ? ` · ${formName}` : ""} ({rows.length})
				</span>
				<span className="hidden group-open:inline">
					Ocultar checklist{formName ? ` · ${formName}` : ""}
				</span>
			</summary>
			<dl className="mt-2 space-y-1.5 border-l pl-3">
				{rows.map(({ response, item }) => (
					<div key={response.id} className="text-xs">
						<dt className="text-muted-foreground">{item.label}</dt>
						<dd className="font-medium">
							{item.type === "PHOTO" ? (
								<span className="mt-1 flex gap-1.5">
									{response.photoUrls.map((url) => (
										// eslint-disable-next-line @next/next/no-img-element
										<img
											key={url}
											src={resolvePhotoUrl(url)}
											alt={`Fotografía · ${item.label}`}
											className="h-14 w-auto rounded border"
										/>
									))}
								</span>
							) : (
								formatResponseValue(item, response)
							)}
						</dd>
					</div>
				))}
			</dl>
		</details>
	)
}

function SyncNote({ scannedAt, syncedAt }: { scannedAt: string; syncedAt: string | null }) {
	if (syncedAt === null) {
		return <p className="text-muted-foreground text-xs">Pendiente de sincronización</p>
	}
	const lagMs = Date.parse(syncedAt) - Date.parse(scannedAt)
	if (lagMs < DEFERRED_SYNC_MS) return null
	const lagMin = Math.round(lagMs / 60_000)
	return (
		<p className="text-xs text-sky-700 dark:text-sky-400">
			Sincronización diferida: capturado sin señal y subido {lagMin} min después (
			{formatTime(syncedAt)})
		</p>
	)
}

interface TimelineEntry {
	key: string
	order: number
	label: string
	checkpoint: Checkpoint
	visit: CheckInDetail | null
	formName: string | null
}

/**
 * Vertical timeline (§6.2): every planned stop in route order with its scan
 * time, verdict, distance to the point, GPS accuracy, deferred-sync note and
 * checklist responses; unvisited stops appear as explicit gaps.
 */
export function ExecutionTimeline({
	detail,
	className,
}: {
	detail: ExecutionDetail
	className?: string
}) {
	const stopsByRoute = useAppStore(selectRouteStopsWithCheckpoints)
	const forms = useAppStore((s) => s.forms)

	const entries = useMemo<TimelineEntry[]>(() => {
		const formNameById = new Map(forms.map((f) => [f.id, f.name]))
		const visitByStopId = new Map(detail.checkIns.map((c) => [c.checkIn.routeStopId, c]))
		return (stopsByRoute.get(detail.execution.routeId) ?? []).map(({ stop, checkpoint }) => ({
			key: stop.id,
			order: stop.order,
			label: checkpoint.label,
			checkpoint,
			visit: visitByStopId.get(stop.id) ?? null,
			formName: stop.formId ? (formNameById.get(stop.formId) ?? null) : null,
		}))
	}, [stopsByRoute, forms, detail])

	const visitedCount = entries.filter((e) => e.visit !== null).length

	return (
		<Card className={cn("gap-0 py-0", className)}>
			<CardHeader className="border-b py-4 [.border-b]:pb-4">
				<CardTitle className="text-sm">Línea de tiempo</CardTitle>
				<CardDescription className="text-xs">
					{visitedCount} de {entries.length} paradas registradas, en el orden planificado de la ruta
				</CardDescription>
			</CardHeader>
			<CardContent className="p-4">
				<ol className="relative space-y-5 border-l pl-5">
					{entries.map((entry) => (
						<li key={entry.key} className="relative">
							<span
								aria-hidden
								className={cn(
									"absolute top-1 -left-[26px] block size-2.5 rounded-full border-2",
									entry.visit ? "border-transparent" : "border-dashed border-red-600 bg-transparent"
								)}
								style={
									entry.visit
										? { backgroundColor: VERDICT_COLOR[entry.visit.checkIn.verdict] }
										: undefined
								}
							/>
							<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
								<span className="text-muted-foreground text-xs tabular-nums">
									{entry.visit ? formatTime(entry.visit.checkIn.scannedAt) : "——:——"}
								</span>
								<span className="text-sm font-medium">{entry.label}</span>
								{entry.visit ? (
									<VerdictBadge verdict={entry.visit.checkIn.verdict} />
								) : (
									<span className="rounded-full border border-dashed border-red-600/60 px-2 py-0.5 text-[11px] text-red-700 dark:text-red-400">
										Sin registro
									</span>
								)}
							</div>
							<StationEquipmentLink checkpoint={entry.checkpoint} />

							{entry.visit ? (
								<div className="mt-1 space-y-0.5">
									<p className="text-muted-foreground text-xs">
										Parada {entry.order} · {entry.visit.checkIn.method}
										{entry.visit.checkIn.distanceM !== null &&
											` · a ${Math.round(entry.visit.checkIn.distanceM)} m del punto`}
										{entry.visit.checkIn.accuracyM !== null &&
											` · precisión ±${Math.round(entry.visit.checkIn.accuracyM)} m`}
									</p>
									{entry.visit.checkIn.overrideReason && (
										<p className="text-xs text-amber-700 dark:text-amber-400">
											Registro manual: {entry.visit.checkIn.overrideReason}
										</p>
									)}
									<SyncNote
										scannedAt={entry.visit.checkIn.scannedAt}
										syncedAt={entry.visit.checkIn.syncedAt}
									/>
									<ResponseList entry={entry.visit} formName={entry.formName} />
								</div>
							) : (
								<p className="text-muted-foreground mt-1 text-xs">
									Parada {entry.order} planificada; no existe ningún registro en este punto.
								</p>
							)}
						</li>
					))}
				</ol>
			</CardContent>
		</Card>
	)
}
