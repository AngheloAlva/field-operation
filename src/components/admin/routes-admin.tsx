"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowDown01Icon, ArrowUp01Icon } from "@hugeicons/core-free-icons"
import { useMemo, useState } from "react"

import { ElevationProfile, type ProfileMark } from "@/components/elevation-profile"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
	Map as MapCanvas,
	MapControls,
	MapMarker,
	MapRoute,
	MarkerContent,
	MarkerTooltip,
} from "@/components/ui/map"
import { cn } from "@/lib/utils"
import { interpolateElevation, kpFromCheckpointCode } from "@/lib/domain/profile"
import { formatMinutes, FREQUENCY_LABEL } from "@/lib/labels"
import { CORRIDOR } from "@/lib/seed/corridor"
import { useAppStore } from "@/lib/store"
import { selectPersonById, selectRouteStopsWithCheckpoints } from "@/lib/store/selectors"

const ROUTE_COLOR = "#2563eb" // blue-600, same hue as the sim route

/**
 * Routes admin (§6.6): the seeded routes with their ordered stops, assigned
 * form and schedule window; stop order editable with up/down controls and the
 * route path drawn on the map.
 */
export function RoutesAdmin() {
	const routes = useAppStore((s) => s.routes)
	const schedules = useAppStore((s) => s.schedules)
	const forms = useAppStore((s) => s.forms)
	const moveRouteStop = useAppStore((s) => s.moveRouteStop)
	const stopsByRoute = useAppStore(selectRouteStopsWithCheckpoints)
	const personById = useAppStore(selectPersonById)

	const [selectedRouteId, setSelectedRouteId] = useState(routes[0]?.id ?? "")
	const selectedRoute = routes.find((r) => r.id === selectedRouteId) ?? null
	const stops = useMemo(
		() => stopsByRoute.get(selectedRouteId) ?? [],
		[stopsByRoute, selectedRouteId]
	)
	const schedule = schedules.find((s) => s.routeId === selectedRouteId) ?? null
	const formNameById = useMemo(() => new Map(forms.map((f) => [f.id, f.name])), [forms])

	const routeLine = useMemo<[number, number][]>(
		() => stops.map(({ checkpoint }) => [checkpoint.longitude, checkpoint.latitude]),
		[stops]
	)

	/**
	 * Elevation profile of the selected route (§8.4). Null for routes without
	 * KP extent, e.g. the equipment round at a single site.
	 */
	const profile = useMemo(() => {
		const marks: ProfileMark[] = []
		for (const { checkpoint } of stops) {
			const kp = kpFromCheckpointCode(checkpoint.code)
			if (kp !== null) marks.push({ kp, label: checkpoint.label })
		}
		if (marks.length < 2) return null
		const kps = marks.map((m) => m.kp)
		const fromKp = Math.min(...kps)
		const toKp = Math.max(...kps)
		if (toKp - fromKp < 2) return null
		const drop = interpolateElevation(CORRIDOR, fromKp) - interpolateElevation(CORRIDOR, toKp)
		return { fromKp, toKp, marks, drop }
	}, [stops])

	const bounds = useMemo<[[number, number], [number, number]] | undefined>(() => {
		if (stops.length === 0) return undefined
		let minLng = Infinity
		let minLat = Infinity
		let maxLng = -Infinity
		let maxLat = -Infinity
		for (const { checkpoint } of stops) {
			minLng = Math.min(minLng, checkpoint.longitude)
			minLat = Math.min(minLat, checkpoint.latitude)
			maxLng = Math.max(maxLng, checkpoint.longitude)
			maxLat = Math.max(maxLat, checkpoint.latitude)
		}
		return [
			[minLng, minLat],
			[maxLng, maxLat],
		]
	}, [stops])

	return (
		<div className="gap-y-page grid items-start gap-x-4 lg:grid-cols-[300px_minmax(0,1fr)]">
			<div className="flex flex-col gap-2">
				{routes.map((route) => {
					const selected = route.id === selectedRouteId
					const routeSchedule = schedules.find((s) => s.routeId === route.id) ?? null
					const stopCount = stopsByRoute.get(route.id)?.length ?? 0
					return (
						<button
							key={route.id}
							type="button"
							onClick={() => setSelectedRouteId(route.id)}
							aria-pressed={selected}
							className={cn(
								"bg-card flex flex-col gap-1 rounded-xl border p-3 text-left transition-colors",
								selected ? "border-primary ring-primary/30 ring-2" : "hover:border-foreground/30"
							)}
						>
							<span className="text-sm font-medium">{route.name}</span>
							<span className="text-muted-foreground text-xs">
								{stopCount} paradas · {formatMinutes(route.expectedMinutes)} esperados
							</span>
							{routeSchedule && (
								<span className="text-muted-foreground text-xs">
									{FREQUENCY_LABEL[routeSchedule.frequency]} · {routeSchedule.windowFrom}–
									{routeSchedule.windowTo} ·{" "}
									{personById.get(routeSchedule.assigneeId)?.name ?? "Sin asignar"}
								</span>
							)}
						</button>
					)
				})}
			</div>

			{selectedRoute && (
				<div className="gap-page flex min-w-0 flex-col">
					<div className="relative h-[300px] overflow-hidden rounded-xl border">
						{/* bounds is constructor-only in MapLibre: remount per route to refit. */}
						<MapCanvas key={selectedRoute.id} bounds={bounds} fitBoundsOptions={{ padding: 40 }}>
							<MapRoute
								id="admin-route"
								coordinates={routeLine}
								color={ROUTE_COLOR}
								width={2.5}
								opacity={0.6}
								interactive={false}
							/>
							{stops.map(({ stop, checkpoint }) => (
								<MapMarker
									key={stop.id}
									longitude={checkpoint.longitude}
									latitude={checkpoint.latitude}
								>
									<MarkerContent>
										<span className="bg-background text-foreground flex size-4.5 items-center justify-center rounded-full border text-[13px] font-semibold tabular-nums">
											{stop.order}
										</span>
									</MarkerContent>
									<MarkerTooltip offset={10}>
										<span className="font-medium">{checkpoint.label}</span>
										<span className="opacity-70"> · parada {stop.order}</span>
									</MarkerTooltip>
								</MapMarker>
							))}
							<MapControls position="bottom-right" showZoom />
						</MapCanvas>
					</div>

					{profile && (
						<Card className="gap-0 py-0">
							<CardHeader className="border-b py-4 [.border-b]:pb-4">
								<CardTitle className="text-sm">Perfil de elevación</CardTitle>
								<CardDescription className="text-xs">
									{profile.drop > 0
										? `Descenso de ${profile.drop} m entre el KP ${String(profile.fromKp).padStart(3, "0")} y el KP ${String(profile.toKp).padStart(3, "0")}`
										: `Tramo KP ${String(profile.fromKp).padStart(3, "0")} – KP ${String(profile.toKp).padStart(3, "0")}`}{" "}
									· los puntos de control marcados sobre el terreno
								</CardDescription>
							</CardHeader>
							<CardContent className="px-3 pt-4 pb-3">
								<ElevationProfile
									fromKp={profile.fromKp}
									toKp={profile.toKp}
									marks={profile.marks}
								/>
							</CardContent>
						</Card>
					)}

					<Card className="gap-0 py-0">
						<CardHeader className="border-b py-4 [.border-b]:pb-4">
							<CardTitle className="text-sm">Paradas de «{selectedRoute.name}»</CardTitle>
							<CardDescription className="text-xs">
								{selectedRoute.description ?? "Recorrido ordenado de puntos de control"}
								{schedule &&
									` · Ventana ${schedule.windowFrom}–${schedule.windowTo} (${FREQUENCY_LABEL[schedule.frequency].toLowerCase()})`}
							</CardDescription>
						</CardHeader>
						<CardContent className="max-h-[380px] divide-y overflow-y-auto p-0">
							{stops.map(({ stop, checkpoint }, index) => (
								<div key={stop.id} className="flex items-center gap-3 px-4 py-2">
									<span className="text-muted-foreground w-6 shrink-0 text-right text-xs tabular-nums">
										{stop.order}
									</span>
									<div className="min-w-0 flex-1">
										<p className="truncate text-sm font-medium">{checkpoint.label}</p>
										<p className="text-muted-foreground text-xs">
											{checkpoint.code} · {checkpoint.tagType} ·{" "}
											{stop.formId
												? (formNameById.get(stop.formId) ?? "Formulario desconocido")
												: "Sin formulario"}
										</p>
									</div>
									<div className="flex items-center gap-1">
										<Button
											variant="outline"
											size="icon-xs"
											aria-label={`Subir parada ${stop.order}`}
											disabled={index === 0}
											onClick={() => moveRouteStop(stop.id, "up")}
										>
											<HugeiconsIcon icon={ArrowUp01Icon} strokeWidth={2} />
										</Button>
										<Button
											variant="outline"
											size="icon-xs"
											aria-label={`Bajar parada ${stop.order}`}
											disabled={index === stops.length - 1}
											onClick={() => moveRouteStop(stop.id, "down")}
										>
											<HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} />
										</Button>
									</div>
								</div>
							))}
						</CardContent>
					</Card>
				</div>
			)}
		</div>
	)
}
