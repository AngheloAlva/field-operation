/** Month selector shared by the custody reports (values "YYYY-MM", labels in Spanish). */

import { monthLabel } from "./reportFormat"

interface MonthSelectProps {
	id: string
	months: string[]
	value: string | null
	onChange: (month: string) => void
}

export function MonthSelect({ id, months, value, onChange }: MonthSelectProps) {
	return (
		<div className="flex items-center gap-2">
			<label htmlFor={id} className="text-muted-foreground text-xs font-medium">
				Mes
			</label>
			<select
				id={id}
				value={value ?? ""}
				onChange={(e) => onChange(e.target.value)}
				className="bg-card focus-visible:ring-ring/50 min-h-11 rounded-lg border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
			>
				{months.map((m) => (
					<option key={m} value={m}>
						{monthLabel(m)}
					</option>
				))}
			</select>
		</div>
	)
}
