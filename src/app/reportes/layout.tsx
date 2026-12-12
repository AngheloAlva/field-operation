import type { Metadata } from "next"
import type { ReactNode } from "react"
import { ReportNav } from "@/ops/components/reports/ReportNav"

export const metadata: Metadata = {
	title: { default: "Reportes", template: "%s · Reportes" },
	description:
		"Reportes del ducto: asignación por cargador, presupuesto vs real, diferencias de custodia y detenciones de línea, alimentados por la serie mensual del sistema.",
}

export default function ReportesLayout({ children }: { children: ReactNode }) {
	return (
		<div className="gap-page flex min-w-0 flex-1 flex-col p-4">
			{/* Back to index + prev/next stepper (renders nothing on the index). */}
			<ReportNav />
			{children}
		</div>
	)
}
