/**
 * StatusBadge — semantic pill indicator (SR-201).
 *
 * Pure RSC: no store imports, no side effects, no "use client".
 * Uses const-object + typeof pattern for variant union (TypeScript SKILL).
 * Colors: ops- tokens from globals.css and the app primary.
 * Typography: uppercase, 10–11px, pill shape (rounded-full on badge itself).
 */

import { cn } from "@/ops/lib/cn"
import { StatusIcon, StatusKind } from "@/ops/components/shared/StatusIcon"

// ---------------------------------------------------------------------------
// Variant union (const-object + typeof — TypeScript SKILL, SR-201 §2)
// ---------------------------------------------------------------------------

export const STATUS_BADGE_VARIANT = {
	OK: "ok",
	WARNING: "warning",
	CRITICAL: "critical",
	OVERDUE: "overdue",
	UPCOMING: "upcoming",
	PLANNED: "planned",
	IN_PROGRESS: "in_progress",
	ON_HOLD: "on_hold",
	COMPLETED: "completed",
	CANCELLED: "cancelled",
} as const

export type StatusBadgeVariant = (typeof STATUS_BADGE_VARIANT)[keyof typeof STATUS_BADGE_VARIANT]

// ---------------------------------------------------------------------------
// Default Spanish labels (SR-201 §4)
// ---------------------------------------------------------------------------

const DEFAULT_LABELS: Record<StatusBadgeVariant, string> = {
	ok: "NORMAL",
	warning: "ADVERTENCIA",
	critical: "CRÍTICO",
	overdue: "VENCIDA",
	upcoming: "PRÓXIMA",
	planned: "PLANIFICADA",
	in_progress: "EN PROGRESO",
	on_hold: "EN ESPERA",
	completed: "COMPLETADA",
	cancelled: "CANCELADA",
}

// ---------------------------------------------------------------------------
// Icon and background mapping (SR-201 §3)
// Uses Tailwind semantic utility classes derived from globals.css @theme inline.
// No var() in className (tailwind-4 SKILL).
// ---------------------------------------------------------------------------

/** Status icon shown at the start of the pill, per variant. */
const ICON_KIND: Record<StatusBadgeVariant, StatusKind> = {
	ok: StatusKind.OK,
	warning: StatusKind.WARNING,
	critical: StatusKind.CRITICAL,
	overdue: StatusKind.CRITICAL,
	upcoming: StatusKind.WARNING,
	planned: StatusKind.PLANNED,
	in_progress: StatusKind.IN_PROGRESS,
	on_hold: StatusKind.ON_HOLD,
	completed: StatusKind.OK,
	cancelled: StatusKind.CANCELLED,
}

/**
 * Badge wrapper class: pill background + text color.
 */
const BADGE_CLASSES: Record<StatusBadgeVariant, string> = {
	ok: "bg-ops-ok-bg text-ops-ok",
	warning: "bg-ops-warning-bg text-ops-warning",
	critical: "bg-ops-critical-bg text-ops-critical",
	overdue: "bg-ops-critical-bg text-ops-critical",
	upcoming: "bg-ops-warning-bg text-ops-warning",
	planned: "bg-primary/10 text-primary",
	in_progress: "bg-primary/10 text-primary",
	on_hold: "bg-card text-muted-foreground border border-border",
	completed: "bg-ops-ok-bg text-ops-ok",
	cancelled: "bg-card text-muted-foreground border border-border",
}

// ---------------------------------------------------------------------------
// Props and component
// ---------------------------------------------------------------------------

export interface StatusBadgeProps {
	/** Semantic variant — controls color and default label. */
	variant: StatusBadgeVariant
	/** Override the default Spanish label. */
	label?: string
	/** Additional className for the pill wrapper. */
	className?: string
}

/**
 * Pill-shaped semantic badge.
 *
 * Renders a status icon + text label. Pure RSC — no state, no store.
 * No rounded softness beyond full pill (rounded-full on the badge itself).
 *
 * Accessible: uses semantic color + text (not color alone).
 *
 * @example
 *   <StatusBadge variant="overdue" />
 *   <StatusBadge variant="ok" label="AL DÍA" />
 */
export function StatusBadge({ variant, label, className }: StatusBadgeProps) {
	const displayLabel = label ?? DEFAULT_LABELS[variant]

	return (
		<span
			className={cn(
				// Pill shape — full rounding on the badge itself (SR-201 §6)
				"inline-flex items-center gap-1.5 rounded-full px-2 py-0.5",
				BADGE_CLASSES[variant],
				className
			)}
		>
			{/* Status icon — inherits the pill's text color */}
			<StatusIcon status={ICON_KIND[variant]} size={12} className="text-current" decorative />
			{/* Text label — uppercase, 10px, letter-spacing (SR-201 §5) */}
			<span className="text-[12px] leading-none font-medium tracking-wide uppercase">
				{displayLabel}
			</span>
		</span>
	)
}
