/**
 * Presentation-only live feed for the control tower (§6.1).
 *
 * While the presenter talks, today's in-progress rounds keep advancing: every
 * few seconds a check-in "arrives", traces extend on the map, KPIs move and an
 * occasional integrity flag slides into the anomaly tray. Same contract as the
 * field simulation (`simulation.ts`): a dedicated ephemeral store whose events
 * NEVER leak into the seeded historical dataset — remounting the tower resets
 * the feed, and the app store is untouched.
 *
 * Determinism: the whole event script is a pure function of the seed. Every
 * demo run produces the same check-ins, in the same order, with the same
 * verdicts and flags. Only the wall-clock pacing between events is elapsed
 * time; the *content* is fixed.
 */
import { create } from "zustand"

import { haversineMeters, impliedSpeedKmh } from "@/lib/domain/geo"
import { integrityScore } from "@/lib/domain/integrity"
import { kpFromCheckpointCode } from "@/lib/domain/profile"
import type { CheckIn, IntegrityFlag } from "@/lib/domain/types"
import { deriveVerdict, MAX_ACCEPTABLE_ACCURACY_M } from "@/lib/domain/verdict"
import { createRng, DEMO_TODAY } from "@/lib/seed/random"
import { useAppStore } from "@/lib/store"
import { selectRouteStopsWithCheckpoints } from "@/lib/store/selectors"

const LIVE_SEED = 0x71fe_2026
const TRAVEL_SPEED_KMH = 38 // same mountain-road pace as the field simulation

export type TowerLiveEvent =
	| {
			kind: "check-in"
			/** Milliseconds to wait after the previous event before applying. */
			delayMs: number
			checkIn: CheckIn
			flag: IntegrityFlag | null
	  }
	| {
			kind: "completed"
			delayMs: number
			executionId: string
			finishedAt: string
			integrityScore: number
	  }

/** Builds the deterministic continuation of today's in-progress rounds. */
function buildScript(): TowerLiveEvent[] {
	const seed = useAppStore.getState()
	const rng = createRng(LIVE_SEED)
	const stopsByRoute = selectRouteStopsWithCheckpoints(seed)

	const inProgress = seed.executions.filter(
		(e) => e.startedAt.startsWith(DEMO_TODAY) && e.status === "IN_PROGRESS"
	)

	type ScriptedEvent =
		| { kind: "check-in"; checkIn: CheckIn; flag: IntegrityFlag | null }
		| { kind: "completed"; executionId: string; finishedAt: string; integrityScore: number }
	const scripted: Array<{ at: number; event: ScriptedEvent }> = []
	let liveN = 0
	let flagN = 0

	// The longest continuation carries the one scripted anomaly beat.
	const remainingCounts = inProgress.map((e) => {
		const stops = stopsByRoute.get(e.routeId) ?? []
		const visited = new Set(
			seed.checkIns.filter((c) => c.executionId === e.id).map((c) => c.routeStopId)
		)
		return { id: e.id, remaining: stops.filter(({ stop }) => !visited.has(stop.id)).length }
	})
	const anomalyExecutionId = remainingCounts.reduce(
		(best, r) => (r.remaining > best.remaining ? r : best),
		{ id: "", remaining: -1 }
	).id
	const ANOMALY_AT_INDEX = 2

	for (const execution of inProgress) {
		const stops = stopsByRoute.get(execution.routeId) ?? []
		const own = seed.checkIns
			.filter((c) => c.executionId === execution.id)
			.sort((a, b) => a.scannedAt.localeCompare(b.scannedAt))
		const visitedStopIds = new Set(own.map((c) => c.routeStopId))
		const remaining = stops.filter(({ stop }) => !visitedStopIds.has(stop.id))
		if (remaining.length === 0) continue

		const last = own.at(-1)
		const lastStop = last ? stops.find(({ stop }) => stop.id === last.routeStopId) : undefined
		let prevMs = last ? Date.parse(last.scannedAt) : Date.parse(execution.startedAt)
		let prevKp = lastStop ? kpFromCheckpointCode(lastStop.checkpoint.code) : null
		let prev =
			last && last.deviceLat !== null && last.deviceLng !== null
				? { lat: last.deviceLat, lng: last.deviceLng, at: last.scannedAt }
				: null

		const liveCheckIns: CheckIn[] = []
		const liveFlags: IntegrityFlag[] = []

		remaining.forEach(({ stop, checkpoint }, index) => {
			const kp = kpFromCheckpointCode(checkpoint.code)
			const gapKm = kp !== null && prevKp !== null ? Math.abs(kp - prevKp) : 0
			const travelMin =
				gapKm === 0 ? rng.float(8, 14) : (gapKm / TRAVEL_SPEED_KMH) * 60 + rng.float(4, 8)
			const arrivalMs = prevMs + Math.round(travelMin * 60_000)
			const scannedAt = new Date(arrivalMs).toISOString()

			const offsetM = rng.float(3, 25)
			const angle = rng.float(0, Math.PI * 2)
			const deviceLat = checkpoint.latitude + (offsetM * Math.cos(angle)) / 111_320
			const deviceLng =
				checkpoint.longitude +
				(offsetM * Math.sin(angle)) / (111_320 * Math.cos((checkpoint.latitude * Math.PI) / 180))
			const poorGps = execution.id === anomalyExecutionId && index === ANOMALY_AT_INDEX
			const accuracyM = Math.round((poorGps ? rng.float(120, 240) : rng.float(4, 28)) * 10) / 10
			const distanceM =
				Math.round(
					haversineMeters(
						{ lat: deviceLat, lng: deviceLng },
						{ lat: checkpoint.latitude, lng: checkpoint.longitude }
					) * 10
				) / 10
			const speedSincePrev = prev
				? impliedSpeedKmh(prev, { lat: deviceLat, lng: deviceLng, at: scannedAt })
				: null

			// Raw inputs above; the verdict is derived by the engine, always.
			const verdict = deriveVerdict({
				method: checkpoint.tagType,
				deviceLat,
				deviceLng,
				accuracyM,
				distanceM,
				radiusM: checkpoint.radiusM,
				mockLocation: false,
				impliedSpeedKmh: speedSincePrev,
			})

			liveN++
			const checkIn: CheckIn = {
				id: `chk-live-${String(liveN).padStart(3, "0")}`,
				executionId: execution.id,
				routeStopId: stop.id,
				scannedAt,
				syncedAt: new Date(arrivalMs + Math.round(rng.float(3, 24) * 1000)).toISOString(),
				method: checkpoint.tagType,
				deviceLat: Math.round(deviceLat * 1_000_000) / 1_000_000,
				deviceLng: Math.round(deviceLng * 1_000_000) / 1_000_000,
				accuracyM,
				distanceM,
				mockLocation: false,
				verdict,
				overrideReason: null,
			}
			liveCheckIns.push(checkIn)

			let flag: IntegrityFlag | null = null
			if (accuracyM > MAX_ACCEPTABLE_ACCURACY_M) {
				flagN++
				flag = {
					id: `flag-live-${String(flagN).padStart(3, "0")}`,
					executionId: execution.id,
					type: "POOR_GPS_ACCURACY",
					detail: `«${checkpoint.label}»: precisión GPS de ±${Math.round(accuracyM)} m, insuficiente como evidencia.`,
					createdAt: scannedAt,
				}
				liveFlags.push(flag)
			}

			scripted.push({ at: arrivalMs, event: { kind: "check-in", checkIn, flag } })

			prevMs = arrivalMs
			prevKp = kp ?? prevKp
			prev = { lat: deviceLat, lng: deviceLng, at: scannedAt }
		})

		const finishedMs = prevMs + Math.round(rng.float(3, 7) * 60_000)
		scripted.push({
			at: finishedMs,
			event: {
				kind: "completed",
				executionId: execution.id,
				finishedAt: new Date(finishedMs).toISOString(),
				integrityScore: integrityScore(
					{ checkIns: [...own, ...liveCheckIns], flags: liveFlags },
					stops.length
				),
			},
		})
	}

	scripted.sort((a, b) => a.at - b.at)

	// Wall-clock pacing: one quiet event at a time while the presenter talks.
	return scripted.map(({ event }, index): TowerLiveEvent => {
		const delayMs =
			event.kind === "completed" ? rng.int(1800, 2600) : index === 0 ? 5200 : rng.int(7500, 9800)
		return { ...event, delayMs }
	})
}

/** Module-level singleton; pure function of the seed, hydration-safe. */
export const TOWER_LIVE_EVENTS: TowerLiveEvent[] = buildScript()

interface TowerLiveState {
	/** How many events of the script have been applied. */
	applied: number
	advance: () => void
	reset: () => void
}

export const useTowerLiveStore = create<TowerLiveState>()((set, get) => ({
	applied: 0,
	advance: () => {
		if (get().applied < TOWER_LIVE_EVENTS.length) set({ applied: get().applied + 1 })
	},
	reset: () => set({ applied: 0 }),
}))

// ─── Derived views over the applied prefix ───────────────────────────────────

/** Live check-ins so far, grouped by execution, in arrival order. */
export function liveCheckInsUpTo(applied: number): Map<string, CheckIn[]> {
	const map = new Map<string, CheckIn[]>()
	for (const event of TOWER_LIVE_EVENTS.slice(0, applied)) {
		if (event.kind !== "check-in") continue
		const list = map.get(event.checkIn.executionId)
		if (list) list.push(event.checkIn)
		else map.set(event.checkIn.executionId, [event.checkIn])
	}
	return map
}

/** Live integrity flags so far, newest first (tray order). */
export function liveFlagsUpTo(applied: number): IntegrityFlag[] {
	const flags: IntegrityFlag[] = []
	for (const event of TOWER_LIVE_EVENTS.slice(0, applied)) {
		if (event.kind === "check-in" && event.flag) flags.push(event.flag)
	}
	return flags.reverse()
}

/** Rounds completed live so far: execution id → closing data. */
export function liveCompletionsUpTo(
	applied: number
): Map<string, { finishedAt: string; integrityScore: number }> {
	const map = new Map<string, { finishedAt: string; integrityScore: number }>()
	for (const event of TOWER_LIVE_EVENTS.slice(0, applied)) {
		if (event.kind === "completed") {
			map.set(event.executionId, {
				finishedAt: event.finishedAt,
				integrityScore: event.integrityScore,
			})
		}
	}
	return map
}
