"use client"

import { cn } from "@/lib/utils"
import { useAppStore } from "@/lib/store"
import {
	selectAverageIntegrity,
	selectOpenFindingsCount,
	selectTodayBuckets,
} from "@/lib/store/selectors"

function Kpi({
	label,
	value,
	suffix,
	valueClassName,
}: {
	label: string
	value: string | number
	suffix?: string
	valueClassName?: string
}) {
	return (
		<div className="flex flex-col gap-1 px-4 py-3">
			<span className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
				{label}
			</span>
			<span className={cn("text-2xl leading-none font-semibold tabular-nums", valueClassName)}>
				{value}
				{suffix ? (
					<span className="text-muted-foreground ml-0.5 text-sm font-normal">{suffix}</span>
				) : null}
			</span>
		</div>
	)
}

/** Today's compliance indicators (§6.1). Quiet by design: color only where it means something. */
export function KpiRow() {
	const buckets = useAppStore(selectTodayBuckets)
	const averageIntegrity = useAppStore(selectAverageIntegrity)
	const openFindings = useAppStore(selectOpenFindingsCount)

	return (
		<section
			aria-label="Indicadores del día"
			className="bg-card grid grid-cols-2 divide-y rounded-xl border sm:grid-cols-3 sm:divide-x md:divide-y-0 xl:grid-cols-6"
		>
			<Kpi label="Programadas" value={buckets.programadas} />
			<Kpi label="Completadas" value={buckets.completadas} />
			<Kpi label="En curso" value={buckets.enCurso} />
			<Kpi
				label="Vencidas"
				value={buckets.vencidas}
				valueClassName={buckets.vencidas > 0 ? "text-red-600 dark:text-red-400" : undefined}
			/>
			<Kpi
				label="Integridad promedio"
				value={averageIntegrity ?? "—"}
				suffix={averageIntegrity !== null ? "/100" : undefined}
				valueClassName={
					averageIntegrity !== null && averageIntegrity < 80
						? "text-amber-600 dark:text-amber-400"
						: undefined
				}
			/>
			<Kpi
				label="Hallazgos abiertos"
				value={openFindings}
				valueClassName={openFindings > 0 ? "text-amber-600 dark:text-amber-400" : undefined}
			/>
		</section>
	)
}
