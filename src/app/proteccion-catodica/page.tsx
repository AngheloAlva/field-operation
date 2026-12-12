"use client"

/**
 * Protección catódica page.
 * Composition: header → KPI readouts → potential map → readings table + detail.
 *
 * - `now` is the demo date (DEMO_TODAY), never the real clock.
 * - useFocusSync needs a Suspense boundary (it uses useSearchParams).
 * - On phones the selected point's detail sits right after the map so a tap on
 *   a marker shows its history without scrolling past the table.
 * Route metadata lives in layout.tsx because this page is a client component.
 */

import { cn } from "@/lib/utils"
import { Suspense } from "react"
import { DEMO_TODAY } from "@/lib/seed/random"
import { useWorldData } from "@/ops/hooks/useWorldData"
import { useFocusSync } from "@/ops/hooks/useFocusSync"
import { useSelection, EntityType } from "@/ops/store/selectionStore"
import { ConceptHintBadge } from "@/ops/components/shared/ConceptHintBadge"
import { CathodicSkeleton } from "@/ops/components/cathodic/CathodicSkeleton"
import { IntegrityKpis } from "@/ops/components/cathodic/IntegrityKpis"
import { PipelineMap } from "@/ops/components/cathodic/PipelineMap"
import { ReadingsTable } from "@/ops/components/cathodic/ReadingsTable"
import { ReadingDetail } from "@/ops/components/cathodic/ReadingDetail"
import { formatDate } from "@/ops/components/cathodic/labels"

function CathodicPageBody() {
	const { world } = useWorldData()
	const { selectedEntityId, selectedEntityType } = useSelection()

	useFocusSync()

	if (!world) {
		return (
			<div className="flex flex-1 items-center justify-center p-6">
				<span className="text-muted-foreground font-mono text-[13px]">
					Cargando datos de protección catódica…
				</span>
			</div>
		)
	}

	const selectedPointKey =
		selectedEntityType === EntityType.CATHODIC_POINT ? selectedEntityId : null

	return (
		<div className="gap-page flex flex-col">
			<header className="flex flex-wrap items-center justify-between gap-3 px-1">
				<div>
					<h1 className="text-base font-semibold">Protección catódica</h1>
					<p className="text-muted-foreground text-xs">
						Potenciales medidos a lo largo de los {world.pipeline.totalLengthKm} km de la línea ·
						datos al {formatDate(DEMO_TODAY)}
					</p>
				</div>
				<ConceptHintBadge />
			</header>

			<IntegrityKpis world={world} now={DEMO_TODAY} />

			<PipelineMap world={world} selectedPointKey={selectedPointKey} />

			<section className="gap-y-page grid min-w-0 grid-cols-1 gap-x-4 lg:grid-cols-5">
				<div className="min-w-0 lg:col-span-3">
					<ReadingsTable world={world} />
				</div>
				<div
					className={cn(
						"order-first min-w-0 lg:order-none lg:col-span-2",
						// Phones: no empty placeholder above the table until a point is chosen.
						!selectedPointKey && "hidden lg:block"
					)}
				>
					<ReadingDetail world={world} />
				</div>
			</section>
		</div>
	)
}

export default function ProteccionCatodicaPage() {
	return (
		<Suspense fallback={<CathodicSkeleton />}>
			<CathodicPageBody />
		</Suspense>
	)
}
