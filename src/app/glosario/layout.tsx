import type { Metadata } from "next"
import type { ReactNode } from "react"

// The page is a client component, so the route metadata lives here.
export const metadata: Metadata = {
	title: "Glosario",
	description:
		"Glosario de la operación del ducto: integridad, volumetría, mantenimiento y equipos, con búsqueda por concepto.",
}

export default function GlosarioLayout({ children }: { children: ReactNode }) {
	return <div className="gap-page flex min-w-0 flex-1 flex-col p-4">{children}</div>
}
