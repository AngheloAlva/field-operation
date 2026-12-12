"use client"

/**
 * OperatorClosePanel — the operator's view of the daily report starts with
 * the report in course: what is still missing to close it (hours without a
 * row, movements without an end) and the "Cerrar informe" button.
 *
 * Closing is the one act that carries a person's name, because the report is
 * a signed document: the operator picks who closes it from the crew of the
 * shift. No PIN is asked.
 */

import Link from "next/link"
import { useMemo, useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Alert02Icon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { formatTime } from "@/lib/labels"
import { cn } from "@/ops/lib/cn"
import { addHoursIso } from "@/ops/lib/clock"
import { rosterNames, shiftWindowAt } from "@/ops/lib/capture/shift"
import { formatPeriod, formatStamp } from "@/ops/lib/daily-report/format"
import { HOURS_PER_DAY } from "@/ops/lib/turno/hourly"
import { closeProgress } from "@/ops/lib/turno/tasks"
import { useDemoNow } from "@/ops/hooks/useDemoNow"
import { effectiveHourlyRows, useCaptureStore } from "@/ops/store/captureStore"
import { useDailyReportStore } from "@/ops/store/dailyReportStore"
import { useTurnoStore } from "@/ops/store/turnoStore"
import { useOpsStore } from "@/ops/store/worldStore"

function Line({ ok, children }: { ok: boolean; children: React.ReactNode }) {
	return (
		<li className="flex items-start gap-2 text-sm leading-snug">
			<HugeiconsIcon
				icon={ok ? CheckmarkCircle02Icon : Alert02Icon}
				size={16}
				aria-hidden
				className={cn("mt-0.5 shrink-0", ok ? "text-ops-ok" : "text-ops-warning")}
			/>
			<span>{children}</span>
		</li>
	)
}

export function OperatorClosePanel() {
	const world = useOpsStore((state) => state.world)
	const records = useCaptureStore((state) => state.records)
	const activeRoster = useCaptureStore((state) => state.activeRoster)
	const openMovements = useTurnoStore((state) => state.openMovements)
	const currentClose = useDailyReportStore((state) => state.currentClose)
	const closeCurrentReport = useDailyReportStore((state) => state.closeCurrentReport)
	const nowIso = useDemoNow()
	const [signer, setSigner] = useState("")

	const savedHours = useMemo(
		() => new Set(effectiveHourlyRows(records).map((record) => record.values.hourIso)),
		[records]
	)
	const progress = closeProgress(nowIso, savedHours, openMovements.length)
	const periodStart = addHoursIso(progress.closeIso, -HOURS_PER_DAY)

	// Only the crew of the shift in course can sign the close.
	const crew =
		activeRoster &&
		shiftWindowAt(activeRoster.startedAt).startIso === shiftWindowAt(nowIso).startIso
			? rosterNames(world, activeRoster)
			: []

	const missingCount = progress.missingHours.length + progress.openMovements
	const canClose = progress.upToDate && signer !== ""

	return (
		<section
			aria-labelledby="cierre-operador"
			className="bg-card flex flex-col gap-3 rounded-xl border p-4"
		>
			<header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<h2 id="cierre-operador" className="text-[15px] font-semibold">
					Informe en curso: qué falta para cerrarlo
				</h2>
				<p className="text-muted-foreground text-[13px] tabular-nums">
					Período {formatPeriod(periodStart, progress.closeIso)}
				</p>
			</header>

			{currentClose ? (
				<p role="status" className="text-ops-ok flex items-center gap-2 text-sm font-medium">
					<HugeiconsIcon icon={CheckmarkCircle02Icon} size={16} aria-hidden />
					Cerrado por {currentClose.name} · {formatStamp(currentClose.at)}. Queda pendiente la
					revisión de jefatura.
				</p>
			) : (
				<>
					<ul className="flex flex-col gap-1.5">
						<Line ok={progress.missingHours.length === 0}>
							{progress.missingHours.length === 0 ? (
								"Todas las horas transcurridas están registradas"
							) : (
								<>
									{progress.missingHours.length === 1
										? "1 hora sin registrar: "
										: `${progress.missingHours.length} horas sin registrar: `}
									<span className="font-mono tabular-nums">
										{progress.missingHours.map(formatTime).join(", ")}
									</span>
								</>
							)}
						</Line>
						<Line ok={progress.openMovements === 0}>
							{progress.openMovements === 0
								? "Sin movimientos abiertos"
								: `${progress.openMovements} ${progress.openMovements === 1 ? "movimiento" : "movimientos"} sin término`}
						</Line>
					</ul>

					<div className="flex flex-wrap items-end gap-3">
						<div className="flex flex-col gap-1">
							<label htmlFor="cierre-firma" className="text-foreground/80 text-[13px] font-medium">
								Cierra el informe
							</label>
							<select
								id="cierre-firma"
								value={signer}
								onChange={(event) => setSigner(event.target.value)}
								className="bg-background focus-visible:ring-primary/30 focus-visible:border-primary h-10 min-w-52 rounded-md border px-2.5 text-sm focus-visible:ring-2 focus-visible:outline-none"
							>
								<option value="">Elija quién firma</option>
								{crew.map((name) => (
									<option key={name} value={name}>
										{name}
									</option>
								))}
							</select>
						</div>
						<button
							type="button"
							disabled={!canClose}
							onClick={() => closeCurrentReport(signer)}
							className="border-primary bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-primary/40 inline-flex min-h-10 items-center rounded-lg border px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
						>
							Cerrar informe
						</button>
						{missingCount > 0 && (
							<Link
								href="/sala-de-control"
								className="hover:bg-muted focus-visible:ring-primary/40 inline-flex min-h-10 items-center rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
							>
								Completar en Turno
							</Link>
						)}
					</div>
					{/* Reserved line: the reason the button is off never moves the controls. */}
					<p className="text-muted-foreground min-h-5 text-[13px]">
						{!progress.upToDate
							? "El informe se puede cerrar cuando no queden horas ni movimientos pendientes."
							: signer === ""
								? "Elija de la dotación a quien cierra: el informe diario es un documento firmado."
								: ""}
					</p>
				</>
			)}
		</section>
	)
}
