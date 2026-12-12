import type { Metadata } from "next"
import type { ReactNode } from "react"

// The page is a client component, so the route metadata lives here.
export const metadata: Metadata = {
	title: "Protección catódica",
	description:
		"Monitoreo de protección catódica: potenciales medidos a lo largo de la línea, umbrales NACE y tendencias por punto.",
}

export default function ProteccionCatodicaLayout({ children }: { children: ReactNode }) {
	return <div className="gap-page flex min-w-0 flex-1 flex-col p-4">{children}</div>
}
