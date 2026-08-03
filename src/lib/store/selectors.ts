/**
 * Derived data over the flat seed dataset. Every join/derivation the screens
 * need lives here as a memoized pure function of store slices — never as
 * duplicated state.
 *
 * Memoization is last-call, keyed on argument identity: store slices only get
 * a new reference when a mutation replaces them, so caches hold across renders.
 */
import {
	aggregateIntegrityBy,
	countFlagsByType,
	integrityOverview,
	integrityTrend,
	isSevereFlag,
	type TrendBucket,
} from "@/lib/domain/stats"
import { kpFromCheckpointCode } from "@/lib/domain/profile"
import type {
	CheckIn,
	Checkpoint,
	Execution,
	Finding,
	FormItem,
	IntegrityFlag,
	Person,
	Response,
	Route,
	RouteStop,
	Schedule,
	SeedData,
	Verdict,
	WorkRequest,
} from "@/lib/domain/types"
import { CORRIDOR, type CorridorKind } from "@/lib/seed/corridor"
import { DEMO_TODAY } from "@/lib/seed/random"

const DAY_MS = 86_400_000
const TODAY_MS = Date.parse(`${DEMO_TODAY}T00:00:00.000Z`)

/** Last-call memoizer keyed on argument identity (Object.is). */
function memo<Args extends readonly unknown[], R>(fn: (...args: Args) => R): (...args: Args) => R {
	let called = false
	let lastArgs: Args | null = null
	let lastResult: R
	return (...args: Args) => {
		if (called && lastArgs !== null && args.every((a, i) => Object.is(a, lastArgs![i]))) {
			return lastResult
		}
		called = true
		lastArgs = args
		lastResult = fn(...args)
		return lastResult
	}
}

// ─── Index maps ──────────────────────────────────────────────────────────────

const routeByIdOf = memo((routes: Route[]) => new Map(routes.map((r) => [r.id, r])))
const personByIdOf = memo((personnel: Person[]) => new Map(personnel.map((p) => [p.id, p])))
const checkpointByIdOf = memo(
	(checkpoints: Checkpoint[]) => new Map(checkpoints.map((c) => [c.id, c]))
)
const routeStopByIdOf = memo((routeStops: RouteStop[]) => new Map(routeStops.map((s) => [s.id, s])))
const executionByIdOf = memo((executions: Execution[]) => new Map(executions.map((e) => [e.id, e])))
const formItemByIdOf = memo((formItems: FormItem[]) => new Map(formItems.map((i) => [i.id, i])))

const checkInsByExecutionOf = memo((checkIns: CheckIn[]) => {
	const map = new Map<string, CheckIn[]>()
	for (const checkIn of checkIns) {
		const list = map.get(checkIn.executionId)
		if (list) list.push(checkIn)
		else map.set(checkIn.executionId, [checkIn])
	}
	for (const list of map.values()) {
		list.sort((a, b) => a.scannedAt.localeCompare(b.scannedAt))
	}
	return map
})

const responsesByCheckInOf = memo((responses: Response[]) => {
	const map = new Map<string, Response[]>()
	for (const response of responses) {
		const list = map.get(response.checkInId)
		if (list) list.push(response)
		else map.set(response.checkInId, [response])
	}
	return map
})

const flagsByExecutionOf = memo((flags: IntegrityFlag[]) => {
	const map = new Map<string, IntegrityFlag[]>()
	for (const flag of flags) {
		const list = map.get(flag.executionId)
		if (list) list.push(flag)
		else map.set(flag.executionId, [flag])
	}
	return map
})

const stopsByRouteOf = memo((routeStops: RouteStop[]) => {
	const map = new Map<string, RouteStop[]>()
	for (const stop of routeStops) {
		const list = map.get(stop.routeId)
		if (list) list.push(stop)
		else map.set(stop.routeId, [stop])
	}
	for (const list of map.values()) list.sort((a, b) => a.order - b.order)
	return map
})

export const selectCheckpointById = (s: SeedData) => checkpointByIdOf(s.checkpoints)
export const selectRouteById = (s: SeedData) => routeByIdOf(s.routes)
export const selectPersonById = (s: SeedData) => personByIdOf(s.personnel)
export const selectFormItemById = (s: SeedData) => formItemByIdOf(s.formItems)

// ─── Today (vs the fixed DEMO_TODAY anchor) ──────────────────────────────────

const todayExecutionsOf = memo((executions: Execution[]) =>
	executions
		.filter((e) => e.startedAt.startsWith(DEMO_TODAY))
		.sort((a, b) => a.startedAt.localeCompare(b.startedAt))
)

/** Today's executions, ordered by start time. */
export const selectTodayExecutions = (s: SeedData) => todayExecutionsOf(s.executions)

export interface TodayBuckets {
	programadas: number
	completadas: number
	enCurso: number
	vencidas: number
}

const todayBucketsOf = memo((executions: Execution[], schedules: Schedule[]): TodayBuckets => {
	const today = todayExecutionsOf(executions)
	const executed = new Set(today.map((e) => `${e.routeId}|${e.assigneeId}`))
	// "Programadas" = active schedules due today with no execution yet. Only
	// DAILY schedules are unconditionally due; the seed's WEEKLY route runs on
	// another weekday, so counting it as pending today would be false.
	const programadas = schedules.filter(
		(sch) =>
			sch.active && sch.frequency === "DAILY" && !executed.has(`${sch.routeId}|${sch.assigneeId}`)
	).length
	return {
		programadas,
		completadas: today.filter((e) => e.status === "COMPLETED").length,
		enCurso: today.filter((e) => e.status === "IN_PROGRESS").length,
		vencidas: today.filter((e) => e.status === "EXPIRED").length,
	}
})

export const selectTodayBuckets = (s: SeedData) => todayBucketsOf(s.executions, s.schedules)

/** Average integrity score of completed executions in the last 30 days. */
const averageIntegrityOf = memo((executions: Execution[]): number | null => {
	const cutoff = TODAY_MS - 30 * DAY_MS
	const scores = executions
		.filter(
			(e) =>
				e.status === "COMPLETED" && e.integrityScore !== null && Date.parse(e.startedAt) >= cutoff
		)
		.map((e) => e.integrityScore as number)
	if (scores.length === 0) return null
	return Math.round(scores.reduce((sum, v) => sum + v, 0) / scores.length)
})

export const selectAverageIntegrity = (s: SeedData) => averageIntegrityOf(s.executions)

const openFindingsCountOf = memo(
	(findings: Finding[]) => findings.filter((f) => f.status === "OPEN").length
)

export const selectOpenFindingsCount = (s: SeedData) => openFindingsCountOf(s.findings)

// ─── Anomaly tray ────────────────────────────────────────────────────────────

export interface AnomalyRow {
	flag: IntegrityFlag
	execution: Execution | null
	route: Route | null
	person: Person | null
}

const ANOMALY_WINDOW_DAYS = 7

const recentAnomaliesOf = memo(
	(
		flags: IntegrityFlag[],
		executions: Execution[],
		routes: Route[],
		personnel: Person[]
	): AnomalyRow[] => {
		const executionById = executionByIdOf(executions)
		const routeById = routeByIdOf(routes)
		const personById = personByIdOf(personnel)
		const cutoff = TODAY_MS - ANOMALY_WINDOW_DAYS * DAY_MS
		return flags
			.filter((f) => Date.parse(f.createdAt) >= cutoff)
			.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
			.map((flag) => {
				const execution = executionById.get(flag.executionId) ?? null
				return {
					flag,
					execution,
					route: execution ? (routeById.get(execution.routeId) ?? null) : null,
					person: execution ? (personById.get(execution.assigneeId) ?? null) : null,
				}
			})
	}
)

/** Recent integrity flags (last 7 anchored days) joined for display. */
export const selectRecentAnomalies = (s: SeedData) =>
	recentAnomaliesOf(s.integrityFlags, s.executions, s.routes, s.personnel)

// ─── Execution lists and detail ──────────────────────────────────────────────

export interface ExecutionRow {
	execution: Execution
	route: Route | null
	person: Person | null
}

const recentExecutionsOf = memo(
	(
		executions: Execution[],
		routes: Route[],
		personnel: Person[],
		limit: number
	): ExecutionRow[] => {
		const routeById = routeByIdOf(routes)
		const personById = personByIdOf(personnel)
		return [...executions]
			.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
			.slice(0, limit)
			.map((execution) => ({
				execution,
				route: routeById.get(execution.routeId) ?? null,
				person: personById.get(execution.assigneeId) ?? null,
			}))
	}
)

export const selectRecentExecutions = (s: SeedData, limit = 10) =>
	recentExecutionsOf(s.executions, s.routes, s.personnel, limit)

export interface ExecutionListRow {
	execution: Execution
	route: Route | null
	person: Person | null
	checkInCount: number
	flagCount: number
	/** Worst check-in verdict of the execution (null without check-ins). */
	worstVerdict: Verdict | null
}

const VERDICT_RANK: Record<Verdict, number> = { VERIFIED: 0, WEAK: 1, MANUAL: 2, SUSPECT: 3 }

const executionListOf = memo(
	(
		executions: Execution[],
		routes: Route[],
		personnel: Person[],
		checkIns: CheckIn[],
		flags: IntegrityFlag[]
	): ExecutionListRow[] => {
		const routeById = routeByIdOf(routes)
		const personById = personByIdOf(personnel)
		const checkInsByExecution = checkInsByExecutionOf(checkIns)
		const flagsByExecution = flagsByExecutionOf(flags)
		return [...executions]
			.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
			.map((execution) => {
				const own = checkInsByExecution.get(execution.id) ?? []
				let worstVerdict: Verdict | null = null
				for (const checkIn of own) {
					if (worstVerdict === null || VERDICT_RANK[checkIn.verdict] > VERDICT_RANK[worstVerdict]) {
						worstVerdict = checkIn.verdict
					}
				}
				return {
					execution,
					route: routeById.get(execution.routeId) ?? null,
					person: personById.get(execution.assigneeId) ?? null,
					checkInCount: own.length,
					flagCount: (flagsByExecution.get(execution.id) ?? []).length,
					worstVerdict,
				}
			})
	}
)

/** Every execution joined for the list screen, newest first. */
export const selectExecutionList = (s: SeedData) =>
	executionListOf(s.executions, s.routes, s.personnel, s.checkIns, s.integrityFlags)

/** Planned stops of a route with their checkpoints, in order. */
const routeStopsWithCheckpointsOf = memo((routeStops: RouteStop[], checkpoints: Checkpoint[]) => {
	const stopsByRoute = stopsByRouteOf(routeStops)
	const checkpointById = checkpointByIdOf(checkpoints)
	const map = new Map<string, Array<{ stop: RouteStop; checkpoint: Checkpoint }>>()
	for (const [routeId, stops] of stopsByRoute) {
		map.set(
			routeId,
			stops
				.map((stop) => ({ stop, checkpoint: checkpointById.get(stop.checkpointId) }))
				.filter((e): e is { stop: RouteStop; checkpoint: Checkpoint } => e.checkpoint !== undefined)
		)
	}
	return map
})

export const selectRouteStopsWithCheckpoints = (s: SeedData) =>
	routeStopsWithCheckpointsOf(s.routeStops, s.checkpoints)

export interface CheckInDetail {
	checkIn: CheckIn
	stop: RouteStop | null
	checkpoint: Checkpoint | null
	responses: Response[]
}

export interface ExecutionDetail {
	execution: Execution
	route: Route | null
	person: Person | null
	checkIns: CheckInDetail[]
	findings: Finding[]
	flags: IntegrityFlag[]
}

const executionDetailOf = memo((s: SeedData, executionId: string): ExecutionDetail | null => {
	const execution = executionByIdOf(s.executions).get(executionId)
	if (!execution) return null
	const routeStopById = routeStopByIdOf(s.routeStops)
	const checkpointById = checkpointByIdOf(s.checkpoints)
	const responsesByCheckIn = responsesByCheckInOf(s.responses)
	const checkIns = (checkInsByExecutionOf(s.checkIns).get(executionId) ?? []).map((checkIn) => {
		const stop = routeStopById.get(checkIn.routeStopId) ?? null
		return {
			checkIn,
			stop,
			checkpoint: stop ? (checkpointById.get(stop.checkpointId) ?? null) : null,
			responses: responsesByCheckIn.get(checkIn.id) ?? [],
		}
	})
	return {
		execution,
		route: routeByIdOf(s.routes).get(execution.routeId) ?? null,
		person: personByIdOf(s.personnel).get(execution.assigneeId) ?? null,
		checkIns,
		findings: s.findings.filter((f) => f.executionId === executionId),
		flags: flagsByExecutionOf(s.integrityFlags).get(executionId) ?? [],
	}
})

/** Execution with its check-ins, checkpoints, responses, findings and flags. */
export const selectExecutionDetail = (s: SeedData, executionId: string) =>
	executionDetailOf(s, executionId)

export interface DuplicatePhotoUse {
	executionId: string
	routeName: string
	personName: string
	checkpointLabel: string
	scannedAt: string
	url: string
}

export interface DuplicatePhotoEvidencePair {
	hash: string
	/** The reused photo as registered in the inspected execution. */
	current: DuplicatePhotoUse
	/** The earliest registration of the same hash, in another execution. */
	original: DuplicatePhotoUse
}

const duplicatePhotoEvidenceOf = memo(
	(s: SeedData, executionId: string): DuplicatePhotoEvidencePair[] => {
		const ownCheckIns = checkInsByExecutionOf(s.checkIns).get(executionId) ?? []
		const ownCheckInIds = new Set(ownCheckIns.map((c) => c.id))
		const targetHashes = new Set<string>()
		for (const response of s.responses) {
			if (response.photoHash && ownCheckInIds.has(response.checkInId)) {
				targetHashes.add(response.photoHash)
			}
		}
		if (targetHashes.size === 0) return []

		const checkInById = new Map(s.checkIns.map((c) => [c.id, c]))
		const executionById = executionByIdOf(s.executions)
		const routeById = routeByIdOf(s.routes)
		const personById = personByIdOf(s.personnel)
		const routeStopById = routeStopByIdOf(s.routeStops)
		const checkpointById = checkpointByIdOf(s.checkpoints)

		const usesByHash = new Map<string, DuplicatePhotoUse[]>()
		for (const response of s.responses) {
			if (!response.photoHash || !targetHashes.has(response.photoHash)) continue
			const checkIn = checkInById.get(response.checkInId)
			if (!checkIn) continue
			const execution = executionById.get(checkIn.executionId)
			const stop = routeStopById.get(checkIn.routeStopId)
			const use: DuplicatePhotoUse = {
				executionId: checkIn.executionId,
				routeName: execution ? (routeById.get(execution.routeId)?.name ?? "—") : "—",
				personName: execution ? (personById.get(execution.assigneeId)?.name ?? "—") : "—",
				checkpointLabel: stop ? (checkpointById.get(stop.checkpointId)?.label ?? "—") : "—",
				scannedAt: checkIn.scannedAt,
				url: response.photoUrls[0] ?? `photo://${response.photoHash}`,
			}
			const list = usesByHash.get(response.photoHash)
			if (list) list.push(use)
			else usesByHash.set(response.photoHash, [use])
		}

		const pairs: DuplicatePhotoEvidencePair[] = []
		for (const [hash, uses] of usesByHash) {
			const ordered = [...uses].sort((a, b) => a.scannedAt.localeCompare(b.scannedAt))
			const original = ordered[0]
			const current = ordered.find(
				(u) => u.executionId === executionId && u.executionId !== original.executionId
			)
			if (!current) continue
			pairs.push({ hash, current, original })
		}
		return pairs
	}
)

/** Photo-hash reuse pairs incriminating this execution (§8.3 b), if any. */
export const selectDuplicatePhotoEvidence = (s: SeedData, executionId: string) =>
	duplicatePhotoEvidenceOf(s, executionId)

// ─── Geometry: checkpoints, polylines, traces ────────────────────────────────

export type CheckpointKind = CorridorKind | "FAJA" | "ASSET"

export interface CheckpointMarker {
	checkpoint: Checkpoint
	kind: CheckpointKind
	kp: number | null
}

const MILESTONE_KIND_BY_KP = new Map<number, CorridorKind>(CORRIDOR.map((p) => [p.kp, p.kind]))

const checkpointMarkersOf = memo((checkpoints: Checkpoint[]): CheckpointMarker[] =>
	checkpoints.map((checkpoint) => {
		const kp = kpFromCheckpointCode(checkpoint.code)
		const kind: CheckpointKind = checkpoint.assetId
			? "ASSET"
			: kp !== null && MILESTONE_KIND_BY_KP.has(kp)
				? MILESTONE_KIND_BY_KP.get(kp)!
				: "FAJA"
		return { checkpoint, kind, kp }
	})
)

/** All checkpoints with their corridor kind (milestone kind, FAJA or ASSET). */
export const selectCheckpointMarkers = (s: SeedData) => checkpointMarkersOf(s.checkpoints)

/** `[lng, lat]` corridor polyline over patrol checkpoints, in KP order. */
const corridorLineOf = memo((checkpoints: Checkpoint[]): [number, number][] =>
	checkpointMarkersOf(checkpoints)
		.filter((m) => m.kp !== null && m.kind !== "ASSET")
		.sort((a, b) => (a.kp ?? 0) - (b.kp ?? 0))
		.map((m) => [m.checkpoint.longitude, m.checkpoint.latitude])
)

export const selectCorridorLine = (s: SeedData) => corridorLineOf(s.checkpoints)

/** `[[minLng, minLat], [maxLng, maxLat]]` over every checkpoint. */
const corridorBoundsOf = memo((checkpoints: Checkpoint[]): [[number, number], [number, number]] => {
	let minLng = Infinity
	let minLat = Infinity
	let maxLng = -Infinity
	let maxLat = -Infinity
	for (const c of checkpoints) {
		minLng = Math.min(minLng, c.longitude)
		minLat = Math.min(minLat, c.latitude)
		maxLng = Math.max(maxLng, c.longitude)
		maxLat = Math.max(maxLat, c.latitude)
	}
	return [
		[minLng, minLat],
		[maxLng, maxLat],
	]
})

export const selectCorridorBounds = (s: SeedData) => corridorBoundsOf(s.checkpoints)

export interface RoutePolyline {
	routeId: string
	name: string
	coordinates: [number, number][]
}

const routePolylinesOf = memo(
	(routes: Route[], routeStops: RouteStop[], checkpoints: Checkpoint[]): RoutePolyline[] => {
		const stopsByRoute = stopsByRouteOf(routeStops)
		const checkpointById = checkpointByIdOf(checkpoints)
		return routes.map((route) => ({
			routeId: route.id,
			name: route.name,
			coordinates: (stopsByRoute.get(route.id) ?? [])
				.map((stop) => checkpointById.get(stop.checkpointId))
				.filter((c): c is Checkpoint => c !== undefined)
				.map((c) => [c.longitude, c.latitude] as [number, number]),
		}))
	}
)

/** Ordered checkpoint coordinates per route. */
export const selectRoutePolylines = (s: SeedData) =>
	routePolylinesOf(s.routes, s.routeStops, s.checkpoints)

export interface TracePoint {
	checkInId: string
	lng: number
	lat: number
	verdict: Verdict
}

export interface TraceSegment {
	from: [number, number]
	to: [number, number]
	/** Verdict of the arrival check-in — colors the segment. */
	verdict: Verdict
}

export interface ExecutionTrace {
	executionId: string
	status: Execution["status"]
	points: TracePoint[]
	segments: TraceSegment[]
}

function traceFor(execution: Execution, checkIns: CheckIn[]): ExecutionTrace {
	const points: TracePoint[] = []
	for (const checkIn of checkIns) {
		if (checkIn.deviceLat === null || checkIn.deviceLng === null) continue
		points.push({
			checkInId: checkIn.id,
			lng: checkIn.deviceLng,
			lat: checkIn.deviceLat,
			verdict: checkIn.verdict,
		})
	}
	const segments: TraceSegment[] = []
	for (let i = 1; i < points.length; i++) {
		segments.push({
			from: [points[i - 1].lng, points[i - 1].lat],
			to: [points[i].lng, points[i].lat],
			verdict: points[i].verdict,
		})
	}
	return { executionId: execution.id, status: execution.status, points, segments }
}

const executionTraceOf = memo((s: SeedData, executionId: string): ExecutionTrace | null => {
	const execution = executionByIdOf(s.executions).get(executionId)
	if (!execution) return null
	return traceFor(execution, checkInsByExecutionOf(s.checkIns).get(executionId) ?? [])
})

/** Ordered check-in coordinates with a verdict per segment. */
export const selectExecutionTrace = (s: SeedData, executionId: string) =>
	executionTraceOf(s, executionId)

/**
 * Traces drawn on the control tower map: today's executions plus recent
 * (last 7 anchored days) executions holding a SUSPECT check-in — the seeded
 * IMPOSSIBLE_SPEED fraud among them, visibly red.
 */
const towerTracesOf = memo((executions: Execution[], checkIns: CheckIn[]): ExecutionTrace[] => {
	const byExecution = checkInsByExecutionOf(checkIns)
	const cutoff = TODAY_MS - ANOMALY_WINDOW_DAYS * DAY_MS
	const drawn = executions.filter((e) => {
		if (e.startedAt.startsWith(DEMO_TODAY)) return true
		if (Date.parse(e.startedAt) < cutoff) return false
		return (byExecution.get(e.id) ?? []).some((c) => c.verdict === "SUSPECT")
	})
	return drawn.map((e) => traceFor(e, byExecution.get(e.id) ?? []))
})

export const selectTowerTraces = (s: SeedData) => towerTracesOf(s.executions, s.checkIns)

// ─── Integrity panel (§6.3) ──────────────────────────────────────────────────

/** Observation window of the panel: the whole seeded history. */
const PANEL_WINDOW_DAYS = 75
const PANEL_BUCKET_DAYS = 7

const integrityOverviewOf = memo((executions: Execution[], flags: IntegrityFlag[]) =>
	integrityOverview(executions, flags)
)

/** Aggregate KPIs over the whole observation window. */
export const selectIntegrityOverview = (s: SeedData) =>
	integrityOverviewOf(s.executions, s.integrityFlags)

const integrityTrendOf = memo(
	(executions: Execution[], flags: IntegrityFlag[]): TrendBucket[] =>
		integrityTrend(executions, flags, {
			today: DEMO_TODAY,
			days: PANEL_WINDOW_DAYS,
			bucketDays: PANEL_BUCKET_DAYS,
		})
)

/** Weekly integrity/flag buckets over the observation window. */
export const selectIntegrityTrend = (s: SeedData) =>
	integrityTrendOf(s.executions, s.integrityFlags)

export interface FlagBreakdownRow {
	type: IntegrityFlag["type"]
	count: number
	/** Share (0-1) of all flags in the window. */
	share: number
	severe: boolean
}

const flagBreakdownOf = memo((flags: IntegrityFlag[]): FlagBreakdownRow[] => {
	const total = flags.length
	return countFlagsByType(flags).map(({ type, count }) => ({
		type,
		count,
		share: total > 0 ? count / total : 0,
		severe: isSevereFlag(type),
	}))
})

/** Flag totals per type, most frequent first. */
export const selectFlagBreakdown = (s: SeedData) => flagBreakdownOf(s.integrityFlags)

export interface GroupIntegrityRow {
	/** Person or route id — feeds the /ejecuciones filter link. */
	id: string
	name: string
	executionCount: number
	averageIntegrity: number | null
	flagCount: number
	severeFlagCount: number
}

const integrityByPersonOf = memo(
	(executions: Execution[], flags: IntegrityFlag[], personnel: Person[]): GroupIntegrityRow[] => {
		const personById = personByIdOf(personnel)
		return aggregateIntegrityBy(executions, flags, (e) => e.assigneeId).map(
			({ key, ...summary }) => ({ id: key, name: personById.get(key)?.name ?? key, ...summary })
		)
	}
)

/** Integrity summary per field person, worst first. */
export const selectIntegrityByPerson = (s: SeedData) =>
	integrityByPersonOf(s.executions, s.integrityFlags, s.personnel)

const integrityByRouteOf = memo(
	(executions: Execution[], flags: IntegrityFlag[], routes: Route[]): GroupIntegrityRow[] => {
		const routeById = routeByIdOf(routes)
		return aggregateIntegrityBy(executions, flags, (e) => e.routeId).map(({ key, ...summary }) => ({
			id: key,
			name: routeById.get(key)?.name ?? key,
			...summary,
		}))
	}
)

/** Integrity summary per route, worst first. */
export const selectIntegrityByRoute = (s: SeedData) =>
	integrityByRouteOf(s.executions, s.integrityFlags, s.routes)

export interface InvestigationCase {
	execution: Execution
	route: Route | null
	person: Person | null
	/** The fraud-grade flags that make the case, oldest first. */
	severeFlags: IntegrityFlag[]
}

const investigationCasesOf = memo(
	(
		executions: Execution[],
		flags: IntegrityFlag[],
		routes: Route[],
		personnel: Person[]
	): InvestigationCase[] => {
		const severeByExecution = new Map<string, IntegrityFlag[]>()
		for (const flag of flags) {
			if (!isSevereFlag(flag.type)) continue
			const list = severeByExecution.get(flag.executionId)
			if (list) list.push(flag)
			else severeByExecution.set(flag.executionId, [flag])
		}
		const routeById = routeByIdOf(routes)
		const personById = personByIdOf(personnel)
		return executions
			.filter((e) => severeByExecution.has(e.id))
			.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
			.map((execution) => ({
				execution,
				route: routeById.get(execution.routeId) ?? null,
				person: personById.get(execution.assigneeId) ?? null,
				severeFlags: (severeByExecution.get(execution.id) ?? []).sort((a, b) =>
					a.createdAt.localeCompare(b.createdAt)
				),
			}))
	}
)

/** Executions carrying fraud-grade flags — the narratable cases, newest first. */
export const selectInvestigationCases = (s: SeedData) =>
	investigationCasesOf(s.executions, s.integrityFlags, s.routes, s.personnel)

// ─── Checklist builder (§6.5) ────────────────────────────────────────────────

export interface FormUsage {
	/** Route stops assigned to the form. */
	stopCount: number
	/** Names of the routes that use it, in route order. */
	routeNames: string[]
	itemCount: number
}

const formUsageOf = memo(
	(routeStops: RouteStop[], routes: Route[], formItems: FormItem[]): Map<string, FormUsage> => {
		const routeById = routeByIdOf(routes)
		const map = new Map<string, FormUsage>()
		for (const stop of routeStops) {
			if (!stop.formId) continue
			const usage = map.get(stop.formId) ?? { stopCount: 0, routeNames: [], itemCount: 0 }
			usage.stopCount++
			const routeName = routeById.get(stop.routeId)?.name
			if (routeName && !usage.routeNames.includes(routeName)) usage.routeNames.push(routeName)
			map.set(stop.formId, usage)
		}
		for (const item of formItems) {
			const usage = map.get(item.formId) ?? { stopCount: 0, routeNames: [], itemCount: 0 }
			usage.itemCount++
			map.set(item.formId, usage)
		}
		return map
	}
)

/** Where each form is used (routes, stops) and how many items it holds. */
export const selectFormUsage = (s: SeedData) => formUsageOf(s.routeStops, s.routes, s.formItems)

// ─── Work requests (§6.7) ────────────────────────────────────────────────────

export interface WorkRequestRow {
	workRequest: WorkRequest
	finding: Finding | null
	/** Execution the originating finding belongs to — links back to evidence. */
	execution: Execution | null
	assignee: Person | null
}

const workRequestRowsOf = memo(
	(
		workRequests: WorkRequest[],
		findings: Finding[],
		executions: Execution[],
		personnel: Person[]
	): WorkRequestRow[] => {
		const findingById = new Map(findings.map((f) => [f.id, f]))
		const executionById = executionByIdOf(executions)
		const personById = personByIdOf(personnel)
		return [...workRequests]
			.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
			.map((workRequest) => {
				const finding = findingById.get(workRequest.findingId) ?? null
				return {
					workRequest,
					finding,
					execution: finding ? (executionById.get(finding.executionId) ?? null) : null,
					assignee: workRequest.assigneeId
						? (personById.get(workRequest.assigneeId) ?? null)
						: null,
				}
			})
	}
)

/** Work requests joined with their originating finding, newest first. */
export const selectWorkRequestRows = (s: SeedData) =>
	workRequestRowsOf(s.workRequests, s.findings, s.executions, s.personnel)
