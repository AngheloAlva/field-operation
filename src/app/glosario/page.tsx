"use client"

/**
 * Glosario (/glosario) — searchable reference of the operations domain terms,
 * grouped by category. Search is accent- and case-insensitive over the label
 * and both definitions. The same entries feed the ConceptInfo hints in every
 * operations module.
 */

import { useMemo, useState } from "react"
import { GLOSSARY, GLOSSARY_CATEGORIES, type GlossaryTerm } from "@/ops/lib/glossary/glossary"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"

const ALL_TERMS = Object.values(GLOSSARY)

function normalize(value: string): string {
	return value.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
}

function matches(term: GlossaryTerm, query: string): boolean {
	return [term.label, term.short, term.long ?? ""].some((text) => normalize(text).includes(query))
}

function TermCard({ term }: { term: GlossaryTerm }) {
	return (
		<article className="flex flex-col gap-1.5 p-4">
			<h2 className="text-sm font-semibold">{term.label}</h2>
			<p className="text-muted-foreground text-xs leading-relaxed">{term.short}</p>
			{term.long && <p className="text-muted-foreground/90 text-xs leading-relaxed">{term.long}</p>}
			{(term.unit || term.threshold) && (
				<div className="mt-1 flex flex-wrap gap-2">
					{term.unit && (
						<span className="text-primary rounded-md border px-1.5 py-0.5 font-mono text-[13px]">
							Unidad: {term.unit}
						</span>
					)}
					{term.threshold && (
						<span className="text-muted-foreground rounded-md border px-1.5 py-0.5 font-mono text-[13px]">
							{term.threshold}
						</span>
					)}
				</div>
			)}
		</article>
	)
}

export default function GlosarioPage() {
	const [query, setQuery] = useState("")

	const grouped = useMemo(() => {
		const q = normalize(query.trim())
		const matched = q ? ALL_TERMS.filter((term) => matches(term, q)) : ALL_TERMS
		return GLOSSARY_CATEGORIES.map((category) => ({
			category,
			terms: matched.filter((term) => term.category === category),
		})).filter((group) => group.terms.length > 0)
	}, [query])

	return (
		<div className="gap-page flex flex-col">
			<header className="flex flex-wrap items-end justify-between gap-3 px-1">
				<div>
					<h1 className="text-base font-semibold">
						Glosario{" "}
						<span className="text-muted-foreground ml-1 font-mono text-xs font-normal tabular-nums">
							{ALL_TERMS.length} términos
						</span>
					</h1>
					<p className="text-muted-foreground text-xs">
						Los conceptos que aparecen en Vista de la línea, Sala de control, Mantenimiento,
						Protección catódica y Reportes. En cada módulo, el ícono «i» junto a un término abre su
						definición.
					</p>
				</div>
				<div className="w-full sm:w-72">
					<label htmlFor="glossary-search" className="sr-only">
						Buscar concepto
					</label>
					<input
						id="glossary-search"
						type="search"
						value={query}
						onChange={(event) => setQuery(event.target.value)}
						placeholder="Buscar concepto…"
						autoComplete="off"
						spellCheck={false}
						className="bg-card focus-visible:ring-ring/50 min-h-11 w-full rounded-lg border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
					/>
				</div>
			</header>

			{grouped.length > 0 ? (
				grouped.map(({ category, terms }) => (
					<section key={category} aria-label={category}>
						<InstrumentBezel label={category} sublabel={`${terms.length}`}>
							{/* Per-cell borders (bottom + right), pulled 1px out so the outer edge
							    belongs to the bezel; incomplete last rows stay plain card. */}
							<div className="-mr-px -mb-px grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
								{terms.map((term) => (
									<div key={term.id} className="border-r border-b">
										<TermCard term={term} />
									</div>
								))}
							</div>
						</InstrumentBezel>
					</section>
				))
			) : (
				<div
					role="status"
					aria-live="polite"
					className="bg-card text-muted-foreground flex h-40 items-center justify-center rounded-xl border px-4 text-center text-sm"
				>
					Sin resultados para «{query.trim()}»
				</div>
			)}
		</div>
	)
}
