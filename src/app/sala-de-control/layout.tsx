import type { Metadata } from "next"
import type { ReactNode } from "react"

// The page is a client component, so the route metadata lives here.
export const metadata: Metadata = {
	title: "Sala de control",
	description:
		"Sala de control del oleoducto: diagrama de movimiento de crudo, balance volumétrico y control de la simulación.",
}

export default function SalaDeControlLayout({ children }: { children: ReactNode }) {
	return <>{children}</>
}
