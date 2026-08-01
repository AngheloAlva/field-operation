import { WorkRequestsTable } from "@/components/work-requests/work-requests-table"

export const metadata = { title: "Solicitudes de trabajo — Operación en Terreno" }

export default function SolicitudesPage() {
	return (
		<div className="flex flex-1 flex-col gap-4 p-4">
			<header className="px-1">
				<h1 className="text-base font-semibold">Solicitudes de trabajo</h1>
				<p className="text-muted-foreground text-xs">
					El cierre del ciclo operativo: cada hallazgo convertido entra aquí como trabajo, no como
					reporte
				</p>
			</header>

			<WorkRequestsTable />
		</div>
	)
}
