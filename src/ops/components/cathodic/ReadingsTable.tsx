"use client"

/**
 * ReadingsTable — one row per cathodic point (latest reading, trend, level).
 *
 * Reuses the Mantenimiento DataTable. The PK cell is a real button (44 px touch
 * target on phones) that selects the point in the shared selection store, so
 * the map, the table and the detail panel stay in sync. Default sort: PK ascending.
 */

import { useCallback, useMemo, useState } from "react"
import { DataTable, TableScrollHint } from "@/ops/components/maintenance/DataTable"
import type { DataTableColumn, SortDir } from "@/ops/components/maintenance/DataTable"
import { StatusBadge } from "@/ops/components/ui/StatusBadge"
import type { StatusBadgeVariant } from "@/ops/components/ui/StatusBadge"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { ConceptInfo } from "@/ops/components/shared/ConceptInfo"
import { buildReadingTableRows, TrendFlag } from "@/ops/lib/integrity/selectors"
import type { ReadingTableRow } from "@/ops/lib/integrity/selectors"
import { AlertLevel, type PipelineWorld } from "@/ops/lib/domain"
import { useSelectionStore, useSelection, EntityType } from "@/ops/store/selectionStore"
import { cn } from "@/ops/lib/cn"
import { Sparkline } from "./Sparkline"
import { formatKm, formatPotential, levelLabel, trendLabel } from "./labels"

const LEVEL_BADGE: Record<string, StatusBadgeVariant> = {
	[AlertLevel.OK]: "ok",
	[AlertLevel.WARNING]: "warning",
	[AlertLevel.CRITICAL]: "critical",
}

export interface ReadingsTableProps {
	world: PipelineWorld
}

type SortKey = keyof ReadingTableRow

export function ReadingsTable({ world }: ReadingsTableProps) {
	const rows = useMemo(() => buildReadingTableRows(world), [world])
	const selectEntity = useSelectionStore((s) => s.selectEntity)
	const { selectedEntityId, selectedEntityType } = useSelection()

	const [sortKey, setSortKey] = useState<SortKey>("km")
	const [sortDir, setSortDir] = useState<SortDir>("asc")

	const handleSort = useCallback(
		(key: SortKey) => {
			if (key === sortKey) {
				setSortDir((d) => (d === "asc" ? "desc" : "asc"))
			} else {
				setSortKey(key)
				setSortDir("asc")
			}
		},
		[sortKey]
	)

	const sortedRows = useMemo(() => {
		const dir = sortDir === "asc" ? 1 : -1
		return [...rows].sort((a, b) => {
			const first = a[sortKey]
			const second = b[sortKey]
			if (typeof first === "number" && typeof second === "number") return (first - second) * dir
			return String(first).localeCompare(String(second)) * dir
		})
	}, [rows, sortKey, sortDir])

	const columns: DataTableColumn<ReadingTableRow>[] = useMemo(() => {
		const isSelected = (row: ReadingTableRow) =>
			selectedEntityId === row.pointKey && selectedEntityType === EntityType.CATHODIC_POINT
		return [
			{
				key: "km",
				label: "PK (km)",
				sortable: true,
				render: (row) => (
					<button
						type="button"
						aria-pressed={isSelected(row)}
						aria-label={`Ver historial del punto PK ${formatKm(row.km)}`}
						onClick={() => selectEntity(row.pointKey, EntityType.CATHODIC_POINT)}
						className={cn(
							"focus-visible:ring-primary -mx-2 inline-flex min-h-11 items-center rounded-md px-2 font-mono tabular-nums focus-visible:ring-2 focus-visible:outline-none sm:min-h-8",
							isSelected(row)
								? "bg-primary/10 text-primary font-semibold"
								: "hover:bg-muted text-foreground"
						)}
					>
						{formatKm(row.km)}
					</button>
				),
			},
			{
				key: "latestPotentialV",
				label: "Potencial",
				sortable: true,
				render: (row) => (
					<span className="font-mono whitespace-nowrap tabular-nums">
						{formatPotential(row.latestPotentialV)}
					</span>
				),
			},
			{
				key: "level",
				label: "Nivel",
				render: (row) => (
					<StatusBadge
						variant={LEVEL_BADGE[row.level] ?? "warning"}
						label={levelLabel(row.level, row.latestPotentialV)}
						className="whitespace-nowrap"
					/>
				),
			},
			{
				key: "sparkleSeries",
				label: "Tendencia",
				render: (row) => (
					<Sparkline
						series={Array.from(row.sparkleSeries)}
						degrading={row.trend === TrendFlag.DEGRADING}
						label={`Evolución del potencial en el punto PK ${formatKm(row.km)}`}
					/>
				),
			},
			{
				key: "trend",
				label: "Evolución",
				render: (row) => (
					<span
						className={cn(
							"font-mono text-[12px] whitespace-nowrap",
							row.trend === TrendFlag.DEGRADING ? "text-ops-critical" : "text-muted-foreground"
						)}
					>
						{row.trend === TrendFlag.DEGRADING && <span aria-hidden="true">{row.trend} </span>}
						{trendLabel(row.trend)}
					</span>
				),
			},
		]
	}, [selectedEntityId, selectedEntityType, selectEntity])

	return (
		<InstrumentBezel
			label="Lecturas catódicas"
			sublabel={`${sortedRows.length} ${sortedRows.length === 1 ? "punto" : "puntos"}`}
		>
			<div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-2 text-[11px] font-medium tracking-wide uppercase">
				<span className="flex items-center gap-1">
					Potencial catódico
					<ConceptInfo term="potencial-catodico" label="Potencial catódico" />
				</span>
				<span className="flex items-center gap-1">
					Tendencia
					<ConceptInfo term="tendencia-degradacion" label="Tendencia" />
				</span>
			</div>
			<TableScrollHint />
			<DataTable<ReadingTableRow>
				columns={columns}
				rows={sortedRows}
				sortKey={sortKey}
				sortDir={sortDir}
				onSort={handleSort}
				getRowKey={(row) => row.pointKey}
				emptyLabel="Sin lecturas catódicas"
				caption="Último potencial medido en cada punto de protección catódica"
			/>
		</InstrumentBezel>
	)
}
