"use client"

/**
 * CommandRail — full-width top telemetry strip.
 * Master status (global alarm state) | global readouts | sim clock + transport.
 */

import { lineTotalTargets, selectCurrentPeriodTargets } from "./currentTargets"
import { useMemo } from "react"
import { useShallow } from "zustand/react/shallow"
import {
	useSimulationStore,
	useActiveFlows,
	useIsRunning,
	useSpeedMultiplier,
	useSimulatedTimeSeconds,
} from "@/ops/store/simulationStore"
import { SIM_SPEEDS, AlertLevel } from "@/ops/lib/domain"
import { computeCompliance } from "@/ops/lib/volumetrics/compliance"
import type { ComplianceBand } from "@/ops/lib/volumetrics/compliance"
import { computeBalance } from "@/ops/lib/volumetrics/balance"
import { MovementType } from "@/ops/lib/domain"
import type { PipelineWorld } from "@/ops/lib/domain"
import { tankRatioToLevel } from "@/ops/lib/simulation/tankLevel"
import { ReadoutStat } from "@/ops/components/shared/ReadoutStat"
import { StatusLamp } from "@/ops/components/shared/StatusLamp"
import { cn } from "@/ops/lib/cn"

// ============================================================================
// TYPES
// ============================================================================

interface CommandRailProps {
	world: PipelineWorld
}

// ============================================================================
// HELPERS
// ============================================================================

/** Spanish month abbreviations (uppercase). */
const MONTHS_ES = [
	"ENE",
	"FEB",
	"MAR",
	"ABR",
	"MAY",
	"JUN",
	"JUL",
	"AGO",
	"SEP",
	"OCT",
	"NOV",
	"DIC",
] as const

function formatSimTime(epochMs: number): string {
	if (epochMs === 0) return "-- --- ---- · --:--:--"
	const d = new Date(epochMs)
	const dd = String(d.getUTCDate()).padStart(2, "0")
	const mmm = MONTHS_ES[d.getUTCMonth()]
	const yyyy = d.getUTCFullYear()
	const hh = String(d.getUTCHours()).padStart(2, "0")
	const mm = String(d.getUTCMinutes()).padStart(2, "0")
	const ss = String(d.getUTCSeconds()).padStart(2, "0")
	return `${dd} ${mmm} ${yyyy} · ${hh}:${mm}:${ss}`
}

function formatNumber(value: number, fractionDigits: number): string {
	return value.toLocaleString("es-CL", {
		minimumFractionDigits: fractionDigits,
		maximumFractionDigits: fractionDigits,
	})
}

function formatKiloM3(m3: number): string {
	return `${(m3 / 1000).toLocaleString("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}k`
}

/** Map a canonical compliance band to its deck alert level. */
const COMPLIANCE_BAND_TO_LEVEL: Record<ComplianceBand, AlertLevel> = {
	ok: AlertLevel.OK,
	warning: AlertLevel.WARNING,
	critical: AlertLevel.CRITICAL,
}

/**
 * Balance discrepancy → alert level (SR-012 req 4).
 * green ≤ 0.5 %, amber ≤ 1.0 %, red otherwise.
 */
function balanceLevel(pct: number): AlertLevel {
	if (pct <= 0.5) return AlertLevel.OK
	if (pct <= 1.0) return AlertLevel.WARNING
	return AlertLevel.CRITICAL
}

// ============================================================================
// MASTER STATUS BLOCK
// ============================================================================

interface MasterStatusProps {
	world: PipelineWorld
}

function MasterStatus({ world }: MasterStatusProps) {
	// Read all tank levels with shallow equality — one subscription for the whole panel
	const tankLevels = useSimulationStore(useShallow((s) => s.tankLevels))

	const { globalStatus, criticalCount, warningCount } = useMemo(() => {
		let critical = 0
		let warning = 0

		for (const tank of world.tanks) {
			const level = tankLevels[tank.id] ?? tank.currentLevelM3
			const ratio = tank.capacityM3 > 0 ? level / tank.capacityM3 : 0
			const lvl = tankRatioToLevel(ratio)
			if (lvl === AlertLevel.CRITICAL) critical++
			else if (lvl === AlertLevel.WARNING) warning++
		}

		let status: AlertLevel = AlertLevel.OK
		if (critical > 0) status = AlertLevel.CRITICAL
		else if (warning > 0) status = AlertLevel.WARNING

		return { globalStatus: status, criticalCount: critical, warningCount: warning }
	}, [tankLevels, world.tanks])

	const statusLabel =
		globalStatus === AlertLevel.CRITICAL
			? `ALARMA · ${criticalCount} TANQUE${criticalCount !== 1 ? "S" : ""}`
			: globalStatus === AlertLevel.WARNING
				? `PRECAUCIÓN · ${warningCount} TANQUE${warningCount !== 1 ? "S" : ""}`
				: "SISTEMA NOMINAL"

	const statusColor =
		globalStatus === AlertLevel.CRITICAL
			? "text-ops-critical"
			: globalStatus === AlertLevel.WARNING
				? "text-ops-warning"
				: "text-ops-ok"

	return (
		<div className="flex min-w-0 items-center gap-3">
			<StatusLamp status={globalStatus} decorative />
			<span
				className={cn(
					"font-mono text-lg font-bold tracking-wide uppercase tabular-nums sm:text-xl",
					statusColor
				)}
				aria-live="polite"
				aria-label={`Estado global: ${statusLabel}`}
			>
				{statusLabel}
			</span>
		</div>
	)
}

// ============================================================================
// SIM CLOCK + TRANSPORT
// ============================================================================

function SimTransport() {
	const simulatedTimeSeconds = useSimulatedTimeSeconds()
	const simulatedTimeMs = simulatedTimeSeconds * 1000
	const display = formatSimTime(simulatedTimeMs)

	const isRunning = useIsRunning()
	const speedMultiplier = useSpeedMultiplier()
	const start = useSimulationStore((s) => s.start)
	const pause = useSimulationStore((s) => s.pause)
	const setSpeed = useSimulationStore((s) => s.setSpeed)

	return (
		<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
			{/* Clock — full row on phones so the date never wraps */}
			<time
				dateTime={simulatedTimeMs > 0 ? new Date(simulatedTimeMs).toISOString() : undefined}
				className="text-foreground/75 w-full font-mono text-[13px] whitespace-nowrap tabular-nums sm:w-auto"
				aria-label={`Tiempo simulado: ${display}`}
			>
				{display}
			</time>

			<Divider className="hidden h-6 sm:block" />

			{/* Play/pause */}
			<button
				onClick={() => (isRunning ? pause() : start())}
				className="text-foreground/75 hover:border-foreground/25 hover:text-foreground flex size-11 items-center justify-center rounded-md border font-mono text-sm transition-colors sm:size-9"
				aria-label={isRunning ? "Pausar simulación" : "Iniciar simulación"}
				title={isRunning ? "Pausar" : "Iniciar"}
			>
				{isRunning ? "⏸" : "▶"}
			</button>

			{/* Speed buttons */}
			<div className="flex items-center gap-1">
				{SIM_SPEEDS.map((speed) => {
					const isActive = speedMultiplier === speed
					return (
						<button
							key={speed}
							onClick={() => setSpeed(speed)}
							className={
								isActive
									? "border-primary bg-primary/10 text-primary min-h-11 rounded-md border px-2.5 py-0.5 font-mono text-[11px] sm:min-h-9"
									: "text-muted-foreground hover:border-foreground/25 hover:text-foreground/75 min-h-11 rounded-md border px-2.5 py-0.5 font-mono text-[11px] transition-colors sm:min-h-9"
							}
							aria-label={`Velocidad ${speed}×`}
							aria-pressed={isActive}
						>
							{speed}×
						</button>
					)
				})}
			</div>
		</div>
	)
}

// ============================================================================
// GLOBAL READOUTS
// ============================================================================

interface GlobalReadoutsProps {
	world: PipelineWorld
}

function Divider({ className }: { className?: string }) {
	return (
		<div aria-hidden="true" className={cn("bg-border w-px shrink-0 self-stretch", className)} />
	)
}

function GlobalReadouts({ world }: GlobalReadoutsProps) {
	const activeFlows = useActiveFlows()

	// Static derived values from movements/targets — only recompute when world changes
	const { totalRecibido, totalEntregado, compliance, balancePct } = useMemo(() => {
		const recibido = world.movements
			.filter((m) => m.type === MovementType.RECEPTION || m.type === MovementType.VESSEL_UNLOAD)
			.reduce((sum, m) => sum + m.volumeGsvM3, 0)

		const entregado = world.movements
			.filter(
				(m) =>
					m.type === MovementType.REFINERY_DELIVERY ||
					m.type === MovementType.VESSEL_LOAD ||
					m.type === MovementType.PIPELINE
			)
			.reduce((sum, m) => sum + m.volumeGsvM3, 0)

		const periodTargets = lineTotalTargets(selectCurrentPeriodTargets(world.volumeTargets))
		const totalReal = periodTargets.reduce((sum, vt) => sum + (vt.realM3 ?? 0), 0)
		const totalPrograma = periodTargets.reduce((sum, vt) => sum + vt.programM3, 0)
		const totalPresupuesto = periodTargets.reduce((sum, vt) => sum + vt.budgetM3, 0)

		const comp =
			totalPrograma > 0
				? computeCompliance({
						shipperId: "total",
						real: totalReal,
						programa: totalPrograma,
						presupuesto: totalPresupuesto,
					})
				: null

		// Balance (SR-012): aggregate volumetric discrepancy across all tanks.
		// measured == initial for the static seed world (matches ControlRoomKPIs).
		const tankIds = new Set(world.tanks.map((t) => t.id))
		const initialTotal = world.tanks.reduce((sum, t) => sum + t.currentLevelM3, 0)
		const balance = computeBalance({
			initial: initialTotal,
			inputs: world.movements.filter((m) => tankIds.has(m.toNodeId)).map((m) => m.volumeGsvM3),
			outputs: world.movements.filter((m) => tankIds.has(m.fromNodeId)).map((m) => m.volumeGsvM3),
			measured: initialTotal,
		})

		return {
			totalRecibido: recibido,
			totalEntregado: entregado,
			compliance: comp,
			balancePct: balance.percentage,
		}
	}, [world])

	// Live: total flow rate from active flows
	const totalFlowRate = useMemo(
		() => activeFlows.reduce((sum, f) => sum + f.flowRateM3h, 0),
		[activeFlows]
	)

	const complianceValue = compliance ? `${formatNumber(compliance.cumplimientoPrograma, 1)}%` : "—"

	// Use the canonical compliance band (accounts for both programa and
	// presupuesto, same as WaterfallChart). No data → no lamp.
	const complianceStatus: AlertLevel | undefined = compliance
		? COMPLIANCE_BAND_TO_LEVEL[compliance.band]
		: undefined

	return (
		<div className="flex flex-wrap items-center gap-x-6 gap-y-3">
			<ReadoutStat label="Caudal total" value={formatNumber(totalFlowRate, 0)} unit="m³/h" />
			<Divider className="hidden h-8 sm:block" />
			<ReadoutStat label="Recibido" value={formatKiloM3(totalRecibido)} unit="m³" />
			<Divider className="hidden h-8 sm:block" />
			<ReadoutStat label="Entregado" value={formatKiloM3(totalEntregado)} unit="m³" />
			<Divider className="hidden h-8 sm:block" />
			<ReadoutStat label="Cumplimiento" value={complianceValue} status={complianceStatus} />
			<Divider className="hidden h-8 sm:block" />
			<ReadoutStat
				label="Balance"
				value={`${formatNumber(balancePct, 1)} %`}
				secondary="Discrepancia volumétrica"
				status={balanceLevel(balancePct)}
			/>
		</div>
	)
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

/**
 * CommandRail — full-width sticky top strip.
 * Left: master status (alarm anchor). Center: global readouts. Right: sim clock + transport.
 */
export function CommandRail({ world }: CommandRailProps) {
	return (
		<div className="bg-card rounded-xl border">
			<div className="px-4 pt-2.5 pb-3 sm:px-5">
				<div className="mb-1.5 flex items-center gap-2">
					<span className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
						Estado de la línea
					</span>
					<StatusLamp status="FLOW" decorative />
				</div>
				<div className="flex flex-wrap items-center justify-between gap-4">
					{/* Left — master status */}
					<MasterStatus world={world} />

					{/* Center — global readouts */}
					<GlobalReadouts world={world} />

					{/* Right — sim clock + transport */}
					<SimTransport />
				</div>
			</div>
		</div>
	)
}
