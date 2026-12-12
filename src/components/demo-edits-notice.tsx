import { HugeiconsIcon } from "@hugeicons/react"
import { InformationCircleIcon } from "@hugeicons/core-free-icons"

import { ResetDemoButton } from "@/components/reset-demo-button"
import { cn } from "@/lib/utils"

/**
 * The demo keeps everything in memory: edits apply for this visit only. Said
 * once, the same way, on every screen where a visitor can change data.
 */
export const DEMO_EDITS_NOTICE =
	"Los cambios se aplican en esta visita y no se guardan: al recargar la página o con «Reiniciar demo», la demo vuelve a sus datos iniciales."

export function DemoEditsNotice({ className }: { className?: string }) {
	return (
		<div
			role="note"
			className={cn(
				"text-muted-foreground bg-muted/50 flex flex-wrap items-center gap-x-2 gap-y-2 rounded-lg border px-3 py-2 text-xs",
				className
			)}
		>
			<HugeiconsIcon
				icon={InformationCircleIcon}
				className="size-3.5 shrink-0"
				strokeWidth={2}
				aria-hidden
			/>
			<p className="min-w-0 flex-1 basis-60">{DEMO_EDITS_NOTICE}</p>
			<ResetDemoButton className="min-h-11 shrink-0 sm:min-h-9" />
		</div>
	)
}
