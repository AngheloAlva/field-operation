"use client"

import { cn } from "@/lib/utils"
import { useAppStore } from "@/lib/store"
import { selectIntegrityOverview, selectInvestigationCases } from "@/lib/store/selectors"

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

/** Aggregate integrity indicators over the whole observation window (§6.3). */
export function IntegrityKpis() {
	const overview = useAppStore(selectIntegrityOverview)
	const cases = useAppStore(selectInvestigationCases)

	const cleanPercent = overview.cleanShare !== null ? Math.round(overview.cleanShare * 100) : null

	return (
		<section
			aria-label="Indicadores de integridad"
			className="bg-card grid grid-cols-2 divide-y rounded-xl border sm:grid-cols-3 sm:divide-x md:divide-y-0 xl:grid-cols-6"
		>
			<Kpi
				label="Integridad promedio"
				value={overview.averageIntegrity ?? "—"}
				suffix={overview.averageIntegrity !== null ? "/100" : undefined}
				valueClassName={
					overview.averageIntegrity !== null && overview.averageIntegrity < 80
						? "text-amber-600 dark:text-amber-400"
						: undefined
				}
			/>
			<Kpi label="Rondas evaluadas" value={overview.scoredCount} />
			<Kpi
				label="Sin banderas"
				value={cleanPercent ?? "—"}
				suffix={cleanPercent !== null ? "%" : undefined}
			/>
			<Kpi label="Banderas totales" value={overview.flagCount} />
			<Kpi
				label="Banderas graves"
				value={overview.severeFlagCount}
				valueClassName={
					overview.severeFlagCount > 0 ? "text-red-600 dark:text-red-400" : undefined
				}
			/>
			<Kpi
				label="Casos para investigar"
				value={cases.length}
				valueClassName={cases.length > 0 ? "text-red-600 dark:text-red-400" : undefined}
			/>
		</section>
	)
}
