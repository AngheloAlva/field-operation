import type { Metadata } from "next"
import type { ReactNode } from "react"

// The page is a client component, so the route metadata lives here.
export const metadata: Metadata = {
	title: "Detenciones de línea",
	description:
		"Eventos de detención del ducto: horas detenidas por mes y por responsable (operador, cargador o compartida).",
}

export default function DetencionesLayout({ children }: { children: ReactNode }) {
	return children
}
