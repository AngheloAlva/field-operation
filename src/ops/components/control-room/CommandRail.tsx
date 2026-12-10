"use client"

/**
 * CommandRail — full-width top telemetry strip.
 * Master status (global alarm state) | global readouts | data-as-of readout.
 */

import { lineTotalTargets, selectCurrentPeriodTargets } from "./currentTargets"
import { useMemo } from "react"
import { useShallow } from "zustand/react/shallow"
import {
	useSimulationStore,
	useActiveFlows,
	useSimulatedTime,
} from "@/ops/store/simulationStore"
import { AlertLevel } from "@/ops/lib/domain"
import { computeCompliance } from "@/ops/lib/volumetrics/compliance"
import type { ComplianceBand } from "@/ops/lib/volumetrics/compliance"
import { computeBalance } from "@/ops/lib/volumetrics/balance"
import { MovementType } from "@/ops/lib/domain"
import type { PipelineWorld } from "@/ops/lib/domain"
import { tankRatioToLevel } from "@/ops/lib/simulation/tankLevel"
import { ReadoutStat } from "@/ops/components/shared/ReadoutStat"
import { StatusIcon } from "@/ops/components/shared/StatusIcon"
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

/** "31 JUL 2026 · 18:00" in UTC, no seconds. */
function formatDataTime(epochMs: number): string {
	if (epochMs === 0) return "-- --- ---- · --:--"
	const d = new Date(epochMs)
	const dd = String(d.getUTCDate()).padStart(2, "0")
	const mmm = MONTHS_ES[d.getUTCMonth()]
	const yyyy = d.getUTCFullYear()
	const hh = String(d.getUTCHours()).padStart(2, "0")
	const mm = String(d.getUTCMinutes()).padStart(2, "0")
	return `${dd} ${mmm} ${yyyy} · ${hh}:${mm}`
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
			? `Alarma · ${criticalCount} ${criticalCount === 1 ? "tanque" : "tanques"} en nivel crítico`
			: globalStatus === AlertLevel.WARNING
				? `Precaución · ${warningCount} ${warningCount === 1 ? "tanque" : "tanques"} en nivel alto`
				: "Operación normal"

	const statusColor =
		globalStatus === AlertLevel.CRITICAL
			? "text-ops-critical"
			: globalStatus === AlertLevel.WARNING
				? "text-ops-warning"
				: "text-ops-ok"

	return (
		<div className="flex min-w-0 items-center gap-3">
			<StatusIcon status={globalStatus} size={18} decorative />
			<span
				className={cn(
					"text-lg leading-tight font-semibold tabular-nums",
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
// DATA AS-OF READOUT
// ============================================================================

function DataAsOf() {
	const referenceTime = useSimulatedTime()
	// A caption, not a readout: the date frames the numbers, it is not one of them.
	return (
		<span className="text-muted-foreground text-[11px] whitespace-nowrap">
			Datos al{" "}
			<span className="text-foreground/75 font-mono tabular-nums">
				{formatDataTime(referenceTime)}
			</span>
		</span>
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
 * Header: panel label and the date of the data. Left: master status. Right: global readouts.
 */
export function CommandRail({ world }: CommandRailProps) {
	return (
		<div className="bg-card rounded-xl border">
			<div className="px-4 pt-2.5 pb-3 sm:px-5">
				<div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
					<span className="flex items-center gap-2">
						<span className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
							Estado de la línea
						</span>
						<StatusIcon status="FLOW" size={12} decorative />
					</span>
					<DataAsOf />
				</div>
				<div className="flex flex-wrap items-center justify-between gap-4">
					{/* Left — master status */}
					<MasterStatus world={world} />

					{/* Right — global readouts */}
					<GlobalReadouts world={world} />
				</div>
			</div>
		</div>
	)
}
