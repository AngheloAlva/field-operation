"use client"

import { useMemo } from "react"

import {
	Map as MapCanvas,
	MapMarker,
	MapRoute,
	MarkerContent,
	MarkerTooltip,
} from "@/components/ui/map"
import { VERDICT_COLOR } from "@/components/executions/verdict-badge"
import { cn } from "@/lib/utils"
import { useAppStore } from "@/lib/store"
import { selectCorridorLine } from "@/lib/store/selectors"
import { SIM_STOPS, useSimulationStore } from "@/lib/store/simulation"

/**
 * Mini map inside the phone: the assigned route with each stop marked as
 * visited (verdict color), current (pulsing ring) or upcoming (muted).
 */
export function SimMap({ className }: { className?: string }) {
	const corridorLine = useAppStore(selectCorridorLine)
	const phase = useSimulationStore((s) => s.phase)
	const stopIndex = useSimulationStore((s) => s.stopIndex)
	const checkIns = useSimulationStore((s) => s.checkIns)

	const verdictByStopId = useMemo(
		() => new Map(checkIns.map((c) => [c.stopId, c.verdict])),
		[checkIns]
	)
	const currentStopId =
		phase === "scan" || phase === "checklist" || phase === "finding"
			? SIM_STOPS[stopIndex]?.stopId
			: undefined

	const bounds = useMemo<[[number, number], [number, number]]>(() => {
		let minLng = Infinity
		let minLat = Infinity
		let maxLng = -Infinity
		let maxLat = -Infinity
		for (const { checkpoint } of SIM_STOPS) {
			minLng = Math.min(minLng, checkpoint.longitude)
			minLat = Math.min(minLat, checkpoint.latitude)
			maxLng = Math.max(maxLng, checkpoint.longitude)
			maxLat = Math.max(maxLat, checkpoint.latitude)
		}
		return [
			[minLng, minLat],
			[maxLng, maxLat],
		]
	}, [])

	const routeLine = useMemo<[number, number][]>(
		() => SIM_STOPS.map((s) => [s.checkpoint.longitude, s.checkpoint.latitude]),
		[]
	)

	return (
		<div className={cn("relative shrink-0 overflow-hidden rounded-xl border", className)}>
			<MapCanvas bounds={bounds} fitBoundsOptions={{ padding: 28 }} attributionControl={false}>
				<MapRoute
					id="sim-corridor"
					coordinates={corridorLine}
					color="#78716c"
					width={1.5}
					opacity={0.35}
					interactive={false}
				/>
				<MapRoute
					id="sim-route"
					coordinates={routeLine}
					color="#2563eb"
					width={2}
					opacity={0.45}
					interactive={false}
				/>

				{SIM_STOPS.map((stop) => {
					const verdict = verdictByStopId.get(stop.stopId)
					const isCurrent = stop.stopId === currentStopId
					return (
						<MapMarker
							key={stop.stopId}
							longitude={stop.checkpoint.longitude}
							latitude={stop.checkpoint.latitude}
						>
							<MarkerContent>
								{isCurrent ? (
									<span className="relative flex size-3.5">
										<span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-500 opacity-60" />
										<span className="relative inline-flex size-3.5 rounded-full border-2 border-white bg-blue-600 shadow" />
									</span>
								) : verdict ? (
									<span
										className="block size-2.5 rounded-full border border-white/80 shadow-sm"
										style={{ backgroundColor: VERDICT_COLOR[verdict] }}
									/>
								) : (
									<span className="bg-muted-foreground/50 block size-2 rounded-full border border-white/70" />
								)}
							</MarkerContent>
							<MarkerTooltip offset={10}>
								<span className="font-medium">{stop.checkpoint.label}</span>
								{!stop.online && <span className="opacity-70"> · sin cobertura</span>}
							</MarkerTooltip>
						</MapMarker>
					)
				})}
			</MapCanvas>
		</div>
	)
}
