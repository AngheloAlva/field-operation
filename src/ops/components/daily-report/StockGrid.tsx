/**
 * Stock at the close: one cell per tank with its level, temperature, volume,
 * a fill bar and the change since the previous close.
 */

import { cn } from "@/ops/lib/cn"
import {
	formatM3,
	formatMm,
	formatNumber,
	formatPct,
	formatSigned,
	formatTempF,
} from "@/ops/lib/daily-report/format"
import type { TankClose } from "@/ops/lib/daily-report/types"
import { ReportBlock } from "./parts"

/** Fill above this share of the capacity reads as a high level. */
const HIGH_FILL_PCT = 85

interface StockGridProps {
	tanks: readonly TankClose[]
	totalM3: number
}

export function StockGrid({ tanks, totalM3 }: StockGridProps) {
	return (
		<ReportBlock
			id="bloque-stock"
			label="Stock al cierre"
			sublabel={`${tanks.length} estanques · ${formatM3(totalM3)} · variación contra el cierre anterior`}
		>
			<ul className="-mr-px -mb-px grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7">
				{tanks.map((tank) => {
					const high = tank.fillPct >= HIGH_FILL_PCT
					return (
						<li
							key={tank.tankId}
							className="flex min-w-0 flex-col gap-1.5 border-r border-b px-4 py-3"
						>
							<div className="min-w-0">
								<p className="truncate font-mono text-[13px] font-semibold" title={tank.tag}>
									{tank.tag}
								</p>
								<p className="text-muted-foreground truncate text-[13px]">{tank.stationName}</p>
							</div>
							<p className="flex items-baseline justify-between gap-2">
								<span className="text-lg leading-none font-semibold tabular-nums">
									{formatNumber(tank.closingM3)}
									<span className="text-muted-foreground ml-1 text-xs font-normal">m³</span>
								</span>
								<span
									className={cn(
										"text-xs font-medium tabular-nums",
										high ? "text-ops-warning" : "text-muted-foreground"
									)}
								>
									{formatPct(tank.fillPct, 0)}
								</span>
							</p>
							<div
								role="meter"
								aria-label={`Llenado de ${tank.tag}`}
								aria-valuemin={0}
								aria-valuemax={100}
								aria-valuenow={Math.round(tank.fillPct)}
								aria-valuetext={formatPct(tank.fillPct, 0)}
								className="bg-muted h-1.5 overflow-hidden rounded-full"
							>
								<div
									className={cn("h-full rounded-full", high ? "bg-ops-warning" : "bg-primary")}
									style={{ width: `${Math.min(tank.fillPct, 100)}%` }}
								/>
							</div>
							<dl className="grid gap-0.5 text-[13px] tabular-nums">
								<div className="flex justify-between gap-2">
									<dt className="text-muted-foreground">Nivel</dt>
									<dd>{formatMm(tank.levelMm)}</dd>
								</div>
								<div className="flex justify-between gap-2">
									<dt className="text-muted-foreground">Temperatura</dt>
									<dd>{formatTempF(tank.temperatureF)}</dd>
								</div>
								<div className="flex justify-between gap-2">
									<dt className="text-muted-foreground">Variación</dt>
									<dd className={tank.deltaM3 === 0 ? "text-muted-foreground" : "font-medium"}>
										{tank.deltaM3 === 0 ? "Sin variación" : `${formatSigned(tank.deltaM3)} m³`}
									</dd>
								</div>
							</dl>
						</li>
					)
				})}
			</ul>
		</ReportBlock>
	)
}
