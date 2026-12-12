/**
 * DataTable — generic sortable table for the Mantenimiento board.
 *
 * Stateless / controlled: the parent owns sort state and sorts the rows.
 * ARIA: aria-sort on sortable headers. Row highlights via `rowVariant`
 * (overdue → critical tint, upcoming → warning tint). The wrapper scrolls
 * horizontally on narrow screens; a visible hint tells phone visitors.
 */

import type { ReactNode } from "react"
import { cn } from "@/ops/lib/cn"

export type SortDir = "asc" | "desc"

export type RowVariant = "default" | "overdue" | "upcoming"

export interface DataTableColumn<T extends object> {
	key: keyof T
	label: string
	sortable?: boolean
	render?: (row: T) => ReactNode
}

export interface DataTableProps<T extends object> {
	columns: DataTableColumn<T>[]
	rows: T[]
	sortKey?: keyof T
	sortDir?: SortDir
	onSort?: (key: keyof T) => void
	rowVariant?: (row: T) => RowVariant
	emptyLabel?: string
	caption?: string
	className?: string
	getRowKey?: (row: T) => string
}

const ROW_CLASSES: Record<RowVariant, string> = {
	default: "border-l-2 border-l-transparent",
	overdue: "bg-ops-critical-bg border-l-2 border-l-ops-critical",
	upcoming: "bg-ops-warning-bg border-l-2 border-l-ops-warning",
}

function SortIcon({ dir }: { dir?: SortDir }) {
	const glyph = dir === "asc" ? "↑" : dir === "desc" ? "↓" : "↕"
	return (
		<span
			aria-hidden="true"
			className={cn("ml-1 text-[13px]", dir ? "text-primary" : "text-muted-foreground")}
		>
			{glyph}
		</span>
	)
}

export function DataTable<T extends object>({
	columns,
	rows,
	sortKey,
	sortDir,
	onSort,
	rowVariant,
	emptyLabel = "Sin resultados",
	caption,
	className,
	getRowKey,
}: DataTableProps<T>) {
	return (
		<div className={cn("overflow-x-auto", className)}>
			<table className="w-full border-collapse text-sm">
				{caption && <caption className="sr-only">{caption}</caption>}
				<thead>
					<tr className="border-b">
						{columns.map((col) => {
							const sorted = sortKey === col.key ? sortDir : undefined
							const ariaSort =
								sorted === "asc"
									? "ascending"
									: sorted === "desc"
										? "descending"
										: col.sortable
											? "none"
											: undefined
							return (
								<th
									key={String(col.key)}
									scope="col"
									aria-sort={ariaSort}
									className="bg-muted/40 text-muted-foreground px-2.5 py-2.5 text-left text-[13px] font-medium tracking-wide whitespace-nowrap uppercase"
								>
									{col.sortable ? (
										<button
											type="button"
											onClick={() => onSort?.(col.key)}
											className="hover:text-foreground focus-visible:ring-primary inline-flex min-h-11 items-center uppercase focus-visible:ring-2 focus-visible:outline-none sm:min-h-9"
										>
											{col.label}
											<SortIcon dir={sorted} />
										</button>
									) : (
										col.label
									)}
								</th>
							)
						})}
					</tr>
				</thead>
				<tbody>
					{rows.length === 0 ? (
						<tr>
							<td colSpan={columns.length} className="text-muted-foreground px-3 py-6 text-center">
								<span className="text-[13px] tracking-wide uppercase">{emptyLabel}</span>
							</td>
						</tr>
					) : (
						rows.map((row, index) => (
							<tr
								key={getRowKey ? getRowKey(row) : index}
								className={cn(
									"hover:bg-muted/50 border-b transition-colors last:border-b-0",
									ROW_CLASSES[rowVariant ? rowVariant(row) : "default"]
								)}
							>
								{columns.map((col) => (
									<td key={String(col.key)} className="text-foreground px-2.5 py-2.5 text-sm">
										{col.render ? col.render(row) : String(row[col.key] ?? "")}
									</td>
								))}
							</tr>
						))
					)}
				</tbody>
			</table>
		</div>
	)
}

/** Hint shown below `sm` above a table that scrolls horizontally. */
export function TableScrollHint({ className }: { className?: string }) {
	return (
		<p className={cn("text-muted-foreground px-4 pt-2 text-[13px] sm:hidden", className)}>
			<span aria-hidden="true">← </span>
			Desliza para ver todas las columnas
			<span aria-hidden="true"> →</span>
		</p>
	)
}
