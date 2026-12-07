"use client"

/**
 * MaintenanceBoard — intersection-filtered table of maintenance tasks.
 *
 * Filters: tree selection (selectionStore) AND status chips (vencida / próxima /
 * al día) AND free-text search (equipment tag / name, debounced 150 ms).
 * Sortable columns: estado, criticidad, horas de operación.
 * Default sort: priority score, descending.
 * Row tint: overdue → critical, upcoming → warning.
 * Overrides come from maintenanceStore; `now` is the demo date from the page.
 */

import { TASK_STATUS_LABELS } from "./labels"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { PipelineWorld } from "@/ops/lib/domain"
import {
	deriveMaintenanceBoardRows,
	filterMaintenanceBoardRows,
	TaskStatus,
} from "@/ops/lib/maintenance/selectors"
import type { MaintenanceBoardRow } from "@/ops/lib/maintenance/selectors"
import { useMaintenanceStore } from "@/ops/store/maintenanceStore"
import { useSelectionStore, EntityType } from "@/ops/store/selectionStore"
import { StatusBadge } from "@/ops/components/ui/StatusBadge"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { ConceptInfo } from "@/ops/components/shared/ConceptInfo"
import { CrossNavLinks } from "@/ops/components/shared/CrossNavLinks"
import { shortStationName } from "@/ops/components/shared/stationName"
import { cn } from "@/ops/lib/cn"
import type { ResolvedEntity } from "@/ops/lib/domain/resolveEntity"
import { DataTable, TableScrollHint } from "./DataTable"
import type { DataTableColumn, RowVariant } from "./DataTable"
import { CRITICALITY_LABELS, FREQUENCY_LABELS, LOCALE, labelOf } from "./labels"

function taskLabel(taskName: string, equipmentName: string): string {
	const prefix = `${equipmentName} — `
	return taskName.startsWith(prefix) ? taskName.slice(prefix.length) : taskName
}

const COLUMNS: DataTableColumn<MaintenanceBoardRow>[] = [
	{
		key: "equipmentTag",
		label: "Equipo",
		render: (row) => (
			<span className="grid min-w-44 leading-tight">
				<span className="text-foreground font-mono text-[13px] whitespace-nowrap tabular-nums">
					{row.equipmentTag}
				</span>
				<span className="text-muted-foreground text-[12px] whitespace-nowrap">
					{row.equipmentName}
				</span>
			</span>
		),
	},
	{
		key: "stationName",
		label: "Estación",
		render: (row) => (
			<span className="text-muted-foreground text-[13px] whitespace-nowrap">
				{shortStationName(row.stationName)}
			</span>
		),
	},
	{
		key: "taskName",
		label: "Tarea",
		// Task names repeat the equipment name ("<equipo> — Mantenimiento 1"); the
		// equipment column already shows it, so keep only the task part here.
		render: (row) => (
			<span className="text-foreground text-[13px] whitespace-nowrap">
				{taskLabel(row.taskName, row.equipmentName)}
			</span>
		),
	},
	{
		key: "taskStatus",
		label: "Estado",
		sortable: true,
		render: (row) => (
			<StatusBadge
				variant={
					row.taskStatus === TaskStatus.OVERDUE
						? "overdue"
						: row.taskStatus === TaskStatus.UPCOMING
							? "upcoming"
							: "ok"
				}
				label={(TASK_STATUS_LABELS[row.taskStatus] ?? row.taskStatus).toUpperCase()}
			/>
		),
	},
	{
		key: "frequency",
		label: "Frecuencia",
		render: (row) => (
			<span className="text-muted-foreground text-[13px] whitespace-nowrap">
				{labelOf(FREQUENCY_LABELS, row.frequency)}
			</span>
		),
	},
	{
		key: "criticality",
		label: "Criticidad",
		sortable: true,
		render: (row) => (
			<span className="text-muted-foreground text-[13px]">
				{labelOf(CRITICALITY_LABELS, row.criticality)}
			</span>
		),
	},
	{
		key: "operatingHours",
		label: "Horas de operación",
		sortable: true,
		render: (row) => (
			<span className="text-foreground font-mono text-[13px] tabular-nums">
				{row.operatingHours.toLocaleString(LOCALE)}
			</span>
		),
	},
	{
		key: "nextDueDate",
		label: "Próxima fecha",
		render: (row) => (
			<span className="text-muted-foreground font-mono text-[13px] whitespace-nowrap tabular-nums">
				{row.nextDueDate || "—"}
			</span>
		),
	},
]

const STATUS_CHIPS: Array<{
	status: string
	label: string
	variant: "overdue" | "upcoming" | "ok"
}> = [
	{ status: TaskStatus.OVERDUE, label: "Vencida", variant: "overdue" },
	{ status: TaskStatus.UPCOMING, label: "Próxima", variant: "upcoming" },
	{ status: TaskStatus.OK, label: "Al día", variant: "ok" },
]

type SortKey = keyof MaintenanceBoardRow
type SortDir = "asc" | "desc"

const CRITICALITY_ORDER: Record<string, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 }
const STATUS_ORDER: Record<string, number> = { OVERDUE: 2, UPCOMING: 1, OK: 0 }

function sortRows(
	rows: MaintenanceBoardRow[],
	key: SortKey | null,
	dir: SortDir
): MaintenanceBoardRow[] {
	const sorted = [...rows]
	sorted.sort((a, b) => {
		let cmp: number
		if (key === "taskStatus") {
			cmp = (STATUS_ORDER[a.taskStatus] ?? 0) - (STATUS_ORDER[b.taskStatus] ?? 0)
		} else if (key === "criticality") {
			cmp = (CRITICALITY_ORDER[a.criticality] ?? 0) - (CRITICALITY_ORDER[b.criticality] ?? 0)
		} else if (key === "operatingHours") {
			cmp = a.operatingHours - b.operatingHours
		} else {
			// Default: priority score, always descending.
			return b.priorityScore - a.priorityScore
		}
		return dir === "asc" ? cmp : -cmp
	})
	return sorted
}

interface MaintenanceBoardProps {
	world: PipelineWorld
	/** Reference date (ISO YYYY-MM-DD): the demo date, not the real clock. */
	now: string
}

export function MaintenanceBoard({ world, now }: MaintenanceBoardProps) {
	const overrides = useMaintenanceStore((s) => s.overrides)
	const activeBoardFilter = useMaintenanceStore((s) => s.activeBoardFilter)
	const setBoardFilter = useMaintenanceStore((s) => s.setBoardFilter)

	const selectedEntityId = useSelectionStore((s) => s.selectedEntityId)
	const selectedEntityType = useSelectionStore((s) => s.selectedEntityType)

	const [activeStatuses, setActiveStatuses] = useState<string[]>([])
	const [searchInput, setSearchInput] = useState("")
	const [debouncedSearch, setDebouncedSearch] = useState("")
	const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

	useEffect(
		() => () => {
			if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
		},
		[]
	)

	function handleSearchChange(value: string) {
		setSearchInput(value)
		if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
		debounceTimerRef.current = setTimeout(() => setDebouncedSearch(value), 150)
	}

	const [sortKey, setSortKey] = useState<SortKey | null>(null)
	const [sortDir, setSortDir] = useState<SortDir>("desc")

	function handleSort(key: SortKey) {
		if (sortKey === key) {
			setSortDir((prev) => (prev === "asc" ? "desc" : "asc"))
		} else {
			setSortKey(key)
			setSortDir("desc")
		}
	}

	function toggleStatusChip(status: string) {
		setActiveStatuses((prev) =>
			prev.includes(status) ? prev.filter((s) => s !== status) : [...prev, status]
		)
	}

	// Entity for CrossNavLinks when an equipment is selected.
	const equipmentEntity: ResolvedEntity | null = useMemo(() => {
		if (selectedEntityType !== EntityType.EQUIPMENT || !selectedEntityId) return null
		const eq = world.equipment.find((e) => e.id === selectedEntityId)
		if (!eq) return null
		return { id: eq.id, type: EntityType.EQUIPMENT, stationId: eq.stationId }
	}, [selectedEntityId, selectedEntityType, world.equipment])

	const allRows = useMemo(
		() => deriveMaintenanceBoardRows(world, now, overrides),
		[world, now, overrides]
	)

	// An equipment selection (selectionStore) takes precedence over the store
	// filter; station / category selections clear selectionStore in the tree, so
	// activeBoardFilter is then the sole source.
	const effectiveFilter = useMemo(() => {
		const selectionFilter =
			selectedEntityId && selectedEntityType === EntityType.EQUIPMENT
				? {
						selectionId: selectedEntityId,
						selectionLevel: "equipment" as const,
						stationId: activeBoardFilter.stationId,
						selectionEquipmentType: activeBoardFilter.selectionEquipmentType,
					}
				: {
						selectionId: activeBoardFilter.selectionId,
						selectionLevel: activeBoardFilter.selectionLevel,
						stationId: activeBoardFilter.stationId,
						selectionEquipmentType: activeBoardFilter.selectionEquipmentType,
					}

		return {
			...selectionFilter,
			statusFilter: activeStatuses.length > 0 ? activeStatuses : undefined,
			searchText: debouncedSearch.trim() || undefined,
		}
	}, [selectedEntityId, selectedEntityType, activeBoardFilter, activeStatuses, debouncedSearch])

	const filteredRows = useMemo(
		() =>
			filterMaintenanceBoardRows(
				allRows,
				effectiveFilter as Parameters<typeof filterMaintenanceBoardRows>[1]
			),
		[allRows, effectiveFilter]
	)

	const sortedRows = useMemo(
		() => sortRows(filteredRows, sortKey, sortDir),
		[filteredRows, sortKey, sortDir]
	)

	const rowVariant = useCallback((row: MaintenanceBoardRow): RowVariant => {
		if (row.taskStatus === TaskStatus.OVERDUE) return "overdue"
		if (row.taskStatus === TaskStatus.UPCOMING) return "upcoming"
		return "default"
	}, [])

	const resetFilter = useCallback(() => {
		setBoardFilter({})
		setActiveStatuses([])
		setSearchInput("")
		setDebouncedSearch("")
	}, [setBoardFilter])

	const hasActiveFilter =
		activeBoardFilter.selectionId || activeStatuses.length > 0 || debouncedSearch.trim()

	return (
		<InstrumentBezel
			label="Tablero de tareas"
			sublabel={`${sortedRows.length} ${sortedRows.length === 1 ? "tarea" : "tareas"}`}
		>
			<div className="flex flex-col">
				<div className="flex flex-col gap-2 border-b px-4 py-3">
					<div className="flex flex-wrap items-center gap-3">
						<span className="text-muted-foreground flex items-center gap-1 text-[11px] font-medium tracking-wide uppercase">
							Criticidad <ConceptInfo term="criticidad" label="Criticidad" />
						</span>
						<span className="text-muted-foreground flex items-center gap-1 text-[11px] font-medium tracking-wide uppercase">
							Frecuencia <ConceptInfo term="frecuencia-mantenimiento" label="Frecuencia" />
						</span>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						{STATUS_CHIPS.map(({ status, label, variant }) => (
							<button
								key={status}
								type="button"
								onClick={() => toggleStatusChip(status)}
								aria-pressed={activeStatuses.includes(status)}
								className={cn(
									"focus-visible:ring-primary inline-flex min-h-11 items-center rounded-full transition-opacity focus-visible:ring-2 focus-visible:outline-none sm:min-h-8",
									activeStatuses.includes(status) ? "opacity-100" : "opacity-50"
								)}
							>
								<StatusBadge variant={variant} label={label} />
							</button>
						))}

						<input
							type="search"
							value={searchInput}
							onChange={(e) => handleSearchChange(e.target.value)}
							placeholder="Buscar equipo…"
							aria-label="Buscar equipo"
							className={cn(
								"bg-background min-h-11 w-full rounded-md border px-3 font-mono text-[13px] sm:ml-auto sm:min-h-9 sm:w-56",
								"placeholder:text-muted-foreground focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none"
							)}
						/>

						{hasActiveFilter && (
							<button
								type="button"
								onClick={resetFilter}
								className="text-muted-foreground hover:text-foreground min-h-11 px-2 text-[12px] font-medium tracking-wide uppercase sm:min-h-8"
							>
								Limpiar
							</button>
						)}
					</div>
				</div>

				{equipmentEntity && (
					<div className="border-b px-4 pb-3">
						<CrossNavLinks entity={equipmentEntity} exclude={["maintenance"]} />
					</div>
				)}

				<TableScrollHint />
				<DataTable<MaintenanceBoardRow>
					columns={COLUMNS}
					rows={sortedRows}
					sortKey={sortKey ?? undefined}
					sortDir={sortDir}
					onSort={handleSort}
					rowVariant={rowVariant}
					getRowKey={(row) => `${row.planId}:${row.taskId}`}
					emptyLabel="Sin tareas para los filtros seleccionados"
					caption="Tablero de tareas de mantenimiento"
				/>
			</div>
		</InstrumentBezel>
	)
}
