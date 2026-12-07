/**
 * StatusLamp — small colored dot for an AlertLevel (or the flow signal).
 * Color means state only: green nominal, amber warning, red critical.
 * Critical pulses unless the visitor prefers reduced motion.
 */

import type { AlertLevel } from "@/ops/lib/domain"
import { cn } from "@/ops/lib/cn"

const STATE_LABEL: Record<AlertLevel, string> = {
	OK: "Normal",
	WARNING: "Advertencia",
	CRITICAL: "Crítico",
}

/** Tailwind classes per alert level (dot only; size comes from the base). */
export const LAMP_CLASS: Record<AlertLevel, string> = {
	OK: "bg-ops-ok/70 ring-2 ring-ops-ok/15",
	WARNING: "bg-ops-warning ring-2 ring-ops-warning/25",
	CRITICAL: "bg-ops-critical ring-2 ring-ops-critical/25 motion-safe:animate-pulse",
}

interface StatusLampProps {
	status: AlertLevel | "FLOW"
	className?: string
	/** Hide from assistive tech when a text label already conveys the state. */
	decorative?: boolean
}

export function StatusLamp({ status, className, decorative = false }: StatusLampProps) {
	const color = status === "FLOW" ? "bg-primary ring-2 ring-primary/20" : LAMP_CLASS[status]
	const label = status === "FLOW" ? "Flujo" : STATE_LABEL[status]
	return (
		<span
			className={cn("inline-block size-2 shrink-0 rounded-full", color, className)}
			{...(decorative
				? { "aria-hidden": true }
				: { "role": "img", "aria-label": `Estado: ${label}` })}
		/>
	)
}
