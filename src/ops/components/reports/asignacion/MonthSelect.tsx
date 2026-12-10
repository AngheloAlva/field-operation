"use client"

/** Month selector shared by the custody reports (values "YYYY-MM", labels in Spanish). */

import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import { monthLabel } from "./reportFormat"

interface MonthSelectProps {
	id: string
	months: string[]
	value: string | null
	onChange: (month: string) => void
}

export function MonthSelect({ id, months, value, onChange }: MonthSelectProps) {
	const items = months.map((m) => ({ value: m, label: monthLabel(m) }))
	return (
		<div className="flex items-center gap-2">
			<label htmlFor={id} className="text-muted-foreground text-xs font-medium">
				Mes
			</label>
			<Select
				value={value ?? ""}
				onValueChange={(next) => {
					if (next !== null) onChange(next)
				}}
				items={items}
			>
				<SelectTrigger id={id} className="min-h-11 rounded-lg bg-card">
					<SelectValue />
				</SelectTrigger>
				<SelectContent alignItemWithTrigger={false}>
					{items.map((item) => (
						<SelectItem key={item.value} value={item.value}>
							{item.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	)
}
