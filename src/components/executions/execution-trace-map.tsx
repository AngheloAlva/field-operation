"use client"

import { PlayIcon, Refresh01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import type { Feature, FeatureCollection, LineString } from "geojson"
import * as MapLibreGL from "maplibre-gl"
import type { LineLayerSpecification } from "maplibre-gl"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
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
import { haversineMeters, impliedSpeedKmh } from "@/lib/domain/geo"
import { kpFromCheckpointCode } from "@/lib/domain/profile"
import type { Verdict } from "@/lib/domain/types"
import { PLAUSIBLE_SPEED_KMH } from "@/lib/domain/verdict"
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

// ─── Route replay ────────────────────────────────────────────────────────────

/** Whole-round replay compressed into this wall-clock duration. */
const REPLAY_DURATION_MS = 18_000
const STATIC_TRACE_LAYER = "geojson-line-execution-trace"
const REPLAY_SOURCE = "replay-src"
const REPLAY_LAYER = "replay-line"

interface ReplayPoint {
	lng: number
	lat: number
	/** Milliseconds since the first check-in — replay time IS the time gaps. */
	t: number
	verdict: Verdict
}

interface ReplayJump {
	lng: number
	lat: number
	label: string
	/** Replay time at which the jump has been traversed. */
	atT: number
}

interface ReplayData {
	t0: number
	totalT: number
	points: ReplayPoint[]
	jumps: ReplayJump[]
}

/** Points and fraud jumps of the replay, derived from the actual evidence. */
function buildReplay(checkIns: CheckInDetail[]): ReplayData | null {
	const entries = checkIns.filter(
		(e) => e.checkIn.deviceLat !== null && e.checkIn.deviceLng !== null
	)
	if (entries.length < 2) return null
	const t0 = Date.parse(entries[0].checkIn.scannedAt)
	const points: ReplayPoint[] = entries.map((e) => ({
		lng: e.checkIn.deviceLng!,
		lat: e.checkIn.deviceLat!,
		t: Date.parse(e.checkIn.scannedAt) - t0,
		verdict: e.checkIn.verdict,
	}))
	const totalT = points[points.length - 1].t
	if (totalT <= 0) return null

	// Contiguous implausible segments read as ONE jump — same grouping as the
	// IMPOSSIBLE_SPEED flag: «KP 052 → KP 104: 52 km en 12 min», not 11 hops.
	const jumps: ReplayJump[] = []
	let stretchStart = -1
	const closeStretch = (endIndex: number) => {
		const a = entries[stretchStart]
		const b = entries[endIndex]
		const kpA = a.checkpoint ? kpFromCheckpointCode(a.checkpoint.code) : null
		const kpB = b.checkpoint ? kpFromCheckpointCode(b.checkpoint.code) : null
		const km =
			kpA !== null && kpB !== null
				? Math.abs(kpB - kpA)
				: Math.round(
						haversineMeters(
							{ lat: a.checkIn.deviceLat!, lng: a.checkIn.deviceLng! },
							{ lat: b.checkIn.deviceLat!, lng: b.checkIn.deviceLng! }
						) / 1000
					)
		const minutes = Math.max(
			1,
			Math.round((Date.parse(b.checkIn.scannedAt) - Date.parse(a.checkIn.scannedAt)) / 60_000)
		)
		jumps.push({
			lng: (a.checkIn.deviceLng! + b.checkIn.deviceLng!) / 2,
			lat: (a.checkIn.deviceLat! + b.checkIn.deviceLat!) / 2,
			label: `${km} km en ${minutes} min · ≈${Math.round(km / (minutes / 60))} km/h`,
			atT: points[endIndex].t,
		})
		stretchStart = -1
	}
	for (let i = 1; i <= entries.length; i++) {
		let violating = false
		if (i < entries.length) {
			const a = entries[i - 1].checkIn
			const b = entries[i].checkIn
			violating =
				impliedSpeedKmh(
					{ lat: a.deviceLat!, lng: a.deviceLng!, at: a.scannedAt },
					{ lat: b.deviceLat!, lng: b.deviceLng!, at: b.scannedAt }
				) > PLAUSIBLE_SPEED_KMH
		}
		if (violating && stretchStart === -1) stretchStart = i - 1
		if (!violating && stretchStart !== -1) closeStretch(i - 1)
	}
	return { t0, totalT, points, jumps }
}

function segmentFeature(
	from: { lng: number; lat: number },
	to: { lng: number; lat: number },
	verdict: Verdict
): Feature<LineString, { color: string }> {
	return {
		type: "Feature",
		properties: { color: VERDICT_COLOR[verdict] },
		geometry: {
			type: "LineString",
			coordinates: [
				[from.lng, from.lat],
				[to.lng, to.lat],
			],
		},
	}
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

	// ── Replay state: local, ephemeral, never touches the store ──────────────
	const mapRef = useRef<MapLibreGL.Map | null>(null)
	const rafRef = useRef(0)
	const markerRef = useRef<MapLibreGL.Marker | null>(null)
	const [replayStatus, setReplayStatus] = useState<"idle" | "playing" | "done">("idle")
	const [replayClock, setReplayClock] = useState<string | null>(null)
	const [jumpsShown, setJumpsShown] = useState(0)

	const replay = useMemo(() => buildReplay(detail.checkIns), [detail.checkIns])

	const clearReplayArtifacts = useCallback(() => {
		cancelAnimationFrame(rafRef.current)
		markerRef.current?.remove()
		markerRef.current = null
		const map = mapRef.current
		if (!map) return
		try {
			if (map.getLayer(REPLAY_LAYER)) map.removeLayer(REPLAY_LAYER)
			if (map.getSource(REPLAY_SOURCE)) map.removeSource(REPLAY_SOURCE)
			if (map.getLayer(STATIC_TRACE_LAYER)) {
				map.setPaintProperty(STATIC_TRACE_LAYER, "line-opacity", 0.9)
			}
		} catch {
			// style may be mid-reload
		}
	}, [])

	useEffect(() => clearReplayArtifacts, [clearReplayArtifacts])

	const playReplay = useCallback(() => {
		const map = mapRef.current
		if (!map || !replay) return
		clearReplayArtifacts()
		setJumpsShown(0)

		// Reduced motion: no traveling marker — reveal the verdict-colored
		// trace (already on screen) and the jump callouts instantly.
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			setJumpsShown(replay.jumps.length)
			setReplayClock(null)
			setReplayStatus("done")
			return
		}

		try {
			map.setPaintProperty(STATIC_TRACE_LAYER, "line-opacity", 0.12)
			map.addSource(REPLAY_SOURCE, {
				type: "geojson",
				data: { type: "FeatureCollection", features: [] },
			})
			map.addLayer({
				id: REPLAY_LAYER,
				type: "line",
				source: REPLAY_SOURCE,
				paint: { "line-color": ["get", "color"], "line-width": 4, "line-opacity": 0.95 },
				layout: { "line-cap": "round", "line-join": "round" },
			})
		} catch {
			return
		}

		// Same live-position glyph as the control tower.
		const element = document.createElement("div")
		element.className = "relative flex size-3"
		const ping = document.createElement("span")
		ping.className = "absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-500 opacity-60"
		const dot = document.createElement("span")
		dot.className = "relative inline-flex size-3 rounded-full border-2 border-white bg-sky-500"
		element.append(ping, dot)
		const marker = new MapLibreGL.Marker({ element })
			.setLngLat([replay.points[0].lng, replay.points[0].lat])
			.addTo(map)
		markerRef.current = marker

		const { points, totalT, t0, jumps } = replay
		const scale = totalT / REPLAY_DURATION_MS
		const start = performance.now()
		let lastClock = ""
		setReplayStatus("playing")

		const frame = (now: number) => {
			const simT = Math.min(totalT, (now - start) * scale)
			let i = 0
			while (i < points.length - 1 && points[i + 1].t <= simT) i++
			const a = points[i]
			const b = points[Math.min(i + 1, points.length - 1)]
			const span = b.t - a.t
			const f = span > 0 ? Math.min(1, (simT - a.t) / span) : 1
			const position = { lng: a.lng + (b.lng - a.lng) * f, lat: a.lat + (b.lat - a.lat) * f }
			marker.setLngLat([position.lng, position.lat])

			const features: Feature<LineString, { color: string }>[] = []
			for (let k = 1; k <= i; k++) features.push(segmentFeature(points[k - 1], points[k], points[k].verdict))
			if (f > 0 && i < points.length - 1) features.push(segmentFeature(a, position, b.verdict))
			const source = map.getSource(REPLAY_SOURCE) as MapLibreGL.GeoJSONSource | undefined
			source?.setData({ type: "FeatureCollection", features })

			const clock = formatTime(new Date(t0 + simT).toISOString())
			if (clock !== lastClock) {
				lastClock = clock
				setReplayClock(clock)
			}
			const passed = jumps.filter((j) => j.atT <= simT).length
			setJumpsShown((prev) => (prev === passed ? prev : passed))

			if (simT >= totalT) {
				setReplayStatus("done")
				return
			}
			rafRef.current = requestAnimationFrame(frame)
		}
		rafRef.current = requestAnimationFrame(frame)
	}, [replay, clearReplayArtifacts])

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
			<MapCanvas ref={mapRef} bounds={bounds} fitBoundsOptions={{ padding: 56 }}>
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

				{/* Fraud callouts appear as the replay traverses each jump and persist. */}
				{replay?.jumps.slice(0, jumpsShown).map((jump) => (
					<MapMarker key={jump.atT} longitude={jump.lng} latitude={jump.lat} offset={[0, -16]}>
						<MarkerContent>
							<div className="motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in motion-safe:zoom-in-95 rounded-md border border-red-600/50 bg-background/95 px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-red-700 backdrop-blur-sm dark:text-red-400">
								{jump.label}
							</div>
						</MarkerContent>
					</MapMarker>
				))}

				<MapControls position="bottom-right" showZoom />
				<Legend hasMissed={hasMissed} />

				{replay && (
					<div className="absolute bottom-3 left-3 z-10 flex items-center gap-2">
						<Button
							size="sm"
							variant="outline"
							className="bg-background/90 backdrop-blur-sm"
							onClick={playReplay}
						>
							<HugeiconsIcon
								icon={replayStatus === "idle" ? PlayIcon : Refresh01Icon}
								strokeWidth={2}
								data-icon="inline-start"
							/>
							{replayStatus === "idle" ? "Reproducir ronda" : "Repetir"}
						</Button>
						{replayStatus !== "idle" && replayClock && (
							<span className="rounded-md border bg-background/90 px-2.5 py-1.5 text-xs font-medium tabular-nums backdrop-blur-sm">
								{replayClock}
								<span className="text-muted-foreground ml-1.5 font-normal">hora registrada</span>
							</span>
						)}
					</div>
				)}
			</MapCanvas>
		</div>
	)
}
