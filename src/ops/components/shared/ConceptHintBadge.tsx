/**
 * Inline legend that signals the ConceptInfo affordance: it tells the user the
 * small info icons reveal a definition for each concept. Rendered inside a
 * module header (not floating) so it stays visible without overlapping content.
 */
export function ConceptHintBadge() {
	return (
		<span className="bg-card inline-flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1.5">
			<span
				aria-hidden="true"
				className="text-muted-foreground/70 inline-flex size-4 items-center justify-center rounded-full border border-current"
			>
				<svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor" focusable="false">
					<circle cx="8" cy="4" r="1.6" />
					<rect x="6.7" y="6.7" width="2.6" height="6.3" rx="1.3" />
				</svg>
			</span>
			<span className="text-muted-foreground text-[13px] leading-tight">
				Toca los íconos para ver definiciones
			</span>
		</span>
	)
}
