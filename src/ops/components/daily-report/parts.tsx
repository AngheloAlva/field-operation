/**
 * Small shared pieces of the daily report screen.
 */

import type { ReactNode } from "react"

import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"
import { cn } from "@/ops/lib/cn"

interface ReportBlockProps {
	/** DOM id; «Requiere atención» links land here. */
	id: string
	label: string
	sublabel?: string
	actions?: ReactNode
	children: ReactNode
	className?: string
}

/** One block of the report: an anchored section inside the standard panel frame. */
export function ReportBlock({
	id,
	label,
	sublabel,
	actions,
	children,
	className,
}: ReportBlockProps) {
	return (
		<section id={id} aria-label={label} className={cn("scroll-mt-20", className)}>
			<InstrumentBezel label={label} sublabel={sublabel} actions={actions}>
				{children}
			</InstrumentBezel>
		</section>
	)
}

/**
 * Table classes that turn each row into a labelled card below `md`, so a
 * table stays readable on a phone without sideways scrolling. Every `td`
 * needs a `data-label` with its column name.
 */
export const TABLE = {
	table: "w-full text-sm max-md:block",
	head: "max-md:hidden",
	th: "text-muted-foreground px-4 py-2 text-left text-[13px] font-medium tracking-wide uppercase",
	body: "max-md:block",
	row: "border-t first:border-t-0 md:first:border-t max-md:flex max-md:flex-col max-md:gap-1.5 max-md:px-4 max-md:py-3",
	cell: "px-4 py-2.5 align-top max-md:p-0 max-md:before:text-muted-foreground max-md:before:mr-2 max-md:before:text-[13px] max-md:before:font-medium max-md:before:tracking-wide max-md:before:uppercase max-md:before:content-[attr(data-label)]",
} as const
