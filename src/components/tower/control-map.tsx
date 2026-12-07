"use client"

import type { FeatureCollection, LineString } from "geojson"
import type { LineLayerSpecification } from "maplibre-gl"
import { useRouter } from "next/navigation"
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
import { useAppStore } from "@/lib/store"
import {
	selectCheckpointMarkers,
	selectCorridorBounds,
	selectCorridorLine,
	selectTowerTraces,
	type CheckpointKind,
} from "@/lib/store/selectors"
import { liveCheckInsUpTo, liveCompletionsUpTo, useTowerLiveStore } from "@/lib/store/tower-live"

const CORRIDOR_COLOR = "#78716c" // stone-500 — the pipeline itself, quiet underlay

const TRACE_LINE_PAINT: NonNullable<LineLayerSpecification["paint"]> = {
	"line-color": ["get", "color"],
	"line-width": 3,
	"line-opacity": 0.85,
}

const KIND_LABEL: Record<CheckpointKind, string> = {
	HEAD_STATION: "Estación cabecera",
	VALVE: "Válvula",
	CROSSING: "Cruce",
	STATION: "Estación",
	TERMINAL: "Terminal",
	FAJA: "Hito de faja",
	ASSET: "Equipo",
}

/** Small, shape-coded checkpoint glyphs — differentiated but never loud. */
const KIND_GLYPH: Record<CheckpointKind, string> = {
	FAJA: "size-1.5 rounded-full bg-foreground/40",
	VALVE: "size-2.5 rounded-full border-2 border-foreground/80 bg-background",
	CROSSING: "size-2 rotate-45 rounded-[2px] bg-foreground/60",
	STATION: "size-2.5 rounded-[3px] bg-foreground/80",
	TERMINAL: "size-3 rounded-[3px] border-2 border-foreground bg-background",
	HEAD_STATION: "size-2.5 rounded-full bg-foreground",
	ASSET: "size-2 rounded-[2px] border border-foreground/50 bg-background",
}

function Legend() {
	const rows: Array<{ color: string; label: string }> = [
		{ color: VERDICT_COLOR.VERIFIED, label: "Verificado" },
		{ color: VERDICT_COLOR.WEAK, label: "Débil / manual" },
		{ color: VERDICT_COLOR.SUSPECT, label: "Sospechoso" },
	]
	return (
		<div className="bg-background/90 absolute top-3 left-3 z-10 rounded-md border px-3 py-2 backdrop-blur-sm">
			<p className="text-muted-foreground mb-1.5 text-[11px] font-medium tracking-wide uppercase">
				Recorridos
			</p>
			<ul className="space-y-1">
				{rows.map((row) => (
					<li key={row.label} className="flex items-center gap-2 text-xs">
						<span
							aria-hidden
							className="h-0.5 w-4 rounded-full"
							style={{ backgroundColor: row.color }}
						/>
						{row.label}
					</li>
				))}
			</ul>
		</div>
	)
}

/**
 * Control-tower map (§6.1): corridor underlay, kind-coded checkpoints, and
 * execution traces colored by verdict. Clicking a trace opens its execution.
 */
export function ControlMap({ className }: { className?: string }) {
	const router = useRouter()
	const markers = useAppStore(selectCheckpointMarkers)
	const bounds = useAppStore(selectCorridorBounds)
	const corridorLine = useAppStore(selectCorridorLine)
	const seededTraces = useAppStore(selectTowerTraces)
	const applied = useTowerLiveStore((s) => s.applied)

	// Live feed overlay: extend today's in-progress traces with the check-ins
	// that arrived during the session, and settle completed rounds.
	const traces = useMemo(() => {
		if (applied === 0) return seededTraces
		const liveByExecution = liveCheckInsUpTo(applied)
		const completions = liveCompletionsUpTo(applied)
		return seededTraces.map((trace) => {
			const extra = liveByExecution.get(trace.executionId)
			const status = completions.has(trace.executionId) ? ("COMPLETED" as const) : trace.status
			if (!extra || extra.length === 0) {
				return status === trace.status ? trace : { ...trace, status }
			}
			const points = [...trace.points]
			const segments = [...trace.segments]
			for (const checkIn of extra) {
				if (checkIn.deviceLat === null || checkIn.deviceLng === null) continue
				const point = {
					checkInId: checkIn.id,
					lng: checkIn.deviceLng,
					lat: checkIn.deviceLat,
					verdict: checkIn.verdict,
				}
				const previous = points.at(-1)
				if (previous) {
					segments.push({
						from: [previous.lng, previous.lat],
						to: [point.lng, point.lat],
						verdict: point.verdict,
					})
				}
				points.push(point)
			}
			return { ...trace, status, points, segments }
		})
	}, [seededTraces, applied])

	const traceData = useMemo<
		FeatureCollection<LineString, { color: string; executionId: string }>
	>(
		() => ({
			type: "FeatureCollection",
			features: traces.flatMap((trace) =>
				trace.segments.map((segment, i) => ({
					type: "Feature" as const,
					id: `${trace.executionId}-${i}`,
					properties: {
						color: VERDICT_COLOR[segment.verdict],
						executionId: trace.executionId,
					},
					geometry: {
						type: "LineString" as const,
						coordinates: [segment.from, segment.to],
					},
				}))
			),
		}),
		[traces]
	)

	/** Live position of in-progress rounds: last synced check-in. */
	const livePoints = useMemo(
		() =>
			traces
				.filter((t) => t.status === "IN_PROGRESS" && t.points.length > 0)
				.map((t) => ({ executionId: t.executionId, point: t.points[t.points.length - 1] })),
		[traces]
	)

	return (
		<div className={cn("relative overflow-hidden rounded-xl border", className)}>
			{/* The app ships light-only; pin the basemap so OS dark mode can't flip it. */}
			<MapCanvas bounds={bounds} fitBoundsOptions={{ padding: 56 }}>
				{/* The pipeline itself, quiet underlay beneath the traces. */}
				<MapRoute
					id="corridor"
					coordinates={corridorLine}
					color={CORRIDOR_COLOR}
					width={1.5}
					opacity={0.45}
					interactive={false}
				/>

				<MapGeoJSON
					id="tower-traces"
					data={traceData}
					fillPaint={false}
					linePaint={TRACE_LINE_PAINT}
					interactive
					onClick={(e) => router.push(`/ejecuciones/${e.feature.properties.executionId}`)}
				/>

				{markers.map(({ checkpoint, kind }) => (
					<MapMarker
						key={checkpoint.id}
						longitude={checkpoint.longitude}
						latitude={checkpoint.latitude}
					>
						<MarkerContent>
							<div className={KIND_GLYPH[kind]} />
						</MarkerContent>
						<MarkerTooltip offset={10}>
							<span className="font-medium">{checkpoint.label}</span>
							<span className="opacity-70"> · {KIND_LABEL[kind]}</span>
						</MarkerTooltip>
					</MapMarker>
				))}

				{livePoints.map(({ executionId, point }) => (
					<MapMarker key={executionId} longitude={point.lng} latitude={point.lat}>
						<MarkerContent>
							<span className="relative flex size-3">
								<span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-500 opacity-60" />
								<span className="relative inline-flex size-3 rounded-full border-2 border-white bg-sky-500" />
							</span>
						</MarkerContent>
						<MarkerTooltip offset={10}>Ronda en curso · última posición sincronizada</MarkerTooltip>
					</MapMarker>
				))}

				<MapControls position="bottom-right" showZoom />
				<Legend />
			</MapCanvas>
		</div>
	)
}
