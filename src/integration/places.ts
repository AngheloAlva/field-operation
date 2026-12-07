/**
 * Place bridge between the two halves of the app.
 *
 * The patrol half knows sites and checkpoints (src/lib); the operations half
 * knows stations (src/ops). Both come from the same corridor
 * (src/lib/seed/corridor.ts), so they share the KP and the place name, but
 * neither stores a reference to the other. These pure helpers are the single
 * place where that join is made. Neither half imports this module's callers.
 *
 * Rules:
 * - A checkpoint is AT a station when its code KP equals the station KP.
 *   Checkpoints without a KP in their code (asset tags) are at a station only
 *   when their site is the station's site and that site starts at the station
 *   and has no other KP inside it (the last corridor place, Terminal Costa).
 * - Facilities inside a station (Station.parentId) are not corridor places.
 */

import type { Checkpoint } from "@/lib/domain/types"
import { kpFromCheckpointCode } from "@/lib/domain/profile"
import type { Station } from "@/ops/lib/domain"
import { shortStationName } from "@/ops/components/shared/stationName"

/** Same slug rule as the patrol seed's site ids (site-<slug of place name>). */
function slug(name: string): string {
	return name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, "-")
}

/** Corridor stations only (no facilities inside a station), sorted by KP. */
export function topLevelStations(stations: readonly Station[]): Station[] {
	return stations.filter((station) => !station.parentId).sort((a, b) => a.km - b.km)
}

/** Patrol site id for a station, e.g. "Estación de Bombeo Río Claro" → "site-rio-claro". */
export function siteIdForStation(station: Station): string {
	return `site-${slug(shortStationName(station.name))}`
}

/** KP encoded in a milestone checkpoint code ("CP-034" → 34); null for asset tags. */
export function checkpointKp(checkpoint: Pick<Checkpoint, "code">): number | null {
	return kpFromCheckpointCode(checkpoint.code)
}

/** The corridor station a checkpoint sits at, or null when it lies between stations. */
export function stationAtCheckpoint(
	checkpoint: Pick<Checkpoint, "code" | "siteId">,
	stations: readonly Station[]
): Station | null {
	const corridor = topLevelStations(stations)
	const kp = checkpointKp(checkpoint)
	if (kp !== null) return corridor.find((station) => station.km === kp) ?? null

	// Asset tags carry no KP: only the last station's site is a single point.
	const last = corridor.at(-1)
	if (last && checkpoint.siteId === siteIdForStation(last)) return last
	return null
}

/** Checkpoints that sit at the given station (see stationAtCheckpoint). */
export function checkpointsAtStation<C extends Pick<Checkpoint, "code" | "siteId">>(
	station: Station,
	checkpoints: readonly C[],
	stations: readonly Station[]
): C[] {
	return checkpoints.filter((cp) => stationAtCheckpoint(cp, stations)?.id === station.id)
}

/** Closest corridor station to a KP; the earlier station wins a tie. */
export function nearestStation(kp: number, stations: readonly Station[]): Station | null {
	let best: Station | null = null
	for (const station of topLevelStations(stations)) {
		if (!best || Math.abs(station.km - kp) < Math.abs(best.km - kp)) best = station
	}
	return best
}
