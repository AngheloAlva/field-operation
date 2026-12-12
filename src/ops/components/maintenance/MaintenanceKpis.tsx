"use client"

/**
 * MaintenanceKpis — maintenance summary readouts.
 *
 * Values come from computeMaintenanceKpis(world, now, overrides); `now` is the
 * demo reference date supplied by the page, never the real clock.
 * Status mapping: vencidas → CRITICAL when > 0; próximas and equipos críticos
 * → WARNING when > 0; órdenes abiertas is informational.
 */

import { useMemo } from "react"
import type { PipelineWorld, AlertLevel } from "@/ops/lib/domain"
import { computeMaintenanceKpis } from "@/ops/lib/maintenance/selectors"
import { useMaintenanceStore } from "@/ops/store/maintenanceStore"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { ReadoutStat } from "@/ops/components/shared/ReadoutStat"
import { ConceptInfo } from "@/ops/components/shared/ConceptInfo"

interface MaintenanceKpisProps {
	world: PipelineWorld
	/** Reference date as ISO string YYYY-MM-DD (the demo date). */
	now: string
}

export function MaintenanceKpis({ world, now }: MaintenanceKpisProps) {
	const overrides = useMaintenanceStore((s) => s.overrides)

	const kpis = useMemo(() => computeMaintenanceKpis(world, now, overrides), [world, now, overrides])

	const vencidasStatus: AlertLevel = kpis.vencidas > 0 ? "CRITICAL" : "OK"
	const proximasStatus: AlertLevel = kpis.proximas > 0 ? "WARNING" : "OK"
	const equiposCriticosStatus: AlertLevel = kpis.equiposCriticos > 0 ? "WARNING" : "OK"

	// The panel lamp mirrors the worst KPI level so it stays honest.
	const moduleStatus: AlertLevel =
		vencidasStatus === "CRITICAL"
			? "CRITICAL"
			: proximasStatus === "WARNING" || equiposCriticosStatus === "WARNING"
				? "WARNING"
				: "OK"

	const cells = [
		{
			label: "Vencidas",
			term: "mantenimiento-vencido",
			value: kpis.vencidas,
			secondary: "tareas vencidas",
			status: vencidasStatus,
		},
		{
			label: "Próximas",
			term: "mantenimiento-proximo",
			value: kpis.proximas,
			secondary: "tareas próximas",
			status: proximasStatus,
		},
		{
			label: "OT abiertas",
			term: "orden-trabajo",
			value: kpis.otAbiertas,
			secondary: "órdenes activas",
			status: undefined,
		},
		{
			label: "Equipos críticos",
			term: "equipos-criticos",
			value: kpis.equiposCriticos,
			secondary: "equipos críticos",
			status: equiposCriticosStatus,
		},
	]

	return (
		<InstrumentBezel label="Indicadores de mantenimiento" status={moduleStatus}>
			<div className="bg-border grid grid-cols-2 gap-px sm:grid-cols-4">
				{cells.map((cell) => (
					<div key={cell.label} className="bg-card p-4">
						<div className="mb-1 flex items-center gap-1.5">
							<span className="text-muted-foreground text-[13px] font-medium tracking-wide uppercase">
								{cell.label}
							</span>
							<ConceptInfo term={cell.term} label={cell.label} />
						</div>
						<ReadoutStat value={cell.value} secondary={cell.secondary} status={cell.status} />
					</div>
				))}
			</div>
		</InstrumentBezel>
	)
}
