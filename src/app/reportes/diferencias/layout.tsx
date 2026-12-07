import type { Metadata } from "next"
import type { ReactNode } from "react"

// The page is a client component, so the route metadata lives here.
export const metadata: Metadata = {
	title: "Diferencias de custodia",
	description:
		"Diferencias de custodia por cargador entre la recepción y la entrega, por mes o acumuladas en el año, con su tolerancia.",
}

// The parent /reportes layout already pads the page.
export default function DiferenciasLayout({ children }: { children: ReactNode }) {
	return children
}
