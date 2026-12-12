"use client"

/**
 * Sala de control page. Two tabs:
 *   - Turno (default): the operator's home. Registers of the hour in course,
 *     hourly sheet, movements in course, shift notes and progress to the close.
 *   - Panorama: status rail → hero (CrudeMovementHero, the single picture of
 *     the line, isometric or technical) → annunciator. The detail of the
 *     current selection docks to the bottom edge (SelectionDock). The period
 *     analysis lives in Reportes.
 *
 * A link that carries ?focus= (an entity picked in another module) or
 * ?vista=panorama opens on Panorama; anything else opens on Turno. Turno stays
 * mounted while Panorama is shown, so a half-typed row survives the switch.
 *
 * Data wiring:
 *   - useFocusSync syncs ?focus= ↔ selectionStore — requires Suspense because it
 *     uses useSearchParams (CSR bailout without a boundary).
 *   - store.init(world) once world is ready. init soft-syncs worlds derived from
 *     the same seed (capture commits), so re-renders never wipe captured levels.
 * Route metadata lives in layout.tsx because this page is a client component.
 */

import Link from "next/link"
import { Suspense, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { useWorldData } from "@/ops/hooks/useWorldData"
import type { PipelineWorld } from "@/ops/lib/domain"
import { useSimulationStore } from "@/ops/store/simulationStore"
import { useFocusSync } from "@/ops/hooks/useFocusSync"
import { ControlRoomSkeleton } from "@/ops/components/control-room/ControlRoomSkeleton"

import { CommandRail } from "@/ops/components/control-room/CommandRail"
import { AnnunciatorPanel } from "@/ops/components/control-room/AnnunciatorPanel"

import { CrudeMovementHero } from "@/ops/components/control-room/CrudeMovementHero"
import { ShiftScreen } from "@/ops/components/turno/ShiftScreen"
import { OPERATOR_REPORT_HREF } from "@/ops/store/dailyReportStore"
import { Tabs } from "@/ops/components/ui/Tabs"
import { SelectionDock } from "@/ops/components/control-room/SelectionDock"
import { ConceptHintBadge } from "@/ops/components/shared/ConceptHintBadge"

const ControlRoomTab = { SHIFT: "turno", OVERVIEW: "panorama" } as const
type ControlRoomTab = (typeof ControlRoomTab)[keyof typeof ControlRoomTab]

const CONTROL_ROOM_TABS = [
	{ id: ControlRoomTab.SHIFT, label: "Turno" },
	{ id: ControlRoomTab.OVERVIEW, label: "Panorama" },
]

// ============================================================================
// PAGE BODY (inside Suspense — useFocusSync uses useSearchParams)
// ============================================================================

/**
 * ControlRoomPageBody — inner body requiring Suspense for useSearchParams.
 * Mounts the ?focus= ↔ selectionStore sync, then renders
 * the command-deck composition wrapped in the `.mc-deck` chrome.
 */
function ControlRoomPageBody() {
	const { world } = useWorldData()
	const init = useSimulationStore((state) => state.init)
	const searchParams = useSearchParams()

	// Turno is the operator's home; a link to a focused entity lands on Panorama.
	const [tab, setTab] = useState<ControlRoomTab>(() =>
		searchParams.get("focus") || searchParams.get("vista") === ControlRoomTab.OVERVIEW
			? ControlRoomTab.OVERVIEW
			: ControlRoomTab.SHIFT
	)

	// F4-1: bidirectional ?focus= ↔ selectionStore sync — ADR-1
	useFocusSync()

	// Initialize store from world seed once world is ready — SR-003.
	// Capture commits republish the world (new reference) and re-fire this
	// effect; init() itself soft-syncs same-seed worlds so live session state
	// (captured levels, reference instant) is never wiped — MV-14 guard.
	useEffect(() => {
		if (world) init(world)
	}, [world, init])

	// Loading state — world is always ready (bundled seed), but guard for type safety
	if (!world) {
		return (
			<div className="flex flex-1 items-center justify-center p-6">
				<span className="text-muted-foreground font-mono text-[13px]">
					Cargando datos del oleoducto…
				</span>
			</div>
		)
	}

	return (
		<div className="gap-page flex flex-1 flex-col p-4">
			<header className="flex flex-wrap items-center justify-between gap-3 px-1">
				<div>
					<h1 className="text-base font-semibold">Sala de control</h1>
					<p className="text-muted-foreground text-[13px]">
						Registros del turno y panorama de existencias, flujos y bombas de la línea
					</p>
				</div>
				<Tabs
					tabs={CONTROL_ROOM_TABS}
					activeTab={tab}
					onTabChange={(id) => setTab(id as ControlRoomTab)}
					ariaLabel="Vistas de Sala de control"
				/>
			</header>

			<div
				role="tabpanel"
				id={`tabpanel-${ControlRoomTab.SHIFT}`}
				aria-labelledby={`tab-${ControlRoomTab.SHIFT}`}
				hidden={tab !== ControlRoomTab.SHIFT}
			>
				<ShiftScreen />
			</div>

			{tab === ControlRoomTab.OVERVIEW && (
				<div
					role="tabpanel"
					id={`tabpanel-${ControlRoomTab.OVERVIEW}`}
					aria-labelledby={`tab-${ControlRoomTab.OVERVIEW}`}
					className="gap-page flex flex-col"
				>
					<OverviewPanels world={world} />
				</div>
			)}
		</div>
	)
}

/** The "Panorama" tab: the line at a glance. */
function OverviewPanels({ world }: { world: PipelineWorld }) {
	return (
		<>
			<div className="flex flex-wrap items-center justify-end gap-3 px-1">
				<ConceptHintBadge />
				<Link
					href={OPERATOR_REPORT_HREF}
					className="bg-primary/12 text-primary hover:bg-primary/20 focus-visible:outline-primary inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
				>
					Ver informe del día
				</Link>
			</div>

			<CommandRail world={world} />

			<CrudeMovementHero world={world} />

			<AnnunciatorPanel world={world} />

			{/* Detail of the current selection — last in the column so it can stick
          to the bottom edge at any scroll position. */}
			<SelectionDock world={world} />
		</>
	)
}

// ============================================================================
// PAGE EXPORT (thin Suspense shell — F4-1-R5, ADR-1)
// ============================================================================

/**
 * ControlRoomPage — Suspense shell required for useSearchParams in useFocusSync.
 */
export default function ControlRoomPage() {
	return (
		<Suspense fallback={<ControlRoomSkeleton />}>
			<ControlRoomPageBody />
		</Suspense>
	)
}
