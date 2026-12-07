/**
 * StatusBadge — semantic pill indicator (SR-201).
 *
 * Pure RSC: no store imports, no side effects, no "use client".
 * Uses const-object + typeof pattern for variant union (TypeScript SKILL).
 * Colors: ops- tokens from globals.css and the app primary.
 * Typography: uppercase, 10–11px, pill shape (rounded-full on badge itself).
 */

import { cn } from "@/ops/lib/cn"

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
// Color mapping — dot and background (SR-201 §3)
// Uses Tailwind semantic utility classes derived from globals.css @theme inline.
// No var() in className (tailwind-4 SKILL).
// ---------------------------------------------------------------------------

/**
 * Dot class: the small filled circle inside the pill.
 * Maps to Tailwind color utilities backed by CSS custom properties.
 */
const DOT_CLASSES: Record<StatusBadgeVariant, string> = {
	ok: "bg-ops-ok",
	warning: "bg-ops-warning",
	critical: "bg-ops-critical",
	overdue: "bg-ops-critical",
	upcoming: "bg-ops-warning",
	planned: "bg-primary",
	in_progress: "bg-primary",
	on_hold: "bg-muted-foreground/60",
	completed: "bg-ops-ok",
	cancelled: "bg-muted-foreground/30",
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
 * Renders a colored dot + text label. Pure RSC — no state, no store.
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
			{/* Colored dot indicator */}
			<span
				className={cn("inline-block h-1.5 w-1.5 flex-shrink-0 rounded-full", DOT_CLASSES[variant])}
				aria-hidden="true"
			/>
			{/* Text label — uppercase, 10px, letter-spacing (SR-201 §5) */}
			<span className="text-[12px] leading-none font-medium tracking-wide uppercase">
				{displayLabel}
			</span>
		</span>
	)
}
