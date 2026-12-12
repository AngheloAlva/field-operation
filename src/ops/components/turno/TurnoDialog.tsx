"use client"

/**
 * TurnoDialog — where the forms of the shift screen live. A form in the
 * middle of the page breaks its layout and competes with the content, so
 * every entry other than the hourly sheet opens here, over the screen the
 * operator is working on.
 */

import type { ReactNode } from "react"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"

export interface TurnoDialogProps {
	open: boolean
	onClose: () => void
	title: string
	description?: string
	children: ReactNode
}

export function TurnoDialog({ open, onClose, title, description, children }: TurnoDialogProps) {
	return (
		<Dialog open={open} onOpenChange={(next) => !next && onClose()}>
			<DialogContent className="max-h-[90dvh] gap-4 overflow-y-auto rounded-2xl p-5 sm:max-w-xl">
				<DialogHeader className="pr-10">
					<DialogTitle>{title}</DialogTitle>
					{description && <DialogDescription>{description}</DialogDescription>}
				</DialogHeader>
				{/* min-w-0: a long value is cut inside its field, never widening the dialog. */}
				<div className="min-w-0">{children}</div>
			</DialogContent>
		</Dialog>
	)
}
