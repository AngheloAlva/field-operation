import type { Metadata } from "next"
import type { ReactNode } from "react"

// The page is a client component, so the route metadata lives here.
export const metadata: Metadata = {
	title: "Informe diario",
	description:
		"Informe diario de la Sala de Control: resumen de las últimas 24 horas, stock al cierre, novedades operacionales, trabajos, personal en planta y observaciones.",
}

export default function InformeDiarioLayout({ children }: { children: ReactNode }) {
	return <>{children}</>
}
