"use client"

import { Route01Icon } from "@hugeicons/core-free-icons"
import Link from "next/link"
import { useMemo } from "react"

import { ElevationProfile, type ProfileMark } from "@/components/elevation-profile"
import { PlaceholderPage } from "@/components/placeholder-page"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DuplicatePhotoEvidence } from "@/components/executions/duplicate-photo-evidence"
import { ExecutionTimeline } from "@/components/executions/execution-timeline"
import { ExecutionTraceMap } from "@/components/executions/execution-trace-map"
import { ConvertFindingDialog } from "@/components/work-requests/convert-finding-dialog"
import { WorkOrderLink } from "@/components/work-requests/work-order-link"
import { WorkRequestStatusBadge } from "@/components/work-requests/work-requests-table"
import { cn } from "@/lib/utils"
import { explainFlag } from "@/lib/domain/explain"
import { haversineMeters } from "@/lib/domain/geo"
import { kpFromCheckpointCode } from "@/lib/domain/profile"
import type { ExecutionStatus } from "@/lib/domain/types"
import {
	EXECUTION_STATUS_LABEL,
	FINDING_STATUS_LABEL,
	formatDistance,
	formatLongDate,
	formatMinutes,
	formatTime,
	SEVERITY_LABEL,
} from "@/lib/labels"
import { useAppStore } from "@/lib/store"
import {
	selectDuplicatePhotoEvidence,
	selectExecutionDetail,
	selectExecutionTrace,
	selectRouteStopsWithCheckpoints,
} from "@/lib/store/selectors"

const STATUS_VARIANT: Record<ExecutionStatus, "default" | "secondary" | "destructive" | "outline"> =
	{
		IN_PROGRESS: "default",
		COMPLETED: "secondary",
		EXPIRED: "destructive",
		ABANDONED: "outline",
	}

function Stat({
	label,
	value,
	valueClassName,
}: {
	label: string
	value: string
	valueClassName?: string
}) {
	return (
		<div className="flex flex-col gap-1 px-4 py-3">
			<span className="text-muted-foreground text-[13px] font-medium tracking-wide uppercase">
				{label}
			</span>
			<span className={cn("text-lg leading-none font-semibold tabular-nums", valueClassName)}>
				{value}
			</span>
		</div>
	)
}

function scoreClassName(score: number | null): string {
	if (score === null) return ""
	if (score >= 90) return "text-emerald-600 dark:text-emerald-400"
	if (score >= 60) return "text-amber-600 dark:text-amber-400"
	return "text-red-600 dark:text-red-400"
}

/** Detail of one execution (§6.2): header, trace map, timeline and flags. */
export function ExecutionDetail({ executionId }: { executionId: string }) {
	const detail = useAppStore((s) => selectExecutionDetail(s, executionId))
	const trace = useAppStore((s) => selectExecutionTrace(s, executionId))
	const workRequests = useAppStore((s) => s.workRequests)
	const stopsByRoute = useAppStore(selectRouteStopsWithCheckpoints)
	const duplicatePhotos = useAppStore((s) => selectDuplicatePhotoEvidence(s, executionId))

	/**
	 * Route stretch and marks for the elevation profile (§8.4): every planned
	 * stop at its KP, colored by the verdict of its check-in; stops without a
	 * record keep the hollow-red code of the maps. Null when the route has no
	 * KP extent (equipment rounds at a single site).
	 */
	const profile = useMemo(() => {
		if (!detail) return null
		const visitByStopId = new Map(detail.checkIns.map((c) => [c.checkIn.routeStopId, c]))
		const marks: ProfileMark[] = []
		for (const { stop, checkpoint } of stopsByRoute.get(detail.execution.routeId) ?? []) {
			const kp = kpFromCheckpointCode(checkpoint.code)
			if (kp === null) continue
			const visit = visitByStopId.get(stop.id) ?? null
			marks.push({
				kp,
				label: checkpoint.label,
				verdict: visit?.checkIn.verdict ?? null,
				missed: visit === null,
			})
		}
		if (marks.length < 2) return null
		const kps = marks.map((m) => m.kp)
		const fromKp = Math.min(...kps)
		const toKp = Math.max(...kps)
		if (toKp - fromKp < 2) return null
		return { fromKp, toKp, marks }
	}, [detail, stopsByRoute])

	if (!detail) {
		return (
			<PlaceholderPage
				title="Ejecución no encontrada"
				description="El identificador no corresponde a ninguna ronda registrada. Vuelva al listado de ejecuciones para elegir una."
				icon={Route01Icon}
			/>
		)
	}

	const { execution, route, person, checkIns, flags, findings } = detail

	const okCount = checkIns.filter((c) => c.checkIn.verdict === "VERIFIED").length
	const flaggedCount = checkIns.length - okCount
	const durationMin = execution.finishedAt
		? (Date.parse(execution.finishedAt) - Date.parse(execution.startedAt)) / 60_000
		: null
	const traveledM = (trace?.points ?? []).reduce((sum, point, i, points) => {
		if (i === 0) return 0
		return sum + haversineMeters(points[i - 1], point)
	}, 0)

	return (
		<div className="gap-page flex flex-1 flex-col p-4">
			<header className="flex flex-wrap items-start justify-between gap-2 px-1">
				<div>
					<p className="text-muted-foreground text-xs">
						<Link
							href="/ejecuciones"
							className="hover:text-foreground underline underline-offset-4"
						>
							Ejecuciones
						</Link>{" "}
						/ {execution.id}
					</p>
					<h1 className="mt-1 flex flex-wrap items-center gap-2 text-base font-semibold">
						{route?.name ?? "Ruta desconocida"}
						<Badge variant={STATUS_VARIANT[execution.status]}>
							{EXECUTION_STATUS_LABEL[execution.status]}
						</Badge>
					</h1>
					<p className="text-muted-foreground text-xs">
						{person?.name ?? "Responsable desconocido"} · {formatLongDate(execution.startedAt)} ·{" "}
						{formatTime(execution.startedAt)}
						{execution.finishedAt ? ` – ${formatTime(execution.finishedAt)}` : " (en curso)"}
					</p>
				</div>
			</header>

			<section
				aria-label="Indicadores de la ejecución"
				className="bg-card grid grid-cols-2 divide-y rounded-xl border sm:grid-cols-3 sm:divide-x md:divide-y-0 xl:grid-cols-5"
			>
				<Stat
					label="Integridad"
					value={execution.integrityScore !== null ? `${execution.integrityScore}/100` : "—"}
					valueClassName={scoreClassName(execution.integrityScore)}
				/>
				<Stat
					label="Duración"
					value={durationMin !== null ? formatMinutes(durationMin) : "—"}
					valueClassName={
						durationMin !== null && route && durationMin < 0.5 * route.expectedMinutes
							? "text-red-600 dark:text-red-400"
							: undefined
					}
				/>
				<Stat label="Check-ins verificados" value={`${okCount} de ${checkIns.length}`} />
				<Stat
					label="Con observación"
					value={String(flaggedCount)}
					valueClassName={flaggedCount > 0 ? "text-amber-600 dark:text-amber-400" : undefined}
				/>
				<Stat
					label="Distancia registrada"
					value={traveledM > 0 ? formatDistance(traveledM) : "—"}
				/>
			</section>

			<div className="gap-y-page grid gap-x-4 lg:grid-cols-[minmax(0,1fr)_400px]">
				<div className="gap-page flex min-w-0 flex-col">
					<ExecutionTraceMap detail={detail} className="h-[380px] lg:h-[440px]" />

					{profile && (
						<Card className="gap-0 py-0">
							<CardHeader className="border-b py-4 [.border-b]:pb-4">
								<CardTitle className="text-sm">Perfil de elevación</CardTitle>
								<CardDescription className="text-xs">
									Cada parada sobre el terreno del corredor, coloreada por el veredicto de su
									check-in — lo que un mapa visto desde arriba no puede mostrar
								</CardDescription>
							</CardHeader>
							<CardContent className="px-3 pt-4 pb-3">
								<ElevationProfile
									fromKp={profile.fromKp}
									toKp={profile.toKp}
									marks={profile.marks}
								/>
							</CardContent>
						</Card>
					)}

					{flags.length > 0 && (
						<Card className="gap-0 py-0">
							<CardHeader className="border-b py-4 [.border-b]:pb-4">
								<CardTitle className="text-sm">Banderas de integridad</CardTitle>
								<CardDescription className="text-xs">
									{flags.length === 1
										? "1 señal detectada por el motor de verificación"
										: `${flags.length} señales detectadas por el motor de verificación`}
								</CardDescription>
							</CardHeader>
							<CardContent className="divide-y p-0">
								{flags.map((flag) => {
									const { title, explanation, evidence } = explainFlag(flag)
									return (
										<article key={flag.id} className="px-4 py-3">
											<h3 className="text-sm font-medium text-red-700 dark:text-red-400">
												{title}
											</h3>
											<p className="mt-0.5 text-sm">{explanation}</p>
											<p className="text-muted-foreground mt-1 text-xs">Evidencia: {evidence}</p>
											{flag.type === "DUPLICATE_PHOTO" &&
												duplicatePhotos.map((pair) => (
													<DuplicatePhotoEvidence key={pair.hash} pair={pair} />
												))}
										</article>
									)
								})}
							</CardContent>
						</Card>
					)}

					{findings.length > 0 && (
						<Card className="gap-0 py-0">
							<CardHeader className="border-b py-4 [.border-b]:pb-4">
								<CardTitle className="text-sm">Hallazgos levantados</CardTitle>
								<CardDescription className="text-xs">
									Novedades operativas reportadas durante la ronda. Un hallazgo no termina en un
									reporte: se convierte en solicitud de trabajo.
								</CardDescription>
							</CardHeader>
							<CardContent className="divide-y p-0">
								{findings.map((finding) => {
									const workRequest = finding.workRequestId
										? (workRequests.find((wr) => wr.id === finding.workRequestId) ?? null)
										: null
									return (
										<article key={finding.id} className="px-4 py-3">
											<div className="flex flex-wrap items-start justify-between gap-2">
												<div className="min-w-0">
													<h3 className="flex flex-wrap items-center gap-2 text-sm font-medium">
														{finding.title}
														<Badge
															variant={
																finding.severity === "CRITICAL" || finding.severity === "HIGH"
																	? "destructive"
																	: "outline"
															}
														>
															Severidad {SEVERITY_LABEL[finding.severity].toLowerCase()}
														</Badge>
													</h3>
													<p className="text-muted-foreground mt-0.5 text-sm">
														{finding.description}
													</p>
												</div>
												<div className="shrink-0">
													{finding.status === "OPEN" ? (
														<ConvertFindingDialog finding={finding} />
													) : workRequest ? (
														<div className="flex flex-col items-end gap-1">
															<Link
																href="/solicitudes"
																className="flex flex-col items-end gap-1"
																aria-label={`Ver solicitud ${workRequest.code}`}
															>
																<WorkRequestStatusBadge status={workRequest.status} />
																<span className="text-muted-foreground font-mono text-xs underline underline-offset-4">
																	{workRequest.code}
																</span>
															</Link>
															<WorkOrderLink workRequestId={workRequest.id} />
														</div>
													) : (
														<Badge variant="outline">{FINDING_STATUS_LABEL[finding.status]}</Badge>
													)}
												</div>
											</div>
										</article>
									)
								})}
							</CardContent>
						</Card>
					)}
				</div>

				<ExecutionTimeline detail={detail} className="self-start" />
			</div>
		</div>
	)
}
