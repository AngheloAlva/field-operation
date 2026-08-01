import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { Verdict } from "@/lib/domain/types"
import { VERDICT_LABEL } from "@/lib/labels"

/**
 * Verdict color conventions shared by badges and map layers. Same palette as
 * the control tower (emerald / amber / red); MANUAL gets its own hue in text
 * badges but shares amber on the map.
 */
export const VERDICT_COLOR: Record<Verdict, string> = {
	VERIFIED: "#059669", // emerald-600
	WEAK: "#d97706", // amber-600
	MANUAL: "#d97706",
	SUSPECT: "#dc2626", // red-600
}

const VERDICT_BADGE_CLASS: Record<Verdict, string> = {
	VERIFIED:
		"border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 dark:border-emerald-400/30",
	WEAK: "border-amber-600/30 bg-amber-600/10 text-amber-700 dark:text-amber-400 dark:border-amber-400/30",
	MANUAL:
		"border-amber-600/30 bg-amber-600/5 text-amber-700 dark:text-amber-400 dark:border-amber-400/30",
	SUSPECT: "border-red-600/30 bg-red-600/10 text-red-700 dark:text-red-400 dark:border-red-400/30",
}

/** Check-in / execution verdict as a colored outline badge. */
export function VerdictBadge({ verdict, className }: { verdict: Verdict; className?: string }) {
	return (
		<Badge variant="outline" className={cn(VERDICT_BADGE_CLASS[verdict], className)}>
			{VERDICT_LABEL[verdict]}
		</Badge>
	)
}
