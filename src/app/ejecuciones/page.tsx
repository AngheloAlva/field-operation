import { ExecutionsTable } from "@/components/executions/executions-table"

export const metadata = { title: "Ejecuciones — Operación en Terreno" }

export default async function EjecucionesPage({
	searchParams,
}: {
	searchParams: Promise<{ ruta?: string; persona?: string }>
}) {
	// The integrity panel links here pre-filtered by route or person.
	const { ruta, persona } = await searchParams

	return (
		<div className="flex flex-1 flex-col gap-4 p-4">
			<header className="px-1">
				<h1 className="text-base font-semibold">Ejecuciones</h1>
				<p className="text-muted-foreground text-xs">
					Rondas registradas con su estado, veredicto e índice de integridad
				</p>
			</header>

			<ExecutionsTable initialRouteId={ruta} initialPersonId={persona} />
		</div>
	)
}
