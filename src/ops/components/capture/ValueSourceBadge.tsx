import { cn } from "@/ops/lib/cn"
import { MONO_STYLE } from "./formKit"

export const ValueSourceKind = {
	ENTERED: "entered",
	CALCULATED: "calculated",
} as const
export type ValueSourceKind = (typeof ValueSourceKind)[keyof typeof ValueSourceKind]

interface ValueSourceBadgeProps {
	kind: ValueSourceKind
	compact?: boolean
}

export function ValueSourceBadge({ kind, compact = false }: ValueSourceBadgeProps) {
	const calculated = kind === ValueSourceKind.CALCULATED
	const label = calculated ? "Calculado por el sistema" : "Dato ingresado"
	return (
		<span
			aria-label={label}
			title={label}
			className={cn(
				"inline-flex shrink-0 items-center rounded border tracking-wide uppercase",
				compact ? "px-1 py-0.5 text-[11px]" : "px-1.5 py-0.5 text-[11px]",
				calculated
					? "border-primary bg-primary/10 text-primary"
					: "border-border bg-muted/40 text-muted-foreground"
			)}
			style={MONO_STYLE}
		>
			{calculated ? "ƒ calc" : "ingresado"}
		</span>
	)
}
