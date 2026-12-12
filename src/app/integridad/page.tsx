import { FlagBreakdown } from "@/components/integrity/flag-breakdown"
import { IntegrityKpis } from "@/components/integrity/integrity-kpis"
import { IntegrityByPerson, IntegrityByRoute } from "@/components/integrity/integrity-ranking"
import { FlagsTrendChart, IntegrityTrendChart } from "@/components/integrity/integrity-trend-charts"
import { InvestigationCases } from "@/components/integrity/investigation-cases"

export const metadata = { title: "Integridad" }

export default function IntegridadPage() {
	return (
		<div className="gap-page flex flex-1 flex-col p-4">
			<header className="px-1">
				<h1 className="text-base font-semibold">Panel de integridad</h1>
				<p className="text-muted-foreground text-xs">
					Dónde se concentran las banderas y qué rondas merecen revisión
				</p>
			</header>

			<IntegrityKpis />

			<div className="gap-y-page grid gap-x-4 lg:grid-cols-2">
				<IntegrityTrendChart />
				<FlagsTrendChart />
			</div>

			<div className="gap-y-page grid gap-x-4 lg:grid-cols-[minmax(0,1fr)_380px]">
				<InvestigationCases />
				<FlagBreakdown />
			</div>

			<div className="gap-y-page grid gap-x-4 lg:grid-cols-2">
				<IntegrityByPerson />
				<IntegrityByRoute />
			</div>
		</div>
	)
}
