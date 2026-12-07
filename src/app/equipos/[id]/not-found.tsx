import Link from "next/link"

/** Shown when /equipos/[id] is not an equipment of the dataset. */
export default function EquipmentNotFound() {
	return (
		<div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-5 px-4 py-16 text-center">
			<p className="text-muted-foreground font-mono text-xs tracking-wide uppercase">
				404 · Equipo no encontrado
			</p>
			<p className="text-muted-foreground text-sm">
				El equipo solicitado no existe en el sistema. Revisa el identificador o búscalo en el
				tablero de mantenimiento.
			</p>
			<Link
				href="/mantenimiento"
				className="bg-background hover:border-primary inline-flex min-h-11 items-center rounded-md border px-4 text-sm font-medium transition-colors"
			>
				Volver a Mantenimiento
			</Link>
		</div>
	)
}
