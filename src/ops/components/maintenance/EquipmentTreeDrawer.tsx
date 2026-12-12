"use client"

/**
 * EquipmentTreeDrawer — phone-only drawer hosting the EquipmentTree.
 *
 * From `md` up the layout shows the tree as a static rail and this component
 * renders nothing visible. Below `md` it shows an "Equipos" button that opens
 * the tree in a left-side sheet (focus trap and Escape handled by the sheet).
 * The sheet closes when an equipment is selected.
 */

import { useEffect, useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Cancel01Icon, GridViewIcon } from "@hugeicons/core-free-icons"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetTitle,
	SheetClose,
} from "@/components/ui/sheet"
import { useSelectionStore } from "@/ops/store/selectionStore"
import { EquipmentTree } from "./EquipmentTree"

export function EquipmentTreeDrawer() {
	const [open, setOpen] = useState(false)

	// Close when a new entity is selected. The vanilla store subscription is an
	// external-system callback, so calling setOpen from it is safe.
	useEffect(() => {
		let prevId = useSelectionStore.getState().selectedEntityId
		return useSelectionStore.subscribe((state) => {
			const nextId = state.selectedEntityId
			if (nextId !== null && nextId !== prevId) setOpen(false)
			prevId = nextId
		})
	}, [])

	return (
		<div className="md:hidden">
			<button
				type="button"
				onClick={() => setOpen(true)}
				className="bg-card text-foreground/80 hover:border-primary focus-visible:ring-primary inline-flex min-h-11 items-center gap-2 rounded-md border px-3.5 text-[13px] font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
			>
				<HugeiconsIcon icon={GridViewIcon} strokeWidth={1.8} className="size-4" />
				Equipos
			</button>

			<Sheet open={open} onOpenChange={setOpen}>
				<SheetContent side="left" showCloseButton={false} className="w-72 max-w-[85vw]">
					<div className="flex items-center justify-between border-b px-4 py-2">
						<SheetTitle className="text-sm">Equipos y estaciones</SheetTitle>
						<SheetClose
							aria-label="Cerrar panel de equipos"
							className="text-muted-foreground hover:text-foreground inline-flex size-11 items-center justify-center rounded-md"
						>
							<HugeiconsIcon icon={Cancel01Icon} strokeWidth={1.8} className="size-4" />
						</SheetClose>
					</div>
					<SheetDescription className="sr-only">
						Árbol de estaciones, tipos de equipo y equipos; elegir uno filtra el tablero.
					</SheetDescription>
					<div className="flex-1 overflow-y-auto">
						<EquipmentTree />
					</div>
				</SheetContent>
			</Sheet>
		</div>
	)
}
