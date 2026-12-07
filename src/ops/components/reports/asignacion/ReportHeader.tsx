/** Header shared by the custody reports: title, glossary hint and data-cut subtitle. */

import { DEMO_TODAY } from "@/lib/seed/random"
import { formatDate } from "@/ops/components/cathodic/labels"
import { ConceptInfo } from "@/ops/components/shared/ConceptInfo"
import { ConceptHintBadge } from "@/ops/components/shared/ConceptHintBadge"

export function ReportHeader({ title }: { title: string }) {
	return (
		<header className="flex flex-wrap items-center justify-between gap-3 px-1">
			<div>
				<div className="flex items-center gap-1.5">
					<h1 className="text-base font-semibold">{title}</h1>
					<ConceptInfo term="cargador" label="Cargador" />
				</div>
				<p className="text-muted-foreground mt-0.5 text-xs">
					Recepción (Paso Alto) → Entrega (Terminal Costa) · datos al {formatDate(DEMO_TODAY)}
				</p>
			</div>
			<ConceptHintBadge />
		</header>
	)
}
