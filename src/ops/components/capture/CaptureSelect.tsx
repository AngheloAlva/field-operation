"use client"

/**
 * The one select of the operations screens: the shadcn Select (Base UI),
 * styled by default to match the neighboring text inputs of a capture form
 * (see FIELD_INPUT_CLASS in formKit). Inline rows and table cells pass their
 * own `triggerClassName`.
 *
 * The trigger carries the field `id` so an existing <label htmlFor> keeps
 * naming the control. `items` is always passed so the trigger shows the
 * human label instead of the raw value, and a long label is cut with an
 * ellipsis instead of widening the form.
 */

import type { ComponentProps } from "react"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { SELECT_TRIGGER_CLASS } from "./formKit"

export interface CaptureSelectItem {
	value: string
	label: string
}

type TriggerProps = ComponentProps<typeof SelectTrigger>

interface CaptureSelectProps {
	id?: string
	/** Names the control when no visible <label> points at `id`. */
	ariaLabel?: string
	/** An empty string means nothing is chosen yet: the placeholder shows. */
	value: string
	onValueChange: (value: string) => void
	items: readonly CaptureSelectItem[]
	placeholder?: string
	disabled?: boolean
	/** Added to the default form-field trigger. */
	className?: string
	/** Replaces the default form-field trigger look (inline rows, table cells). */
	triggerClassName?: string
	onOpenChange?: (open: boolean) => void
	onTriggerKeyDown?: TriggerProps["onKeyDown"]
	onTriggerFocus?: TriggerProps["onFocus"]
	onTriggerBlur?: TriggerProps["onBlur"]
}

export function CaptureSelect({
	id,
	ariaLabel,
	value,
	onValueChange,
	items,
	placeholder,
	disabled,
	className,
	triggerClassName,
	onOpenChange,
	onTriggerKeyDown,
	onTriggerFocus,
	onTriggerBlur,
}: CaptureSelectProps) {
	return (
		<Select
			value={value === "" ? null : value}
			onValueChange={(next) => {
				if (next !== null) onValueChange(next)
			}}
			onOpenChange={onOpenChange}
			items={items}
			disabled={disabled}
		>
			<SelectTrigger
				id={id}
				aria-label={ariaLabel}
				onKeyDown={onTriggerKeyDown}
				onFocus={onTriggerFocus}
				onBlur={onTriggerBlur}
				className={cn("min-w-0", triggerClassName ?? SELECT_TRIGGER_CLASS, className)}
			>
				<SelectValue className="min-w-0" placeholder={placeholder}>
					{(current: string | null) => (
						<span className="truncate">
							{items.find((item) => item.value === current)?.label ?? placeholder}
						</span>
					)}
				</SelectValue>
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
