/**
 * ReadoutStat — instrument-grade numeric readout.
 * Pure presentational. No hooks. Renders label + value + optional unit + optional status lamp.
 */

import type { AlertLevel } from "@/ops/lib/domain"
import { StatusIcon } from "./StatusIcon"

interface ReadoutStatProps {
	label?: string
	value: string | number
	unit?: string
	secondary?: string
	status?: AlertLevel
}

/**
 * ReadoutStat renders an instrument readout: uppercase micro-label,
 * mono tabular value, optional unit suffix, optional status lamp,
 * and an optional secondary / setpoint line.
 */
export function ReadoutStat({ label, value, unit, secondary, status }: ReadoutStatProps) {
	return (
		<div className="flex min-w-0 flex-col gap-0.5">
			{label && (
				<div className="text-muted-foreground text-[11px] leading-none font-medium tracking-wide uppercase">
					{label}
				</div>
			)}
			<div className="flex items-baseline gap-1.5">
				{status && <StatusIcon status={status} size={14} className="self-center" />}
				<span className="text-foreground font-mono text-base font-semibold tabular-nums">
					{value}
				</span>
				{unit && <span className="text-muted-foreground font-mono text-[11px]">{unit}</span>}
			</div>
			{secondary && (
				<div className="text-muted-foreground font-mono text-[11px] tabular-nums">{secondary}</div>
			)}
		</div>
	)
}
