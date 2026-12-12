import type { Metadata } from "next"
import type { ReactNode } from "react"
import seedData from "@/ops/lib/data/seed.json"
import { PATRULLAJE_HABILITADO } from "@/lib/features"

// The page is a client component, so the route metadata lives here.
export const metadata: Metadata = {
	title: "Detalle de equipo",
	description: PATRULLAJE_HABILITADO
		? "Detalle de un equipo: tareas y órdenes de mantenimiento, horas de operación, flujo de la estación, integridad catódica y últimas rondas de patrullaje."
		: "Detalle de un equipo: tareas y órdenes de mantenimiento, horas de operación, flujo de la estación e integridad catódica.",
}

/** Every equipment of the committed dataset is prerendered. */
export function generateStaticParams() {
	return (seedData.equipment as Array<{ id: string }>).map((equipment) => ({ id: equipment.id }))
}

export default function EquipoLayout({ children }: { children: ReactNode }) {
	return <div className="gap-page flex min-w-0 flex-1 flex-col p-4">{children}</div>
}
