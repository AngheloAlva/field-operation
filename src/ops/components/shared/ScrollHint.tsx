import { cn } from "@/ops/lib/cn"

/**
 * Visible hint shown below `sm` above a wide diagram that scrolls
 * horizontally, so a phone visitor knows there is more to the right.
 */
export function ScrollHint({ className }: { className?: string }) {
	return (
		<p className={cn("text-muted-foreground px-4 pt-2 text-[13px] sm:hidden", className)}>
			<span aria-hidden="true">← </span>
			Desliza para ver la línea completa
			<span aria-hidden="true"> →</span>
		</p>
	)
}
