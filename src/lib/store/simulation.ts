/**
 * Presentation-only state for the simulated field flow (§6.4).
 *
 * This is a dedicated store on purpose: the walkthrough creates check-ins and
 * findings that must NEVER leak into the seeded historical dataset. Resetting
 * the simulation restores this store alone; the app store is untouched.
 *
 * Determinism: the walked route, device readings, clock and photo hashes are
 * all pure functions of the seed and the stop order — every run of the demo
 * produces byte-identical evidence.
 */
import { create } from "zustand"

import { integrityScore } from "@/lib/domain/integrity"
import { kpFromCheckpointCode } from "@/lib/domain/profile"
import { evaluateFieldCheckIn, flushSyncQueue, simulatedReading } from "@/lib/domain/simulation"
import type { Checkpoint, FormItem, ScanMethod, Severity, Verdict } from "@/lib/domain/types"
import { isInNoSignalRange, NO_SIGNAL_RANGE } from "@/lib/seed/corridor"
import { createRng, DEMO_TODAY } from "@/lib/seed/random"
import { useAppStore } from "@/lib/store"
import { selectRouteStopsWithCheckpoints } from "@/lib/store/selectors"

// ─── Static plan, derived once from the seeded dataset ───────────────────────

/** The simulated round: the mountain patrol whose first stretch has no signal. */
export const SIM_ROUTE_ID = "route-cordillera"

export interface SimStop {
	stopId: string
	order: number
	checkpoint: Checkpoint
	kp: number
	/** Cellular coverage at this stop (corridor data, §8.4). */
	online: boolean
	formId: string | null
}

const seed = useAppStore.getState()

export const SIM_ROUTE = seed.routes.find((r) => r.id === SIM_ROUTE_ID) ?? null

const simSchedule = seed.schedules.find((s) => s.routeId === SIM_ROUTE_ID) ?? null
export const SIM_SCHEDULE = simSchedule
export const SIM_AGENT =
	seed.personnel.find((p) => p.id === simSchedule?.assigneeId) ?? seed.personnel[0]

export const SIM_STOPS: SimStop[] = (
	selectRouteStopsWithCheckpoints(seed).get(SIM_ROUTE_ID) ?? []
).map(({ stop, checkpoint }) => {
	const kp = kpFromCheckpointCode(checkpoint.code) ?? 0
	return {
		stopId: stop.id,
		order: stop.order,
		checkpoint,
		kp,
		online: !isInNoSignalRange(kp),
		formId: stop.formId,
	}
})

/** Ordered items of the checklist filled at every stop of the route. */
export const SIM_FORM_ITEMS: FormItem[] = seed.formItems
	.filter((item) => item.formId === (SIM_STOPS[0]?.formId ?? "form-faja"))
	.sort((a, b) => a.order - b.order)

export const SIM_FORM_NAME =
	seed.forms.find((f) => f.id === (SIM_STOPS[0]?.formId ?? ""))?.name ?? "Checklist"

/** KP where cellular coverage returns, for narration. */
export const SIGNAL_RECOVERY_KP = NO_SIGNAL_RANGE.toKp

// ─── Deterministic clock ─────────────────────────────────────────────────────

const START_MINUTES = 7 * 60 + 5 // 07:05, inside the 06:30–13:00 window
const TRAVEL_SPEED_KMH = 38 // mountain gravel road
const DWELL_MINUTES = 6 // time spent at a stop filling the checklist

const BASE_MS = Date.parse(`${DEMO_TODAY}T00:00:00.000Z`)

/** Simulated clock minutes → anchored ISO string (also used by the UI). */
export const simMinutesToIso = (minutes: number): string =>
	new Date(BASE_MS + Math.round(minutes * 60_000)).toISOString()

const minutesToIso = simMinutesToIso

/** Deterministic photo hash per stop — never Math.random. */
const photoHashForStop = (order: number): string => createRng(0x51_d0 + order).hex(16)

// ─── State ───────────────────────────────────────────────────────────────────

export type SimPhase = "briefing" | "scan" | "checklist" | "finding" | "summary"

export interface SimCheckIn {
	stopId: string
	order: number
	label: string
	kp: number
	scannedAt: string
	syncedAt: string | null
	method: ScanMethod
	verdict: Verdict
	distanceM: number
	accuracyM: number
	deviceLat: number
	deviceLng: number
	photoHash: string
}

export interface SimFinding {
	title: string
	severity: Severity
	description: string
	photoHash: string
	stopLabel: string
	createdAt: string
}

interface SimulationState {
	phase: SimPhase
	/** Index into SIM_STOPS of the stop the agent is at. */
	stopIndex: number
	/** Simulated wall clock, minutes from the anchored midnight. */
	clockMinutes: number
	checkIns: SimCheckIn[]
	findings: SimFinding[]
	/** Evaluated scan of the current stop, awaiting its checklist. */
	draft: SimCheckIn | null
	/** Current checklist answers, keyed by form item id. */
	answers: Record<string, string>
	photoTaken: boolean

	start: () => void
	scan: () => void
	setAnswer: (formItemId: string, value: string) => void
	capturePhoto: () => void
	submitChecklist: () => void
	submitFinding: (description: string) => void
	/** Presenter control: auto-complete stops until signal returns or the round ends. */
	autoAdvance: () => void
	reset: () => void
}

const CRITICAL_ITEMS = SIM_FORM_ITEMS.filter((item) => item.criticality === "CRITICAL")

function defaultAnswers(): Record<string, string> {
	const answers: Record<string, string> = {}
	for (const item of SIM_FORM_ITEMS) {
		switch (item.type) {
			case "BOOLEAN":
				// The critical item asks about third-party intervention: "false" is
				// the clean answer; the presenter flips it to raise the finding beat.
				answers[item.id] = item.criticality === "CRITICAL" ? "false" : "true"
				break
			case "SELECT":
				answers[item.id] = item.options[0] ?? ""
				break
			default:
				answers[item.id] = ""
		}
	}
	return answers
}

const INITIAL = {
	phase: "briefing" as SimPhase,
	stopIndex: 0,
	clockMinutes: START_MINUTES,
	checkIns: [] as SimCheckIn[],
	findings: [] as SimFinding[],
	draft: null as SimCheckIn | null,
	answers: {} as Record<string, string>,
	photoTaken: false,
}

/** Moves to the next stop (flushing the queue on regained signal) or ends. */
function advanceFrom(
	stopIndex: number,
	clockMinutes: number,
	checkIns: SimCheckIn[]
): Pick<SimulationState, "phase" | "stopIndex" | "clockMinutes" | "checkIns"> {
	const next = stopIndex + 1
	if (next >= SIM_STOPS.length) {
		// End of the round: whatever is still queued syncs at the terminal stop.
		return {
			phase: "summary",
			stopIndex,
			clockMinutes,
			checkIns: flushSyncQueue(checkIns, minutesToIso(clockMinutes)),
		}
	}
	const from = SIM_STOPS[stopIndex]
	const to = SIM_STOPS[next]
	const arrival = clockMinutes + (Math.abs(to.kp - from.kp) / TRAVEL_SPEED_KMH) * 60
	const flushed =
		to.online && checkIns.some((c) => c.syncedAt === null)
			? flushSyncQueue(checkIns, minutesToIso(arrival))
			: checkIns
	return { phase: "scan", stopIndex: next, clockMinutes: arrival, checkIns: flushed }
}

export const useSimulationStore = create<SimulationState>()((set, get) => ({
	...INITIAL,

	start: () => {
		if (get().phase !== "briefing") return
		set({ phase: "scan", stopIndex: 0, clockMinutes: START_MINUTES })
	},

	scan: () => {
		const state = get()
		if (state.phase !== "scan") return
		const stop = SIM_STOPS[state.stopIndex]
		const scannedAt = minutesToIso(state.clockMinutes)
		const previous = state.checkIns.at(-1)
		const reading = simulatedReading(stop.checkpoint, stop.order)
		const evaluation = evaluateFieldCheckIn({
			checkpoint: stop.checkpoint,
			method: stop.checkpoint.tagType,
			reading,
			scannedAt,
			previous: previous
				? { lat: previous.deviceLat, lng: previous.deviceLng, at: previous.scannedAt }
				: null,
			online: stop.online,
		})
		set({
			phase: "checklist",
			draft: {
				stopId: stop.stopId,
				order: stop.order,
				label: stop.checkpoint.label,
				kp: stop.kp,
				scannedAt,
				syncedAt: evaluation.syncedAt,
				method: stop.checkpoint.tagType,
				verdict: evaluation.verdict,
				distanceM: evaluation.distanceM,
				accuracyM: reading.accuracyM,
				deviceLat: reading.deviceLat,
				deviceLng: reading.deviceLng,
				photoHash: photoHashForStop(stop.order),
			},
			answers: defaultAnswers(),
			photoTaken: false,
		})
	},

	setAnswer: (formItemId, value) => {
		if (get().phase !== "checklist") return
		set({ answers: { ...get().answers, [formItemId]: value } })
	},

	capturePhoto: () => {
		if (get().phase !== "checklist") return
		set({ photoTaken: true })
	},

	submitChecklist: () => {
		const state = get()
		if (state.phase !== "checklist" || state.draft === null) return
		const checkIns = [...state.checkIns, state.draft]
		const clockMinutes = state.clockMinutes + DWELL_MINUTES
		const criticalFailed = CRITICAL_ITEMS.some((item) => state.answers[item.id] === "true")
		if (criticalFailed) {
			set({ checkIns, clockMinutes, draft: null, phase: "finding" })
			return
		}
		set({ draft: null, ...advanceFrom(state.stopIndex, clockMinutes, checkIns) })
	},

	submitFinding: (description) => {
		const state = get()
		if (state.phase !== "finding") return
		const stop = SIM_STOPS[state.stopIndex]
		const finding: SimFinding = {
			title: "Intervención de terceros junto a la faja",
			severity: "HIGH",
			description:
				description.trim() ||
				"Se observan excavaciones no autorizadas en el borde de la servidumbre.",
			photoHash: photoHashForStop(stop.order),
			stopLabel: stop.checkpoint.label,
			createdAt: minutesToIso(state.clockMinutes),
		}
		set({
			findings: [...state.findings, finding],
			...advanceFrom(state.stopIndex, state.clockMinutes, state.checkIns),
		})
	},

	autoAdvance: () => {
		let guard = 0
		while (guard++ <= SIM_STOPS.length) {
			const state = get()
			if (state.phase === "briefing") {
				get().start()
				continue
			}
			if (state.phase !== "scan" && state.phase !== "checklist") break
			const wasOffline = !SIM_STOPS[state.stopIndex].online
			if (get().phase === "scan") get().scan()
			get().submitChecklist()
			const after = get()
			// Pause right when coverage returns so the sync beat is visible.
			if (wasOffline && after.phase === "scan" && SIM_STOPS[after.stopIndex].online) break
		}
	},

	reset: () => set({ ...INITIAL }),
}))

// ─── Derived helpers for the UI ──────────────────────────────────────────────

/** Connectivity at the agent's current position. */
export function selectSimOnline(state: Pick<SimulationState, "phase" | "stopIndex">): boolean {
	if (state.phase === "summary") return true
	return SIM_STOPS[state.stopIndex]?.online ?? true
}

export function selectPendingSyncCount(state: Pick<SimulationState, "checkIns">): number {
	return state.checkIns.filter((c) => c.syncedAt === null).length
}

/** Integrity index of the finished simulated round, from the real engine. */
export function selectSimIntegrity(
	state: Pick<SimulationState, "phase" | "checkIns">
): number | null {
	if (state.phase !== "summary") return null
	return integrityScore({ checkIns: state.checkIns, flags: [] }, SIM_STOPS.length)
}
