/**
 * InstrumentBezel — bordered instrument panel with a header strip.
 * Pure presentational. No hooks. Light surface, borders-only depth.
 */

import type { ReactNode } from "react"
import type { AlertLevel } from "@/ops/lib/domain"
import { cn } from "@/ops/lib/cn"
import { StatusIcon } from "./StatusIcon"

interface InstrumentBezelProps {
	label: string
	sublabel?: string
	status?: AlertLevel
	/** Controls for the panel (a view switch, a filter), shown in the header strip. */
	actions?: ReactNode
	children: ReactNode
	className?: string
}

/**
 * InstrumentBezel renders the panel frame: a header strip (label + optional
 * sublabel + status lamp) and the body slot.
 */
export function InstrumentBezel({
	label,
	sublabel,
	status,
	actions,
	children,
	className,
}: InstrumentBezelProps) {
	return (
		<div className={cn("bg-card relative overflow-hidden rounded-xl border", className)}>
			<div className="bg-muted/40 text-muted-foreground flex items-center justify-between gap-3 border-b px-4 py-2 font-mono text-[11px] font-medium tracking-wide uppercase">
				<span>{label}</span>
				{(sublabel ?? status ?? actions) && (
					<span className="flex items-center gap-3">
						{actions && <span className="tracking-normal normal-case">{actions}</span>}
						{sublabel && (
							// On a phone the header only has room for the title and the controls.
							<span
								className={cn(
									"tracking-normal normal-case tabular-nums",
									actions && "max-sm:hidden"
								)}
							>
								{sublabel}
							</span>
						)}
						{status && <StatusIcon status={status} size={12} />}
					</span>
				)}
			</div>
			<div className="relative">{children}</div>
		</div>
	)
}
