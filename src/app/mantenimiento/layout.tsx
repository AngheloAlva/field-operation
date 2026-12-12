import type { Metadata } from "next"
import type { ReactNode } from "react"
import { EquipmentTree } from "@/ops/components/maintenance/EquipmentTree"
import { EquipmentTreeDrawer } from "@/ops/components/maintenance/EquipmentTreeDrawer"
import { ConceptHintBadge } from "@/ops/components/shared/ConceptHintBadge"

// The page is a client component, so the route metadata lives here.
export const metadata: Metadata = {
	title: "Mantenimiento",
	description:
		"Planes preventivos, órdenes de trabajo y programación de mantenimiento del oleoducto.",
}

/**
 * Page title across the top, then the equipment tree rail on the left (md and
 * up) + page content on the right. The rail persists across tab switches.
 * Below md the tree opens from a button in a drawer instead.
 */
export default function MantenimientoLayout({ children }: { children: ReactNode }) {
	return (
		<div className="gap-page flex flex-1 flex-col p-4">
			<header className="flex flex-wrap items-center justify-between gap-3 px-1">
				<div>
					<h1 className="text-base font-semibold">Mantenimiento</h1>
					<p className="text-muted-foreground text-xs">
						Planes preventivos, órdenes de trabajo y calendario de los equipos de la línea
					</p>
				</div>
				<ConceptHintBadge />
			</header>

			<div className="gap-y-page flex flex-col gap-x-4 md:flex-row md:items-start">
				<aside
					aria-label="Panel de equipos"
					className="bg-card hidden shrink-0 overflow-hidden rounded-xl border md:block md:w-72"
				>
					<div className="bg-muted/40 text-muted-foreground border-b px-4 py-2 text-[13px] font-medium tracking-wide uppercase">
						Equipos · Estaciones
					</div>
					<EquipmentTree />
				</aside>

				<div className="gap-page flex min-w-0 flex-1 flex-col">
					<EquipmentTreeDrawer />
					{children}
				</div>
			</div>
		</div>
	)
}
