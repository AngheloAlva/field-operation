"use client"

/**
 * Balance y custodia del período — the analysis blocks that used to sit at
 * the bottom of Sala de control: hourly balance, compliance per cargador and
 * custody transfer difference. They answer "how did the period go", which is
 * a report question, so they live with the reports.
 *
 * The custody block keeps its anchor: the custody chip of the line diagram
 * links straight to it.
 * Route metadata lives in layout.tsx because this page is a client component.
 */

import { useMemo } from "react"
import { useWorldData } from "@/ops/hooks/useWorldData"
import { BalancePanel } from "@/ops/components/control-room/BalancePanel"
import { selectCurrentPeriodTargets } from "@/ops/components/control-room/currentTargets"
import {
	CUSTODY_DIFF_ANCHOR,
	CustodyDiffPanel,
} from "@/ops/components/control-room/CustodyDiffPanel"
import { WaterfallChart } from "@/ops/components/control-room/WaterfallChart"
import { ReportHeader } from "@/ops/components/reports/asignacion/ReportHeader"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"

export default function OperacionReportPage() {
	const { world } = useWorldData()

	const waterfallInputs = useMemo(() => {
		if (!world) return []
		const currentTargets = selectCurrentPeriodTargets(world.volumeTargets)
		return world.shippers.map((shipper) => {
			const targets = currentTargets.filter((target) => target.shipperId === shipper.id)
			return {
				shipperId: shipper.id,
				name: shipper.name,
				real: targets.reduce((sum, target) => sum + (target.realM3 ?? 0), 0),
				programa: targets.reduce((sum, target) => sum + target.programM3, 0),
				presupuesto: targets.reduce((sum, target) => sum + target.budgetM3, 0),
			}
		})
	}, [world])

	if (!world) return null

	return (
		<div className="gap-page flex flex-col">
			<ReportHeader title="Balance y custodia del período" />

			<div className="gap-y-page grid grid-cols-1 gap-x-4 lg:grid-cols-2">
				<InstrumentBezel label="Balance horario">
					<BalancePanel movements={world.movements} />
				</InstrumentBezel>
				<InstrumentBezel label="Cumplimiento por cargador">
					<WaterfallChart inputs={waterfallInputs} hideTitle />
				</InstrumentBezel>
			</div>

			{/* The id is the anchor the custody chip of the line diagram navigates to. */}
			<div id={CUSTODY_DIFF_ANCHOR} className="scroll-mt-32">
				<InstrumentBezel
					label="Diferencia de custodia Recepción ↔ Entrega"
					sublabel="Transferencia de custodia · por cargador"
				>
					<CustodyDiffPanel
						custodyDifferences={world.custodyDifferences}
						shippers={world.shippers}
					/>
				</InstrumentBezel>
			</div>
		</div>
	)
}
