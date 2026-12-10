/**
 * StatusIcon — the one way a state is drawn in the ops modules.
 *
 * A state is an icon with its own shape plus a semantic color, never a bare
 * colored dot: the shape still reads without color (print, color blindness)
 * and at a glance in a dense panel. Color means state only: emerald nominal,
 * amber attention, red critical, teal active.
 */

import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import {
	Activity01Icon,
	Alert02Icon,
	AlertDiamondIcon,
	Calendar03Icon,
	CancelCircleIcon,
	CheckmarkCircle02Icon,
	FlashIcon,
	LicenseIcon,
	Loading03Icon,
	PauseCircleIcon,
	SquareLock02Icon,
} from "@hugeicons/core-free-icons"
import { cn } from "@/ops/lib/cn"

export const StatusKind = {
	OK: "OK",
	WARNING: "WARNING",
	CRITICAL: "CRITICAL",
	/** Crude moving / process active. */
	FLOW: "FLOW",
	/** Work permit in force at the node. */
	PERMIT: "PERMIT",
	/** Equipment locked out. */
	LOCKED: "LOCKED",
	/** Cathodic protection alert. */
	CATHODIC: "CATHODIC",
	PLANNED: "PLANNED",
	IN_PROGRESS: "IN_PROGRESS",
	ON_HOLD: "ON_HOLD",
	CANCELLED: "CANCELLED",
} as const
export type StatusKind = (typeof StatusKind)[keyof typeof StatusKind]

interface StatusSpec {
	icon: IconSvgElement
	/** Tailwind text color class. */
	color: string
	label: string
}

export const STATUS_SPEC: Record<StatusKind, StatusSpec> = {
	OK: { icon: CheckmarkCircle02Icon, color: "text-ops-ok", label: "Normal" },
	WARNING: { icon: Alert02Icon, color: "text-ops-warning", label: "Advertencia" },
	CRITICAL: { icon: AlertDiamondIcon, color: "text-ops-critical", label: "Crítico" },
	FLOW: { icon: Activity01Icon, color: "text-primary", label: "En flujo" },
	PERMIT: { icon: LicenseIcon, color: "text-ops-warning", label: "Permiso" },
	LOCKED: { icon: SquareLock02Icon, color: "text-ops-critical", label: "Bloqueado" },
	CATHODIC: { icon: FlashIcon, color: "text-ops-warning", label: "Alerta catódica" },
	PLANNED: { icon: Calendar03Icon, color: "text-primary", label: "Planificada" },
	IN_PROGRESS: { icon: Loading03Icon, color: "text-primary", label: "En progreso" },
	ON_HOLD: { icon: PauseCircleIcon, color: "text-muted-foreground", label: "En espera" },
	CANCELLED: { icon: CancelCircleIcon, color: "text-muted-foreground", label: "Cancelada" },
}

interface StatusIconProps {
	status: StatusKind
	/** Icon size in px. 14 sits on a 14px text line; 12 on an 11px label. */
	size?: number
	className?: string
	/** Hide from assistive tech when a text label already conveys the state. */
	decorative?: boolean
}

export function StatusIcon({ status, size = 14, className, decorative = false }: StatusIconProps) {
	const spec = STATUS_SPEC[status]
	return (
		<span
			className={cn("inline-flex shrink-0", spec.color, className)}
			{...(decorative
				? { "aria-hidden": true }
				: { "role": "img", "aria-label": `Estado: ${spec.label}` })}
		>
			<HugeiconsIcon icon={spec.icon} size={size} strokeWidth={2} />
		</span>
	)
}
