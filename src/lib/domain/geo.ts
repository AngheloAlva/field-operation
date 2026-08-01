/** Pure geodesic helpers. No I/O, no randomness. */

export interface GeoPoint {
	lat: number
	lng: number
}

/** A geolocated point with an ISO timestamp. */
export interface TimedGeoPoint extends GeoPoint {
	at: string
}

const EARTH_RADIUS_M = 6_371_000

const toRad = (deg: number): number => (deg * Math.PI) / 180

/** Great-circle distance between two points, in meters (haversine formula). */
export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
	const dLat = toRad(b.lat - a.lat)
	const dLng = toRad(b.lng - a.lng)
	const sinLat = Math.sin(dLat / 2)
	const sinLng = Math.sin(dLng / 2)
	const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng
	return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/**
 * Implied straight-line speed between two timed points, in km/h.
 *
 * Zero or negative elapsed time with any displacement is physically
 * impossible, so it reports Infinity; without displacement it reports 0.
 */
export function impliedSpeedKmh(from: TimedGeoPoint, to: TimedGeoPoint): number {
	const meters = haversineMeters(from, to)
	const elapsedMs = Date.parse(to.at) - Date.parse(from.at)
	if (elapsedMs <= 0) return meters === 0 ? 0 : Infinity
	return meters / 1000 / (elapsedMs / 3_600_000)
}
