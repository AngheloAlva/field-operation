import { ValueSourceBadge, ValueSourceKind } from "./ValueSourceBadge"
import { MONO_STYLE } from "./formKit"

export interface DerivedPreviewRow {
	label: string
	value: string
}

interface DerivedPreviewProps {
	title?: string
	rows: DerivedPreviewRow[]
}

export function DerivedPreview({ title = "Vista previa viva", rows }: DerivedPreviewProps) {
	return (
		<section
			aria-label={title}
			aria-live="polite"
			className="border-primary bg-primary/10 border p-3"
		>
			<header className="mb-2 flex items-center justify-between gap-2">
				<h3
					className="text-primary text-[11px] font-medium tracking-wide uppercase"
					style={MONO_STYLE}
				>
					{title}
				</h3>
				<ValueSourceBadge kind={ValueSourceKind.CALCULATED} />
			</header>
			<dl className="grid grid-cols-2 gap-x-3 gap-y-2">
				{rows.map((row) => (
					<div key={row.label} className="min-w-0">
						<dt
							className="text-muted-foreground text-[11px] tracking-wide uppercase"
							style={MONO_STYLE}
						>
							{row.label}
						</dt>
						<dd
							className="text-foreground mt-0.5 text-[14px] font-medium break-words tabular-nums"
							style={MONO_STYLE}
						>
							{row.value}
						</dd>
					</div>
				))}
			</dl>
		</section>
	)
}
