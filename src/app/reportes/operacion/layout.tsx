import type { Metadata } from "next"
import type { ReactNode } from "react"

// The page is a client component, so the route metadata lives here.
export const metadata: Metadata = {
	title: "Balance y custodia del período",
	description:
		"Balance por hora, cumplimiento del programa por cargador y diferencia de custodia entre la recepción y la entrega.",
}

// The parent /reportes layout already pads the page.
export default function OperacionLayout({ children }: { children: ReactNode }) {
	return children
}
