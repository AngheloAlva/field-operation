"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon, HelpCircleIcon } from "@hugeicons/core-free-icons"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useId } from "react"

import { Button } from "@/components/ui/button"
import { hasSeenTour, TOUR_STEPS, useTourStore } from "./tour-store"

/** "?" button in the header: reopens the tour at its first step. */
export function TourButton() {
	const start = useTourStore((s) => s.start)
	const router = useRouter()
	const pathname = usePathname()

	return (
		<Button
			variant="ghost"
			size="icon"
			aria-label="Abrir recorrido guiado"
			title="Recorrido guiado"
			// 36px on phones with a 44px touch area (after: pseudo-element), 32px from sm.
			className="relative -mr-1 size-9 after:absolute after:-inset-1 sm:mr-0 sm:size-8 sm:after:hidden"
			onClick={() => {
				start()
				if (pathname !== TOUR_STEPS[0].href) router.push(TOUR_STEPS[0].href)
			}}
		>
			<HugeiconsIcon icon={HelpCircleIcon} strokeWidth={2} />
		</Button>
	)
}

/**
 * Floating tour card. Non-modal: the page stays usable so the visitor can do
 * what each step says. Bottom sheet on phones, bottom-right card from sm up.
 */
export function GuidedTour() {
	const { open, step, start, close, goTo } = useTourStore()
	const router = useRouter()
	const pathname = usePathname()
	const titleId = useId()

	// First visit: open by itself. Afterwards only the "?" button opens it.
	useEffect(() => {
		if (!hasSeenTour()) start()
	}, [start])

	if (!open) return null

	const current = TOUR_STEPS[step]
	const isLast = step === TOUR_STEPS.length - 1

	const move = (next: number) => {
		goTo(next)
		const href = TOUR_STEPS[next].href
		if (href !== pathname) router.push(href)
	}

	return (
		<>
			{/* Phones: room below the page so the bottom sheet never hides its last rows. */}
			<div aria-hidden className="h-56 shrink-0 sm:hidden print:hidden" />
			<section
				role="dialog"
				aria-modal="false"
				aria-labelledby={titleId}
				className="bg-card fixed inset-x-3 bottom-3 z-40 rounded-xl border p-4 shadow-lg sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[360px] print:hidden"
			>
				<div className="flex items-start gap-3">
					<div className="min-w-0 flex-1">
						<p className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
							Recorrido guiado · Paso {step + 1} de {TOUR_STEPS.length}
						</p>
						<h2 id={titleId} className="mt-1 text-sm font-semibold">
							{current.title}
						</h2>
					</div>
					<Button
						variant="ghost"
						size="icon"
						aria-label="Cerrar recorrido"
						className="-mt-1 -mr-1 size-11 shrink-0 sm:size-8"
						onClick={close}
					>
						<HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
					</Button>
				</div>
				<p className="text-muted-foreground mt-2 text-[13px] leading-snug">{current.body}</p>
				<div className="mt-4 flex items-center gap-2">
					<div aria-hidden className="flex gap-1">
						{TOUR_STEPS.map((tourStep, index) => (
							<span
								key={tourStep.href + index}
								className={
									index === step
										? "bg-primary h-1.5 w-4 rounded-full"
										: "bg-muted-foreground/30 size-1.5 rounded-full"
								}
							/>
						))}
					</div>
					<div className="ml-auto flex gap-2">
						{step > 0 && (
							<Button
								variant="outline"
								size="sm"
								className="min-h-11 sm:min-h-8"
								onClick={() => move(step - 1)}
							>
								Anterior
							</Button>
						)}
						<Button
							size="sm"
							className="min-h-11 sm:min-h-8"
							onClick={isLast ? close : () => move(step + 1)}
						>
							{isLast ? "Terminar" : "Siguiente"}
						</Button>
					</div>
				</div>
			</section>
		</>
	)
}
