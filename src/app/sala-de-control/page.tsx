"use client"

/**
 * Sala de control page. Two tabs:
 *   - Turno (default): the operator's home. Registers of the hour in course,
 *     hourly sheet, movements in course, shift notes and progress to the close.
 *   - Panorama: status rail → hero (CrudeMovementHero: isometric / technical
 *     view) → annunciator → technical schematic → period analytics → custody
 *     reconciliation. The detail of the current selection docks to the bottom
 *     edge (SelectionDock).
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
import { selectCurrentPeriodTargets } from "@/ops/components/control-room/currentTargets"
import { Suspense, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { useWorldData } from "@/ops/hooks/useWorldData"
import type { PipelineWorld } from "@/ops/lib/domain"
import type { WaterfallInput } from "@/ops/lib/charts/waterfall"
import { useSimulationStore } from "@/ops/store/simulationStore"
import { useSelectionStore } from "@/ops/store/selectionStore"
import { useFocusSync } from "@/ops/hooks/useFocusSync"
import { ControlRoomSkeleton } from "@/ops/components/control-room/ControlRoomSkeleton"

import { CommandRail } from "@/ops/components/control-room/CommandRail"
import { AnnunciatorPanel } from "@/ops/components/control-room/AnnunciatorPanel"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"

import { PkRuler } from "@/ops/components/ui/PkRuler"
import { FlowDiagram } from "@/ops/components/control-room/FlowDiagram"
import { CrudeMovementHero } from "@/ops/components/control-room/CrudeMovementHero"
import { ShiftScreen } from "@/ops/components/turno/ShiftScreen"
import { Tabs } from "@/ops/components/ui/Tabs"
import { BalancePanel } from "@/ops/components/control-room/BalancePanel"
import { SelectionDock } from "@/ops/components/control-room/SelectionDock"
import { WaterfallChart } from "@/ops/components/control-room/WaterfallChart"
import {
	CustodyDiffPanel,
	CUSTODY_DIFF_ANCHOR,
} from "@/ops/components/control-room/CustodyDiffPanel"
import { ConversionWidget } from "@/ops/components/control-room/ConversionWidget"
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

/** Names a group of panels so the page reads as a few sections, not a pile. */
function SectionHeading({ title, description }: { title: string; description: string }) {
	return (
		<div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-1">
			<h2 className="text-sm font-semibold">{title}</h2>
			<p className="text-muted-foreground text-xs">{description}</p>
		</div>
	)
}

/**
 * ControlRoomPageBody — inner body requiring Suspense for useSearchParams.
 * Mounts the ?focus= ↔ selectionStore sync, then renders
 * the command-deck composition wrapped in the `.mc-deck` chrome.
 */
function ControlRoomPageBody() {
	const { world } = useWorldData()
	const init = useSimulationStore((state) => state.init)
	const selectedEntityId = useSelectionStore((state) => state.selectedEntityId)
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

	// Derive WaterfallChart inputs from volumeTargets + shippers
	const waterfallInputs = useMemo(() => {
		if (!world) return []
		const currentTargets = selectCurrentPeriodTargets(world.volumeTargets)
		return world.shippers.map((shipper) => {
			const targets = currentTargets.filter((vt) => vt.shipperId === shipper.id)
			const real = targets.reduce((sum, t) => sum + (t.realM3 ?? 0), 0)
			const programa = targets.reduce((sum, t) => sum + t.programM3, 0)
			const presupuesto = targets.reduce((sum, t) => sum + t.budgetM3, 0)
			return { shipperId: shipper.id, name: shipper.name, real, programa, presupuesto }
		})
	}, [world])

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
		<div className="flex flex-1 flex-col gap-4 p-4">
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
					className="flex flex-col gap-4"
				>
					<OverviewPanels
						world={world}
						waterfallInputs={waterfallInputs}
						selectedEntityId={selectedEntityId}
					/>
				</div>
			)}
		</div>
	)
}

interface OverviewPanelsProps {
	world: PipelineWorld
	waterfallInputs: WaterfallInput[]
	selectedEntityId: string | null
}

/** The "Panorama" tab: the line at a glance. */
function OverviewPanels({ world, waterfallInputs, selectedEntityId }: OverviewPanelsProps) {
	return (
		<>
			<div className="flex flex-wrap items-center justify-end gap-3 px-1">
				<ConceptHintBadge />
				<Link
					href="/informe-diario"
					className="hover:border-primary hover:text-primary focus-visible:outline-primary inline-flex min-h-10 items-center rounded-lg border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
				>
					Ver informe del día
				</Link>
			</div>

			<CommandRail world={world} />

			<CrudeMovementHero world={world} />

			<AnnunciatorPanel world={world} />

			<InstrumentBezel
				label="Esquemático técnico por km"
				sublabel="Progresiva · PK 0 → Terminal Costa"
			>
				<div className="space-y-2 p-3">
					<PkRuler
						pipeline={world.pipeline}
						stations={world.stations.filter((station) => !station.parentId)}
						stationLabelLayout="collision-free"
					/>
					<FlowDiagram world={world} />
				</div>
			</InstrumentBezel>

			<SectionHeading
				title="Análisis del periodo"
				description="Balance por hora, cumplimiento del programa y conversión de volúmenes"
			/>
			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_336px]">
				<InstrumentBezel label="Balance horario">
					<BalancePanel movements={world.movements} />
				</InstrumentBezel>
				<InstrumentBezel label="Cumplimiento por cargador">
					<WaterfallChart inputs={waterfallInputs} hideTitle />
				</InstrumentBezel>
				<InstrumentBezel label="Conversión" className="lg:col-span-2 2xl:col-span-1">
					<ConversionWidget key={selectedEntityId ?? "none"} selectedNodeId={selectedEntityId} />
				</InstrumentBezel>
			</div>

			<SectionHeading
				title="Transferencia de custodia"
				description="Diferencia entre lo recibido en Paso Alto y lo entregado en Terminal Costa"
			/>
			{/* Custody reconciliation. The id is the anchor the hero custody chip
          navigates to. */}
			<div id={CUSTODY_DIFF_ANCHOR} className="scroll-mt-20">
				<InstrumentBezel
					label="Diferencia de custodia Recepción ↔ Entrega"
					sublabel="Transferencia de custodia · por cargador"
				>
					<CustodyDiffPanel
						custodyDifferences={world.custodyDifferences}
						shippers={world.shippers}
					/>
				</InstrumentBezel>
			</div>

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
