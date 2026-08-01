import { HugeiconsIcon } from "@hugeicons/react"
import { CellularNetworkOfflineIcon, SignalFull01Icon } from "@hugeicons/core-free-icons"
import type { ReactNode } from "react"

/**
 * Centered device frame that hosts the simulated mobile app (§6.4): the
 * audience sees "the app the agent carries" inside the admin demo. Purely
 * presentational — status-bar time and connectivity come from the caller.
 */
export function PhoneFrame({
	time,
	online,
	children,
}: {
	/** "07:05" — the simulated clock, not the wall clock. */
	time: string
	online: boolean
	children: ReactNode
}) {
	return (
		<div className="w-[360px] shrink-0 rounded-[3rem] border-[7px] border-neutral-900 bg-neutral-900 shadow-2xl dark:border-neutral-600">
			<div className="bg-background relative flex h-[700px] flex-col overflow-hidden rounded-[2.6rem]">
				{/* Notch */}
				<div
					aria-hidden
					className="absolute top-2 left-1/2 z-20 h-5 w-24 -translate-x-1/2 rounded-full bg-neutral-900 dark:bg-neutral-600"
				/>

				<div className="flex shrink-0 items-center justify-between px-6 pt-2.5 pb-1.5 text-[11px] font-medium">
					<span className="tabular-nums">{time}</span>
					<span className="flex items-center gap-1">
						{online ? (
							<>
								<HugeiconsIcon icon={SignalFull01Icon} className="size-3.5" strokeWidth={2} />
								LTE
							</>
						) : (
							<span className="text-muted-foreground flex items-center gap-1">
								<HugeiconsIcon
									icon={CellularNetworkOfflineIcon}
									className="size-3.5"
									strokeWidth={2}
								/>
								Sin señal
							</span>
						)}
					</span>
				</div>

				<div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
			</div>
		</div>
	)
}
