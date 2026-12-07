import { HugeiconsIcon } from "@hugeicons/react"
import { InformationCircleIcon } from "@hugeicons/core-free-icons"

import { cn } from "@/lib/utils"

/**
 * The demo keeps everything in memory: edits apply for this visit only. Said
 * once, the same way, on every screen where a visitor can change data.
 */
export const DEMO_EDITS_NOTICE =
	"Los cambios se aplican en esta visita y no se guardan: al recargar la página, la demo vuelve a sus datos iniciales."

export function DemoEditsNotice({ className }: { className?: string }) {
	return (
		<p
			role="note"
			className={cn(
				"text-muted-foreground bg-muted/50 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs",
				className
			)}
		>
			<HugeiconsIcon
				icon={InformationCircleIcon}
				className="mt-px size-3.5 shrink-0"
				strokeWidth={2}
				aria-hidden
			/>
			<span>{DEMO_EDITS_NOTICE}</span>
		</p>
	)
}
