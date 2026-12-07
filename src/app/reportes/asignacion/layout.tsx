import type { Metadata } from "next"
import type { ReactNode } from "react"

// The page is a client component, so the route metadata lives here.
export const metadata: Metadata = {
	title: "Asignación",
	description:
		"Asignación mensual por cargador: volumen recibido y entregado, participación en la entrega y diferencia en tránsito.",
}

// The parent /reportes layout already pads the page.
export default function AsignacionLayout({ children }: { children: ReactNode }) {
	return children
}
