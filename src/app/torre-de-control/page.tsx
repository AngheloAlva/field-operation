import { AnomalyTray } from "@/components/tower/anomaly-tray"
import { ControlMap } from "@/components/tower/control-map"
import { KpiRow } from "@/components/tower/kpi-row"
import { RecentExecutions } from "@/components/tower/recent-executions"
import { TowerLiveDriver } from "@/components/tower/tower-live-driver"
import { pageTitle } from "@/lib/brand"

export const metadata = { title: { absolute: pageTitle("Torre de control") } }

export default function TorreDeControlPage() {
	return (
		<div className="gap-page flex flex-1 flex-col p-4">
			<TowerLiveDriver />
			<header className="px-1">
				<h1 className="text-base font-semibold">Torre de control</h1>
				<p className="text-muted-foreground text-xs">
					Cumplimiento y verificación de presencia del día
				</p>
			</header>

			<KpiRow />

			<div className="gap-y-page grid gap-x-4 lg:grid-cols-[minmax(0,1fr)_340px]">
				{/* Stacked (below lg) the anomaly tray, where the tour starts, comes before the map;
				    on phones the map is shorter so the tray and KPIs are not pushed off screen. */}
				<ControlMap className="h-[320px] sm:h-[420px] lg:h-[520px]" />
				<AnomalyTray className="h-[420px] max-lg:order-first lg:h-[520px]" />
			</div>

			<RecentExecutions />
		</div>
	)
}
