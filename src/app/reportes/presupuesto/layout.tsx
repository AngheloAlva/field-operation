import type { Metadata } from "next"
import type { ReactNode } from "react"

// The page is a client component, so the route metadata lives here.
export const metadata: Metadata = {
	title: "Presupuesto vs real",
	description:
		"Serie mensual del volumen total transportado: presupuesto, programa y real, con el cumplimiento de cada mes cerrado.",
}

export default function PresupuestoLayout({ children }: { children: ReactNode }) {
	return children
}
