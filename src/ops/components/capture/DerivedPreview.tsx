/**
 * DerivedPreview — what the entry works out to, in the few figures the
 * operator needs. It is always rendered with the same rows (a dash while
 * there is nothing to show) and a reserved line for the warning, so typing
 * never moves the save button. The full calculation sits behind "Ver cálculo".
 */

export interface DerivedPreviewRow {
	label: string
	/** Null while the entry is incomplete: the row shows a dash. */
	value: string | null
}

interface DerivedPreviewProps {
	title?: string
	rows: DerivedPreviewRow[]
	/** Rows of the full calculation, shown on demand. */
	details?: DerivedPreviewRow[]
}

const EMPTY = "—"

function Rows({ rows }: { rows: DerivedPreviewRow[] }) {
	return (
		<dl className="grid grid-cols-2 gap-x-3 gap-y-2">
			{rows.map((row) => (
				<div key={row.label} className="min-w-0">
					<dt className="text-foreground/75 text-[13px]">{row.label}</dt>
					<dd className="mt-0.5 font-mono text-[15px] font-medium break-words tabular-nums">
						{row.value ?? EMPTY}
					</dd>
				</div>
			))}
		</dl>
	)
}

export function DerivedPreview({ title = "Resultado", rows, details }: DerivedPreviewProps) {
	return (
		<section aria-label={title} aria-live="polite" className="bg-muted/60 rounded-lg border p-3">
			<h3 className="mb-2 text-[13px] font-medium">{title}</h3>
			<Rows rows={rows} />
			{details && details.length > 0 && (
				<details className="mt-2">
					<summary className="text-primary flex min-h-9 cursor-pointer items-center text-[13px] font-medium">
						Ver cálculo
					</summary>
					<div className="pt-1">
						<Rows rows={details} />
					</div>
				</details>
			)}
		</section>
	)
}
