"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import { Refresh01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { resetDemo } from "@/lib/reset-demo"

export const RESET_DEMO_LABEL = "Reiniciar demo"

export function ResetDemoButton({ className }: { className?: string }) {
	return (
		<Button variant="outline" size="sm" className={className} onClick={() => resetDemo()}>
			<HugeiconsIcon icon={Refresh01Icon} strokeWidth={2} data-icon="inline-start" />
			{RESET_DEMO_LABEL}
		</Button>
	)
}
