"use client"

import type { FeatureCollection, LineString } from "geojson"
import type { LineLayerSpecification } from "maplibre-gl"
import { useMemo } from "react"

import {
	Map as MapCanvas,
	MapControls,
	MapGeoJSON,
	MapMarker,
	MapRoute,
	MarkerContent,
	MarkerTooltip,
} from "@/components/ui/map"
import { VERDICT_COLOR } from "@/components/executions/verdict-badge"
import { cn } from "@/lib/utils"
import { formatTime, VERDICT_LABEL } from "@/lib/labels"
import { useAppStore } from "@/lib/store"
import {
	selectCorridorLine,
	selectExecutionTrace,
	selectRouteStopsWithCheckpoints,
	type CheckInDetail,
	type ExecutionDetail,
} from "@/lib/store/selectors"

const CORRIDOR_COLOR = "#78716c" // stone-500 — same quiet underlay as the tower

const TRACE_LINE_PAINT: NonNullable<LineLayerSpecification["paint"]> = {
	"line-color": ["get", "color"],
	"line-width": 3.5,
	"line-opacity": 0.9,
}

function Legend({ hasMissed }: { hasMissed: boolean }) {
	const rows: Array<{ swatch: React.ReactNode; label: string }> = [
		{
			swatch: (
				<span className="h-0.5 w-4 rounded-full" style={{ background: VERDICT_COLOR.VERIFIED }} />
			),
			label: "Verificado",
		},
		{
			swatch: (
				<span className="h-0.5 w-4 rounded-full" style={{ background: VERDICT_COLOR.WEAK }} />
			),
			label: "Débil / manual",
		},
		{
			swatch: (
				<span className="h-0.5 w-4 rounded-full" style={{ background: VERDICT_COLOR.SUSPECT }} />
			),
			label: "Sospechoso",
		},
	]
	if (hasMissed) {
		rows.push({
			swatch: (
				<span className="size-2.5 rounded-full border-2 border-dashed border-red-600 bg-transparent" />
			),
			label: "Punto sin registro",
		})
	}
	return (
		<div className="bg-background/90 absolute top-3 left-3 z-10 rounded-md border px-3 py-2 backdrop-blur-sm">
			<p className="text-muted-foreground mb-1.5 text-[11px] font-medium tracking-wide uppercase">
				Recorrido
			</p>
			<ul className="space-y-1">
				{rows.map((row) => (
					<li key={row.label} className="flex items-center gap-2 text-xs">
						<span aria-hidden className="flex w-4 items-center justify-center">
							{row.swatch}
						</span>
						{row.label}
					</li>
				))}
			</ul>
		</div>
	)
}

/**
 * GPS trace of one execution (§6.2): verdict-colored segments over the quiet
 * corridor underlay, with the planned checkpoints marked visited or missed.
 * Bounds fit the union of the trace and the planned stops.
 */
export function ExecutionTraceMap({
	detail,
	className,
}: {
	detail: ExecutionDetail
	className?: string
}) {
	const corridorLine = useAppStore(selectCorridorLine)
	const trace = useAppStore((s) => selectExecutionTrace(s, detail.execution.id))

	const visitedByStopId = useMemo(() => {
		const map = new Map<string, CheckInDetail>()
		for (const entry of detail.checkIns) map.set(entry.checkIn.routeStopId, entry)
		return map
	}, [detail.checkIns])

	/** Planned stops of the route, split into visited and missed. */
	const stopsByRoute = useAppStore(selectRouteStopsWithCheckpoints)
	const stops = useMemo(
		() =>
			(stopsByRoute.get(detail.execution.routeId) ?? []).map(({ stop, checkpoint }) => ({
				stop,
				checkpoint,
				visit: visitedByStopId.get(stop.id) ?? null,
			})),
		[stopsByRoute, detail.execution.routeId, visitedByStopId]
	)

	const bounds = useMemo<[[number, number], [number, number]]>(() => {
		let minLng = Infinity
		let minLat = Infinity
		let maxLng = -Infinity
		let maxLat = -Infinity
		const extend = (lng: number, lat: number) => {
			minLng = Math.min(minLng, lng)
			minLat = Math.min(minLat, lat)
			maxLng = Math.max(maxLng, lng)
			maxLat = Math.max(maxLat, lat)
		}
		for (const { checkpoint } of stops) extend(checkpoint.longitude, checkpoint.latitude)
		for (const point of trace?.points ?? []) extend(point.lng, point.lat)
		if (minLng === Infinity) return [corridorLine[0] ?? [0, 0], corridorLine.at(-1) ?? [0, 0]]
		return [
			[minLng, minLat],
			[maxLng, maxLat],
		]
	}, [stops, trace, corridorLine])

	const traceData = useMemo<FeatureCollection<LineString, { color: string }>>(
		() => ({
			type: "FeatureCollection",
			features: (trace?.segments ?? []).map((segment, i) => ({
				type: "Feature" as const,
				id: i,
				properties: { color: VERDICT_COLOR[segment.verdict] },
				geometry: { type: "LineString" as const, coordinates: [segment.from, segment.to] },
			})),
		}),
		[trace]
	)

	const hasMissed = stops.some((s) => s.visit === null)

	return (
		<div className={cn("relative overflow-hidden rounded-xl border", className)}>
			<MapCanvas bounds={bounds} fitBoundsOptions={{ padding: 56 }}>
				<MapRoute
					id="corridor"
					coordinates={corridorLine}
					color={CORRIDOR_COLOR}
					width={1.5}
					opacity={0.4}
					interactive={false}
				/>

				<MapGeoJSON
					id="execution-trace"
					data={traceData}
					fillPaint={false}
					linePaint={TRACE_LINE_PAINT}
				/>

				{stops.map(({ stop, checkpoint, visit }) => (
					<MapMarker key={stop.id} longitude={checkpoint.longitude} latitude={checkpoint.latitude}>
						<MarkerContent>
							{visit ? (
								<span
									className="block size-2.5 rounded-full border border-white/80 shadow-sm"
									style={{ backgroundColor: VERDICT_COLOR[visit.checkIn.verdict] }}
								/>
							) : (
								<span className="block size-2.5 rounded-full border-2 border-dashed border-red-600 bg-transparent" />
							)}
						</MarkerContent>
						<MarkerTooltip offset={10}>
							<span className="font-medium">{checkpoint.label}</span>
							<span className="opacity-70">
								{visit
									? ` · ${VERDICT_LABEL[visit.checkIn.verdict]} · ${formatTime(visit.checkIn.scannedAt)}`
									: " · Sin registro"}
							</span>
						</MarkerTooltip>
					</MapMarker>
				))}

				<MapControls position="bottom-right" showZoom />
				<Legend hasMissed={hasMissed} />
			</MapCanvas>
		</div>
	)
}
