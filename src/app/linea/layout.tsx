import type { Metadata } from "next"
import type { ReactNode } from "react"

// The page is a client component, so the route metadata lives here.
export const metadata: Metadata = {
	title: "Vista de la línea",
	description:
		"Vista general del ducto: progresiva con sus estaciones, inventario en tanques, equipos, protección catódica y órdenes de trabajo.",
}

export default function LineaLayout({ children }: { children: ReactNode }) {
	return <div className="gap-page flex min-w-0 flex-1 flex-col p-4">{children}</div>
}
