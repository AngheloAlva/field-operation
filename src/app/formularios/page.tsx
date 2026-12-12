import { DemoEditsNotice } from "@/components/demo-edits-notice"
import { FormsBuilder } from "@/components/forms/forms-builder"

export const metadata = { title: "Formularios" }

export default function FormulariosPage() {
	return (
		<div className="gap-page flex flex-1 flex-col p-4">
			<header className="px-1">
				<h1 className="text-base font-semibold">Constructor de checklists</h1>
				<p className="text-muted-foreground text-xs">
					Definición de formularios sin escribir código: ítems, tipo, obligatoriedad y criticidad
				</p>
			</header>

			<DemoEditsNotice />

			<FormsBuilder />
		</div>
	)
}
