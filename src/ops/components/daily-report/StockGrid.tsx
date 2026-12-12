/**
 * Stock at the close: one row per tank with its station, level, temperature,
 * volume, fill (bar plus figure) and the change since the previous close.
 * A compact table reads faster than a wall of cards and fits one screen.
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
import { ReportBlock, TABLE } from "./parts"

/** Fill above this share of the capacity reads as a high level. */
const HIGH_FILL_PCT = 85

interface StockGridProps {
	tanks: readonly TankClose[]
	totalM3: number
}

const NUMERIC_TH = cn(TABLE.th, "text-right")
const NUMERIC_CELL = cn(TABLE.cell, "tabular-nums md:text-right")

export function StockGrid({ tanks, totalM3 }: StockGridProps) {
	return (
		<ReportBlock
			id="bloque-stock"
			label="Stock al cierre"
			sublabel={`${tanks.length} estanques · ${formatM3(totalM3)} · variación contra el cierre anterior`}
		>
			<table className={TABLE.table}>
				<thead className={TABLE.head}>
					<tr>
						<th scope="col" className={TABLE.th}>
							Estanque
						</th>
						<th scope="col" className={TABLE.th}>
							Estación
						</th>
						<th scope="col" className={NUMERIC_TH}>
							Nivel
						</th>
						<th scope="col" className={NUMERIC_TH}>
							Temperatura
						</th>
						<th scope="col" className={NUMERIC_TH}>
							Volumen
						</th>
						<th scope="col" className={TABLE.th}>
							Llenado
						</th>
						<th scope="col" className={NUMERIC_TH}>
							Variación
						</th>
					</tr>
				</thead>
				<tbody className={TABLE.body}>
					{tanks.map((tank) => {
						const high = tank.fillPct >= HIGH_FILL_PCT
						return (
							<tr key={tank.tankId} className={TABLE.row}>
								<th
									scope="row"
									data-label="Estanque"
									className={cn(TABLE.cell, "text-left font-mono font-semibold whitespace-nowrap")}
								>
									{tank.tag}
								</th>
								<td data-label="Estación" className={TABLE.cell}>
									{tank.stationName}
								</td>
								<td data-label="Nivel" className={NUMERIC_CELL}>
									{formatMm(tank.levelMm)}
								</td>
								<td data-label="Temperatura" className={NUMERIC_CELL}>
									{formatTempF(tank.temperatureF)}
								</td>
								<td data-label="Volumen" className={cn(NUMERIC_CELL, "font-medium")}>
									{formatNumber(tank.closingM3)} m³
								</td>
								<td data-label="Llenado" className={TABLE.cell}>
									<span className="inline-flex items-center gap-2 align-middle">
										<span
											role="meter"
											aria-label={`Llenado de ${tank.tag}`}
											aria-valuemin={0}
											aria-valuemax={100}
											aria-valuenow={Math.round(tank.fillPct)}
											aria-valuetext={formatPct(tank.fillPct, 0)}
											className="bg-muted inline-block h-2 w-24 overflow-hidden rounded-full"
										>
											<span
												className={cn(
													"block h-full rounded-full",
													high ? "bg-ops-warning" : "bg-primary"
												)}
												style={{ width: `${Math.min(tank.fillPct, 100)}%` }}
											/>
										</span>
										<span
											className={cn(
												"w-24 whitespace-nowrap tabular-nums",
												high && "text-ops-warning font-medium"
											)}
										>
											{formatPct(tank.fillPct, 0)}
											{high && " · nivel alto"}
										</span>
									</span>
								</td>
								<td
									data-label="Variación"
									className={cn(
										NUMERIC_CELL,
										tank.deltaM3 === 0 ? "text-muted-foreground" : "font-medium"
									)}
								>
									{tank.deltaM3 === 0 ? "Sin variación" : `${formatSigned(tank.deltaM3)} m³`}
								</td>
							</tr>
						)
					})}
				</tbody>
			</table>
		</ReportBlock>
	)
}
