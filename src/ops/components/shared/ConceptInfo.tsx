"use client"

import { useEffect, useId, useRef, useState } from "react"
import { cn } from "@/ops/lib/cn"
import { getTerm } from "@/ops/lib/glossary/glossary"

interface ConceptInfoProps {
	term: string
	className?: string
	label?: string
}

export function ConceptInfo({ term, className, label }: ConceptInfoProps) {
	const entry = getTerm(term)
	const [open, setOpen] = useState(false)
	const triggerRef = useRef<HTMLButtonElement>(null)
	const dialogRef = useRef<HTMLDialogElement>(null)
	// useId yields a DOM-unique id even when the same term is mounted multiple
	// times on a page, avoiding duplicate aria-labelledby targets.
	const titleId = useId()

	// Focus is restored to the trigger only when the dialog actually closes.
	// Doing it on mount would focus (and scroll to) the last trigger on the page.
	const wasOpenRef = useRef(false)
	useEffect(() => {
		if (open) {
			dialogRef.current?.showModal()
			dialogRef.current?.focus()
		} else {
			dialogRef.current?.close()
			if (wasOpenRef.current) triggerRef.current?.focus({ preventScroll: true })
		}
		wasOpenRef.current = open
	}, [open])

	useEffect(() => {
		const dialog = dialogRef.current
		if (!dialog) return

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Tab") {
				const focusable = dialog.querySelectorAll<HTMLElement>(
					'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
				)
				const first = focusable[0]
				const last = focusable[focusable.length - 1]
				if (e.shiftKey && document.activeElement === first) {
					e.preventDefault()
					last.focus()
				} else if (!e.shiftKey && document.activeElement === last) {
					e.preventDefault()
					first.focus()
				}
			}
		}

		const handleCancel = (e: Event) => {
			e.preventDefault()
			setOpen(false)
		}

		dialog.addEventListener("keydown", handleKeyDown)
		dialog.addEventListener("cancel", handleCancel)
		return () => {
			dialog.removeEventListener("keydown", handleKeyDown)
			dialog.removeEventListener("cancel", handleCancel)
		}
	}, [])

	if (!entry) return null

	const buttonLabel = label ?? entry.label

	return (
		<>
			<button
				ref={triggerRef}
				type="button"
				aria-label={`Qué es ${buttonLabel}`}
				title={`Qué es ${buttonLabel}`}
				onClick={() => setOpen(true)}
				className={cn(
					// Quiet by default: definitions are a help layer, not content.
					"relative inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full border border-current align-middle before:absolute before:-inset-2.5 before:content-['']",
					"text-muted-foreground/70 hover:text-primary transition-colors",
					"before:absolute before:-inset-[13px] before:content-['']",
					"focus-visible:ring-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1",
					className
				)}
			>
				<svg
					width="10"
					height="10"
					viewBox="0 0 16 16"
					fill="currentColor"
					aria-hidden="true"
					focusable="false"
				>
					<circle cx="8" cy="4" r="1.6" />
					<rect x="6.7" y="6.7" width="2.6" height="6.3" rx="1.3" />
				</svg>
			</button>

			<dialog
				ref={dialogRef}
				aria-modal="true"
				aria-labelledby={titleId}
				tabIndex={-1}
				onClick={(e) => {
					if (e.target === dialogRef.current) setOpen(false)
				}}
				className="fixed inset-0 m-auto h-fit w-full max-w-sm border-0 bg-transparent p-0 backdrop:bg-black/40"
			>
				<div className="bg-card text-foreground flex flex-col gap-3 rounded-xl border p-5 shadow-lg">
					<div className="flex items-start justify-between gap-2">
						<h2 id={titleId} className="text-primary text-sm leading-tight font-semibold">
							{entry.label}
						</h2>
						<button
							type="button"
							aria-label="Cerrar"
							autoFocus
							onClick={() => setOpen(false)}
							className="text-muted-foreground hover:text-foreground focus-visible:ring-primary -m-2 p-2 text-xs leading-none transition-colors focus:outline-none focus-visible:ring-2"
						>
							✕
						</button>
					</div>

					<p className="text-foreground/80 text-sm leading-relaxed">{entry.short}</p>

					{entry.long && (
						<p className="text-muted-foreground border-t pt-3 text-xs leading-relaxed">
							{entry.long}
						</p>
					)}

					{(entry.unit || entry.threshold) && (
						<div className="flex flex-wrap gap-3 border-t pt-2 font-mono text-xs">
							{entry.unit && (
								<span>
									<span className="text-muted-foreground">Unidad: </span>
									<span className="text-primary">{entry.unit}</span>
								</span>
							)}
							{entry.threshold && (
								<span>
									<span className="text-muted-foreground">Criterio: </span>
									<span className="text-primary">{entry.threshold}</span>
								</span>
							)}
						</div>
					)}
				</div>
			</dialog>
		</>
	)
}
