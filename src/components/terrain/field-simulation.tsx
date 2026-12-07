"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import {
	CellularNetworkOfflineIcon,
	CheckmarkCircle02Icon,
	CloudUploadIcon,
	FastForwardIcon,
	Flag02Icon,
	NfcIcon,
	QrCodeScanIcon,
	Refresh01Icon,
} from "@hugeicons/core-free-icons"
import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { VerdictBadge } from "@/components/executions/verdict-badge"
import { CathodicAttentionBadge } from "@/components/terrain/cathodic-attention-badge"
import { ChecklistForm } from "@/components/terrain/checklist-form"
import { PhoneFrame } from "@/components/terrain/phone-frame"
import { SimMap } from "@/components/terrain/sim-map"
import { cn } from "@/lib/utils"
import { formatLongDate, formatMinutes, formatTime } from "@/lib/labels"
import { photoPlaceholder } from "@/lib/seed/photos"
import { DEMO_TODAY } from "@/lib/seed/random"
import {
	selectPendingSyncCount,
	selectSimIntegrity,
	selectSimOnline,
	SIGNAL_RECOVERY_KP,
	SIM_AGENT,
	SIM_ROUTE,
	SIM_SCHEDULE,
	SIM_STOPS,
	simMinutesToIso,
	useSimulationStore,
} from "@/lib/store/simulation"

/** Sync delays above this read as deferred (immediate upload is seconds). */
const DEFERRED_SYNC_MS = 60_000

const FIRST_ONLINE_INDEX = SIM_STOPS.findIndex((s) => s.online)

// ─── Connectivity banners inside the phone ───────────────────────────────────

function ConnectivityBanner() {
	const phase = useSimulationStore((s) => s.phase)
	const stopIndex = useSimulationStore((s) => s.stopIndex)
	const online = useSimulationStore(selectSimOnline)
	const pending = useSimulationStore(selectPendingSyncCount)
	const checkIns = useSimulationStore((s) => s.checkIns)

	if (phase === "briefing" || phase === "summary") return null

	if (!online) {
		return (
			<div className="mx-4 mb-3 flex items-center gap-2 rounded-lg border border-amber-600/30 bg-amber-600/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-400">
				<HugeiconsIcon
					icon={CellularNetworkOfflineIcon}
					className="size-4 shrink-0"
					strokeWidth={2}
				/>
				<span>
					Sin cobertura: los registros se guardan en el dispositivo
					{pending > 0 && (
						<>
							{" "}
							· <strong>{pending} en cola</strong>
						</>
					)}
				</span>
			</div>
		)
	}

	const deferredJustSynced =
		stopIndex === FIRST_ONLINE_INDEX &&
		checkIns.some(
			(c) =>
				c.syncedAt !== null && Date.parse(c.syncedAt) - Date.parse(c.scannedAt) > DEFERRED_SYNC_MS
		)
	if (deferredJustSynced) {
		return (
			<div className="mx-4 mb-3 flex items-center gap-2 rounded-lg border border-sky-600/30 bg-sky-600/10 px-3 py-2 text-xs text-sky-800 dark:text-sky-400">
				<HugeiconsIcon icon={CloudUploadIcon} className="size-4 shrink-0" strokeWidth={2} />
				<span>
					Señal recuperada: la cola se sincronizó. Cada registro conserva su hora de captura
					original.
				</span>
			</div>
		)
	}
	return null
}

// ─── Phone screens ───────────────────────────────────────────────────────────

function BriefingScreen() {
	const start = useSimulationStore((s) => s.start)
	const offlineStops = SIM_STOPS.filter((s) => !s.online).length

	return (
		<div className="flex flex-1 flex-col gap-3 px-4 pb-4">
			<div>
				<p className="text-muted-foreground text-xs">{formatLongDate(DEMO_TODAY)}</p>
				<h2 className="text-base font-semibold">Hola, {SIM_AGENT.name.split(" ")[0]}</h2>
			</div>

			<SimMap className="h-36" />

			<div className="rounded-xl border p-3">
				<p className="text-sm font-semibold">{SIM_ROUTE?.name ?? "Ronda asignada"}</p>
				<p className="text-muted-foreground mt-0.5 text-xs">{SIM_ROUTE?.description}</p>
				<p className="text-muted-foreground mt-2 text-xs">
					{SIM_STOPS.length} paradas · ventana {SIM_SCHEDULE?.windowFrom}–{SIM_SCHEDULE?.windowTo}
					{SIM_ROUTE && <> · {formatMinutes(SIM_ROUTE.expectedMinutes)} estimados</>}
				</p>
				<p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
					{offlineStops} paradas sin cobertura celular: sus registros se sincronizarán al recuperar
					señal.
				</p>
			</div>

			<ol className="min-h-0 flex-1 space-y-1 overflow-y-auto rounded-xl border p-3">
				{SIM_STOPS.map((stop) => (
					<li key={stop.stopId} className="text-xs">
						<div className="flex items-center gap-2">
							<span className="text-muted-foreground w-5 shrink-0 text-right tabular-nums">
								{stop.order}
							</span>
							<span className="truncate">{stop.checkpoint.label}</span>
							{!stop.online && (
								<HugeiconsIcon
									icon={CellularNetworkOfflineIcon}
									className="text-muted-foreground ml-auto size-3.5 shrink-0"
									strokeWidth={2}
								/>
							)}
						</div>
						<CathodicAttentionBadge checkpoint={stop.checkpoint} className="ml-7" />
					</li>
				))}
			</ol>

			<Button onClick={start} className="w-full">
				Iniciar ronda
			</Button>
		</div>
	)
}

function StopProgress() {
	const stopIndex = useSimulationStore((s) => s.stopIndex)
	return (
		<div className="px-4 pb-2">
			<p className="text-muted-foreground text-xs">
				Parada <span className="text-foreground font-semibold">{stopIndex + 1}</span> de{" "}
				{SIM_STOPS.length}
			</p>
			<div className="bg-muted mt-1.5 h-1 overflow-hidden rounded-full">
				<div
					className="bg-primary h-full rounded-full transition-all"
					style={{ width: `${((stopIndex + 1) / SIM_STOPS.length) * 100}%` }}
				/>
			</div>
		</div>
	)
}

function ScanScreen() {
	const stopIndex = useSimulationStore((s) => s.stopIndex)
	const scan = useSimulationStore((s) => s.scan)
	const stop = SIM_STOPS[stopIndex]
	if (!stop) return null
	const nfc = stop.checkpoint.tagType === "NFC"

	return (
		<div className="flex flex-1 flex-col gap-3 px-4 pb-4">
			<SimMap className="h-32" />

			<div className="rounded-xl border p-3">
				<div className="flex items-center justify-between gap-2">
					<p className="text-sm font-semibold">{stop.checkpoint.label}</p>
					<Badge variant="outline">{stop.checkpoint.tagType}</Badge>
				</div>
				<p className="text-muted-foreground mt-1 text-xs">
					Etiqueta {stop.checkpoint.code} · tolerancia {stop.checkpoint.radiusM} m
				</p>
				<p className="text-muted-foreground mt-2 text-xs">
					{nfc
						? "Acerque el teléfono a la etiqueta NFC del punto para registrar su presencia."
						: "Apunte la cámara al código QR del punto para registrar su presencia."}
				</p>
			</div>

			<div className="flex flex-1 items-center justify-center">
				<button
					type="button"
					onClick={scan}
					className="border-primary/40 text-primary hover:bg-primary/5 flex size-40 flex-col items-center justify-center gap-2 rounded-full border-2 border-dashed text-sm font-medium transition-colors"
				>
					<HugeiconsIcon
						icon={nfc ? NfcIcon : QrCodeScanIcon}
						className="size-10"
						strokeWidth={1.5}
					/>
					{nfc ? "Escanear NFC" : "Escanear QR"}
				</button>
			</div>
		</div>
	)
}

function CaptureSummary() {
	const draft = useSimulationStore((s) => s.draft)
	if (!draft) return null

	return (
		<div className="mx-4 mb-3 rounded-xl border p-3">
			<div className="flex items-center justify-between gap-2">
				<p className="text-sm font-semibold">{draft.label}</p>
				<VerdictBadge verdict={draft.verdict} />
			</div>
			<p className="text-muted-foreground mt-1 text-xs">
				{formatTime(draft.scannedAt)} · {draft.method} · a {Math.round(draft.distanceM)} m del punto
				· precisión ±{Math.round(draft.accuracyM)} m
			</p>
			{draft.syncedAt === null ? (
				<p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
					Se guardará en el dispositivo, pendiente de sincronización.
				</p>
			) : (
				<p className="text-muted-foreground mt-1 text-xs">
					Se sincronizará de inmediato ({formatTime(draft.syncedAt)}).
				</p>
			)}
		</div>
	)
}

function ChecklistScreen() {
	return (
		<div className="flex flex-1 flex-col">
			<CaptureSummary />
			<ChecklistForm />
		</div>
	)
}

function FindingScreen() {
	const checkIns = useSimulationStore((s) => s.checkIns)
	const submitFinding = useSimulationStore((s) => s.submitFinding)
	const [description, setDescription] = useState(
		"Se observan excavaciones no autorizadas en el borde de la servidumbre."
	)
	const lastCheckIn = checkIns.at(-1)

	return (
		<div className="flex flex-1 flex-col gap-3 px-4 pb-4">
			<div className="rounded-lg border border-red-600/30 bg-red-600/10 px-3 py-2 text-xs text-red-800 dark:text-red-400">
				Ítem crítico con falla en «{lastCheckIn?.label}»: el hallazgo es obligatorio.
			</div>

			<div className="flex flex-col gap-1.5">
				<p className="text-xs font-medium">Título</p>
				<p className="rounded-lg border px-3 py-2 text-sm">
					Intervención de terceros junto a la faja
				</p>
			</div>

			<div className="flex flex-col gap-1.5">
				<p className="text-xs font-medium">Severidad</p>
				<Badge variant="destructive" className="self-start">
					Alta
				</Badge>
			</div>

			<div className="flex flex-col gap-1.5">
				<p className="text-xs font-medium">Descripción</p>
				<Textarea
					rows={3}
					value={description}
					onChange={(e) => setDescription(e.target.value)}
					className="text-xs"
				/>
			</div>

			<div className="flex flex-col gap-1.5">
				<p className="text-xs font-medium">Evidencia fotográfica</p>
				{lastCheckIn && (
					// eslint-disable-next-line @next/next/no-img-element
					<img
						src={photoPlaceholder(lastCheckIn.photoHash)}
						alt="Evidencia fotográfica del hallazgo"
						className="h-24 w-auto self-start rounded-lg border"
					/>
				)}
			</div>

			<Button onClick={() => submitFinding(description)} className="mt-auto w-full">
				<HugeiconsIcon icon={Flag02Icon} strokeWidth={2} />
				Levantar hallazgo y continuar
			</Button>
		</div>
	)
}

function SummaryScreen() {
	const checkIns = useSimulationStore((s) => s.checkIns)
	const findings = useSimulationStore((s) => s.findings)
	const integrity = useSimulationStore(selectSimIntegrity)
	const reset = useSimulationStore((s) => s.reset)

	const verified = checkIns.filter((c) => c.verdict === "VERIFIED").length
	const deferred = checkIns.filter(
		(c) =>
			c.syncedAt !== null && Date.parse(c.syncedAt) - Date.parse(c.scannedAt) > DEFERRED_SYNC_MS
	).length

	return (
		<div className="flex flex-1 flex-col gap-4 px-4 pb-4">
			<div className="flex flex-col items-center gap-2 pt-4 text-center">
				<HugeiconsIcon
					icon={CheckmarkCircle02Icon}
					className="size-12 text-emerald-600 dark:text-emerald-400"
					strokeWidth={1.5}
				/>
				<h2 className="text-base font-semibold">Ronda completada</h2>
				<p className="text-muted-foreground text-xs">
					{SIM_ROUTE?.name} · {formatLongDate(DEMO_TODAY)}
				</p>
			</div>

			<div className="grid grid-cols-2 gap-2">
				<div className="rounded-xl border p-3 text-center">
					<p className="text-2xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
						{integrity ?? "—"}
						<span className="text-muted-foreground text-sm">/100</span>
					</p>
					<p className="text-muted-foreground text-[11px]">Índice de integridad</p>
				</div>
				<div className="rounded-xl border p-3 text-center">
					<p className="text-2xl font-semibold tabular-nums">
						{verified}
						<span className="text-muted-foreground text-sm">/{SIM_STOPS.length}</span>
					</p>
					<p className="text-muted-foreground text-[11px]">Check-ins verificados</p>
				</div>
				<div className="rounded-xl border p-3 text-center">
					<p className="text-2xl font-semibold tabular-nums">{deferred}</p>
					<p className="text-muted-foreground text-[11px]">Sincronizados en diferido</p>
				</div>
				<div className="rounded-xl border p-3 text-center">
					<p className="text-2xl font-semibold tabular-nums">{findings.length}</p>
					<p className="text-muted-foreground text-[11px]">Hallazgos levantados</p>
				</div>
			</div>

			{deferred > 0 && (
				<p className="text-muted-foreground text-xs">
					Los registros del tramo alto se capturaron sin señal y subieron al pasar el KP{" "}
					{String(SIGNAL_RECOVERY_KP).padStart(3, "0")}: su hora de sincronización quedó posterior a
					la de captura, prueba visible de la cola diferida.
				</p>
			)}

			{findings.map((finding) => (
				<div key={finding.createdAt} className="rounded-xl border p-3">
					<p className="text-xs font-medium">{finding.title}</p>
					<p className="text-muted-foreground mt-0.5 text-xs">
						{finding.stopLabel} · severidad alta · quedará disponible para convertirse en solicitud
						de trabajo.
					</p>
				</div>
			))}

			<Button onClick={reset} variant="outline" className="mt-auto w-full">
				<HugeiconsIcon icon={Refresh01Icon} strokeWidth={2} />
				Reiniciar simulación
			</Button>
		</div>
	)
}

// ─── Presenter panel ─────────────────────────────────────────────────────────

function SyncQueueCard() {
	const checkIns = useSimulationStore((s) => s.checkIns)
	const online = useSimulationStore(selectSimOnline)
	const phase = useSimulationStore((s) => s.phase)

	return (
		<Card className="gap-0 py-0">
			<CardHeader className="border-b py-4 [.border-b]:pb-4">
				<CardTitle className="flex items-center justify-between text-sm">
					Cola de sincronización
					<span
						className={cn(
							"rounded-full border px-2 py-0.5 text-[11px] font-medium",
							online
								? "border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400"
								: "border-amber-600/30 bg-amber-600/10 text-amber-700 dark:text-amber-400"
						)}
					>
						{online ? "En cobertura" : "Sin señal"}
					</span>
				</CardTitle>
				<CardDescription className="text-xs">
					Hora de captura frente a hora de subida de cada registro (§8.4)
				</CardDescription>
			</CardHeader>
			<CardContent className="p-0">
				{checkIns.length === 0 ? (
					<p className="text-muted-foreground px-4 py-6 text-center text-xs">
						{phase === "briefing"
							? "Los registros de la ronda aparecerán aquí."
							: "Aún no hay registros."}
					</p>
				) : (
					<ul className="max-h-64 divide-y overflow-y-auto">
						{checkIns.map((checkIn) => {
							const lagMs =
								checkIn.syncedAt !== null
									? Date.parse(checkIn.syncedAt) - Date.parse(checkIn.scannedAt)
									: null
							return (
								<li key={checkIn.stopId} className="flex items-center gap-2 px-4 py-2 text-xs">
									<span className="min-w-0 flex-1 truncate">{checkIn.label}</span>
									<span className="text-muted-foreground shrink-0 tabular-nums">
										{formatTime(checkIn.scannedAt)}
									</span>
									{checkIn.syncedAt === null ? (
										<span className="shrink-0 rounded-full border border-amber-600/30 bg-amber-600/10 px-2 py-0.5 text-[11px] text-amber-700 dark:text-amber-400">
											En cola
										</span>
									) : lagMs !== null && lagMs > DEFERRED_SYNC_MS ? (
										<span className="shrink-0 rounded-full border border-sky-600/30 bg-sky-600/10 px-2 py-0.5 text-[11px] text-sky-700 dark:text-sky-400">
											Subido {formatTime(checkIn.syncedAt)} (+{Math.round(lagMs / 60_000)} min)
										</span>
									) : (
										<span className="text-muted-foreground shrink-0 text-[11px]">
											Subido {formatTime(checkIn.syncedAt)}
										</span>
									)}
								</li>
							)
						})}
					</ul>
				)}
			</CardContent>
		</Card>
	)
}

const SCRIPT_STEPS = [
	"Inicie la ronda: el tramo alto no tiene señal y cada registro queda en cola en el dispositivo.",
	"Registre la primera parada a mano: escaneo NFC, GPS con precisión, checklist y fotografía.",
	"Avance automáticamente el tramo sin señal: al pasar el KP 034 la cola sube y cada registro conserva su hora de captura.",
	"En una parada con señal, marque «Sí» en el ítem crítico para levantar un hallazgo, y complete la ronda.",
] as const

function PresenterPanel() {
	const phase = useSimulationStore((s) => s.phase)
	const online = useSimulationStore(selectSimOnline)
	const autoAdvance = useSimulationStore((s) => s.autoAdvance)
	const reset = useSimulationStore((s) => s.reset)

	const autoLabel =
		phase === "briefing" || !online ? "Avanzar hasta recuperar señal" : "Completar la ronda"

	return (
		<div className="flex w-full max-w-sm flex-col gap-4 max-sm:order-last">
			<Card className="gap-0 py-0">
				<CardHeader className="border-b py-4 [.border-b]:pb-4">
					<CardTitle className="text-sm">Guion de la demostración</CardTitle>
					<CardDescription className="text-xs">
						Recorrido guiado de 60–90 segundos; determinista y reiniciable
					</CardDescription>
				</CardHeader>
				<CardContent className="p-4">
					<ol className="space-y-2">
						{SCRIPT_STEPS.map((step, i) => (
							<li key={step} className="flex gap-2 text-xs">
								<span className="bg-muted text-muted-foreground flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold">
									{i + 1}
								</span>
								<span className="text-muted-foreground">{step}</span>
							</li>
						))}
					</ol>
				</CardContent>
			</Card>

			<SyncQueueCard />

			<div className="flex flex-col gap-2">
				<Button
					variant="secondary"
					onClick={autoAdvance}
					disabled={phase === "finding" || phase === "summary"}
				>
					<HugeiconsIcon icon={FastForwardIcon} strokeWidth={2} />
					{autoLabel}
				</Button>
				<Button variant="outline" onClick={reset}>
					<HugeiconsIcon icon={Refresh01Icon} strokeWidth={2} />
					Reiniciar simulación
				</Button>
				<p className="text-muted-foreground text-[11px] leading-snug">
					La simulación no altera el histórico: sus registros viven solo en esta pantalla y se
					descartan al reiniciar.
				</p>
			</div>
		</div>
	)
}

// ─── Screen ──────────────────────────────────────────────────────────────────

/**
 * Simulated field flow (§6.4): the agent's phone inside a device frame, next
 * to a presenter panel that narrates the offline queue and deferred sync.
 */
export function FieldSimulation() {
	const phase = useSimulationStore((s) => s.phase)
	const clockMinutes = useSimulationStore((s) => s.clockMinutes)
	const online = useSimulationStore(selectSimOnline)

	return (
		<div className="flex flex-1 flex-col gap-4 p-4">
			<header className="px-1">
				<h1 className="text-base font-semibold">Vista de terreno</h1>
				<p className="text-muted-foreground text-xs">
					La aplicación que lleva el patrullero, simulada en el navegador: escaneo, checklist,
					hallazgo y cola de sincronización sin señal
				</p>
			</header>

			<div className="flex flex-1 flex-wrap items-start justify-center gap-6 lg:gap-10">
				{/* Below sm the app comes first (full width) and the script panel follows. */}
				<PresenterPanel />

				<PhoneFrame time={formatTime(simMinutesToIso(clockMinutes))} online={online}>
					<ConnectivityBanner />
					{(phase === "scan" || phase === "checklist" || phase === "finding") && <StopProgress />}
					{phase === "briefing" && <BriefingScreen />}
					{phase === "scan" && <ScanScreen />}
					{phase === "checklist" && <ChecklistScreen />}
					{phase === "finding" && <FindingScreen />}
					{phase === "summary" && <SummaryScreen />}
				</PhoneFrame>
			</div>
		</div>
	)
}
