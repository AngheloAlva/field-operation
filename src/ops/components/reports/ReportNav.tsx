"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { REPORT_CARDS } from "./reportCatalog"

const STEP_LINK_CLASS =
	"bg-background text-foreground/75 hover:border-primary hover:text-foreground inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 text-[12px] font-medium transition-colors"

/**
 * Reports toolbar. Above every report page:
 *   - a back link to the /reportes index, and
 *   - previous/next steppers that walk the report catalog in order (they wrap
 *     around at both ends so a walkthrough can keep advancing).
 * Renders nothing on the /reportes index itself.
 */
export function ReportNav() {
	const pathname = usePathname()
	const index = REPORT_CARDS.findIndex(
		(card) => pathname === card.href || pathname.startsWith(`${card.href}/`)
	)
	if (index === -1) return null

	const total = REPORT_CARDS.length
	const current = REPORT_CARDS[index]
	const prev = REPORT_CARDS[(index - 1 + total) % total]
	const next = REPORT_CARDS[(index + 1) % total]

	return (
		<nav
			aria-label="Navegación entre reportes"
			className="flex flex-wrap items-center justify-between gap-2 px-1"
		>
			<Link href="/reportes" className={STEP_LINK_CLASS}>
				<span aria-hidden="true">←</span> Volver a Reportes
			</Link>

			<div className="flex items-center gap-2">
				<Link
					href={prev.href}
					aria-label={`Reporte anterior: ${prev.title}`}
					className={STEP_LINK_CLASS}
				>
					<span aria-hidden="true">‹</span>
					<span className="hidden sm:inline">{prev.title}</span>
				</Link>
				<span className="text-muted-foreground font-mono text-[12px] tabular-nums">
					{index + 1}/{total}
				</span>
				<Link
					href={next.href}
					aria-label={`Reporte siguiente: ${next.title}`}
					className={STEP_LINK_CLASS}
				>
					<span className="hidden sm:inline">{next.title}</span>
					<span aria-hidden="true">›</span>
				</Link>
			</div>
			<span className="sr-only">Reporte actual: {current.title}</span>
		</nav>
	)
}
