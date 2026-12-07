import { AnomalyTray } from "@/components/tower/anomaly-tray"
import { ControlMap } from "@/components/tower/control-map"
import { KpiRow } from "@/components/tower/kpi-row"
import { RecentExecutions } from "@/components/tower/recent-executions"
import { TowerLiveDriver } from "@/components/tower/tower-live-driver"
import { pageTitle } from "@/lib/brand"

export const metadata = { title: { absolute: pageTitle("Torre de control") } }

export default function TorreDeControlPage() {
	return (
		<div className="flex flex-1 flex-col gap-4 p-4">
			<TowerLiveDriver />
			<header className="px-1">
				<h1 className="text-base font-semibold">Torre de control</h1>
				<p className="text-muted-foreground text-xs">
					Cumplimiento y verificación de presencia del día
				</p>
			</header>

			<KpiRow />

			<div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
				<ControlMap className="h-[420px] lg:h-[520px]" />
				<AnomalyTray className="h-[420px] lg:h-[520px]" />
			</div>

			<RecentExecutions />
		</div>
	)
}
