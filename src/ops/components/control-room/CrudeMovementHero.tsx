"use client"

/**
 * CrudeMovementHero — the control room hero with its two drawings of the line.
 *
 * The isometric view is the default; the technical view is the flat
 * process-flow drawing. Both read the same stores, so switching keeps the
 * selection, the levels and the flows.
 */

import { useState } from "react"
import type { PipelineWorld } from "@/ops/lib/domain"
import { cn } from "@/ops/lib/cn"
import { CrudeMovementDiagram } from "./CrudeMovementDiagram"
import { CrudeSchematicDiagram } from "./CrudeSchematicDiagram"

export enum HeroView {
	ISOMETRIC = "isometric",
	TECHNICAL = "technical",
}

const VIEW_OPTIONS: ReadonlyArray<{ view: HeroView; label: string }> = [
	{ view: HeroView.ISOMETRIC, label: "Isométrico" },
	{ view: HeroView.TECHNICAL, label: "Técnico" },
]

interface HeroViewSwitchProps {
	view: HeroView
	onChange: (view: HeroView) => void
}

function HeroViewSwitch({ view, onChange }: HeroViewSwitchProps) {
	return (
		<span
			role="group"
			aria-label="Vista del diagrama"
			className="bg-background inline-flex rounded-md border p-0.5 font-sans"
		>
			{VIEW_OPTIONS.map((option) => {
				const isCurrent = option.view === view
				return (
					<button
						key={option.view}
						type="button"
						aria-pressed={isCurrent}
						onClick={() => onChange(option.view)}
						className={cn(
							"focus-visible:outline-primary min-h-9 rounded px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1",
							isCurrent
								? "bg-primary/10 text-primary"
								: "text-muted-foreground hover:text-foreground"
						)}
					>
						{option.label}
					</button>
				)
			})}
		</span>
	)
}

interface CrudeMovementHeroProps {
	world: PipelineWorld
}

export function CrudeMovementHero({ world }: CrudeMovementHeroProps) {
	const [view, setView] = useState(HeroView.ISOMETRIC)
	const viewSwitch = <HeroViewSwitch view={view} onChange={setView} />

	return view === HeroView.ISOMETRIC ? (
		<CrudeMovementDiagram world={world} headerActions={viewSwitch} />
	) : (
		<CrudeSchematicDiagram world={world} headerActions={viewSwitch} />
	)
}
