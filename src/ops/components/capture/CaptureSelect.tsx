"use client"

/**
 * Select used by every capture form: the shadcn Select (Base UI) styled to
 * match the neighboring text inputs (see FIELD_INPUT_CLASS in formKit).
 *
 * The trigger carries the field `id` so the existing <label htmlFor> keeps
 * naming the control. `items` is always passed so the trigger shows the
 * human label instead of the raw value.
 */

import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { MONO_STYLE, SELECT_TRIGGER_CLASS } from "./formKit"

export interface CaptureSelectItem {
	value: string
	label: string
}

interface CaptureSelectProps {
	id: string
	value: string
	onValueChange: (value: string) => void
	items: readonly CaptureSelectItem[]
	disabled?: boolean
	className?: string
}

export function CaptureSelect({
	id,
	value,
	onValueChange,
	items,
	disabled,
	className,
}: CaptureSelectProps) {
	return (
		<Select
			value={value}
			onValueChange={(next) => {
				if (next !== null) onValueChange(next)
			}}
			items={items}
			disabled={disabled}
		>
			<SelectTrigger id={id} className={cn(SELECT_TRIGGER_CLASS, className)} style={MONO_STYLE}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent alignItemWithTrigger={false} className="max-h-72">
				{items.map((item) => (
					<SelectItem key={item.value} value={item.value}>
						{item.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
}
