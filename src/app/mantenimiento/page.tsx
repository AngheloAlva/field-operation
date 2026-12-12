"use client"

/**
 * Mantenimiento page.
 * Composition: header → KPI readouts → tabs (Tablero / Calendario / Órdenes) →
 * active tab panel. The equipment tree rail lives in layout.tsx.
 *
 * - `now` is the demo date (DEMO_TODAY), never the real clock.
 * - The calendar opens on the month of the demo date.
 * - ?tab=<tablero|calendario|ordenes> opens that tab on arrival.
 * - useFocusSync needs a Suspense boundary (it uses useSearchParams). The
 *   onFocusStation callback syncs the board filter when an arriving ?focus=
 *   resolves to a station.
 * Route metadata lives in layout.tsx because this page is a client component.
 */

import { Suspense, useCallback, useEffect } from "react"
import { useSearchParams } from "next/navigation"
import { DEMO_TODAY } from "@/lib/seed/random"
import { useWorldData } from "@/ops/hooks/useWorldData"
import { useFocusSync } from "@/ops/hooks/useFocusSync"
import { useMaintenanceStore } from "@/ops/store/maintenanceStore"
import { Tabs } from "@/ops/components/ui/Tabs"
import { MaintenanceSkeleton } from "@/ops/components/maintenance/MaintenanceSkeleton"
import { MaintenanceKpis } from "@/ops/components/maintenance/MaintenanceKpis"
import { MaintenanceBoard } from "@/ops/components/maintenance/MaintenanceBoard"
import { MaintenanceCalendar } from "@/ops/components/maintenance/MaintenanceCalendar"
import { WorkOrderList } from "@/ops/components/maintenance/WorkOrderList"

const TABS = [
	{ id: "tablero", label: "Tablero" },
	{ id: "calendario", label: "Calendario" },
	{ id: "ordenes", label: "Órdenes" },
] as const

const TAB_IDS: readonly string[] = TABS.map((tab) => tab.id)

function MaintenancePageBody() {
	const { world } = useWorldData()
	// ?tab=ordenes opens a tab directly (links from Solicitudes and the guided tour).
	const searchParams = useSearchParams()
	const tabParam = searchParams.get("tab")
	// ?ot=<N.º de OT> marks one order of the list (links from Informe diario).
	const otParam = searchParams.get("ot")

	const activeTab = useMaintenanceStore((s) => s.activeTab)
	const setActiveTab = useMaintenanceStore((s) => s.setActiveTab)
	const setBoardFilter = useMaintenanceStore((s) => s.setBoardFilter)

	// Fires only when the resolved station changes, so it never overrides a
	// filter the user applied afterwards.
	const onFocusStation = useCallback(
		(stationId: string | null) => {
			if (stationId) {
				setBoardFilter({ selectionId: stationId, selectionLevel: "station", stationId })
			}
		},
		[setBoardFilter]
	)

	useFocusSync({ onFocusStation })

	useEffect(() => {
		if (tabParam && TAB_IDS.includes(tabParam)) setActiveTab(tabParam as typeof activeTab)
	}, [tabParam, setActiveTab])

	if (!world) {
		return (
			<div className="flex flex-1 items-center justify-center p-6">
				<span className="text-muted-foreground font-mono text-[13px]">
					Cargando datos de mantenimiento…
				</span>
			</div>
		)
	}

	return (
		<div className="gap-page flex flex-col">
			<MaintenanceKpis world={world} now={DEMO_TODAY} />

			<Tabs
				tabs={TABS}
				activeTab={activeTab}
				onTabChange={(id) => setActiveTab(id as typeof activeTab)}
				ariaLabel="Secciones de mantenimiento"
			/>

			<section
				role="tabpanel"
				id={`tabpanel-${activeTab}`}
				aria-labelledby={`tab-${activeTab}`}
				className="min-w-0"
			>
				{activeTab === "tablero" && <MaintenanceBoard world={world} now={DEMO_TODAY} />}
				{activeTab === "calendario" && <MaintenanceCalendar world={world} now={DEMO_TODAY} />}
				{activeTab === "ordenes" && <WorkOrderList world={world} highlightOt={otParam} />}
			</section>
		</div>
	)
}

export default function MantenimientoPage() {
	return (
		<Suspense fallback={<MaintenanceSkeleton />}>
			<MaintenancePageBody />
		</Suspense>
	)
}
