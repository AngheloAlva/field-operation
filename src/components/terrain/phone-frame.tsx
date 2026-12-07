import { HugeiconsIcon } from "@hugeicons/react"
import { CellularNetworkOfflineIcon, SignalFull01Icon } from "@hugeicons/core-free-icons"
import type { ReactNode } from "react"

/**
 * Centered device frame that hosts the simulated mobile app (§6.4): the
 * audience sees "the app the agent carries" inside the admin demo. Purely
 * presentational — status-bar time and connectivity come from the caller.
 *
 * Below sm the visitor is already on a phone, so the frame is dropped: the app
 * renders full width in a plain card, keeping the simulated status bar.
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
		<div className="w-full overflow-hidden rounded-xl border sm:w-[360px] sm:shrink-0 sm:rounded-[3rem] sm:border-[7px] sm:border-neutral-900 sm:bg-neutral-900 sm:shadow-2xl dark:sm:border-neutral-600">
			<div className="bg-background relative flex h-[75dvh] min-h-[560px] flex-col overflow-hidden sm:h-[700px] sm:min-h-0 sm:rounded-[2.6rem]">
				{/* Notch */}
				<div
					aria-hidden
					className="absolute top-2 left-1/2 z-20 hidden h-5 w-24 -translate-x-1/2 rounded-full bg-neutral-900 sm:block dark:bg-neutral-600"
				/>

				<div className="flex shrink-0 items-center justify-between border-b px-4 pt-2.5 pb-1.5 text-[11px] font-medium sm:border-b-0 sm:px-6">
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
