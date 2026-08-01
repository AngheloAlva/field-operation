/**
 * Pure aggregate statistics for the integrity panel (§6.3): flag severity
 * classes, flag-type totals, time-bucketed trends and per-group summaries.
 * No I/O, no store access — plain functions over flat inputs.
 */
import type { FlagType } from "@/lib/domain/types"

/**
 * Fraud-grade flag types: evidence of a registry that did not happen as
 * declared. The remaining types are quality/process signals.
 */
export const SEVERE_FLAG_TYPES: ReadonlySet<FlagType> = new Set([
	"IMPOSSIBLE_SPEED",
	"MOCK_LOCATION",
	"DUPLICATE_PHOTO",
	"MISSED_CHECKPOINT",
])

export function isSevereFlag(type: FlagType): boolean {
	return SEVERE_FLAG_TYPES.has(type)
}

// ─── Flag-type breakdown ─────────────────────────────────────────────────────

export interface FlagTypeCount {
	type: FlagType
	count: number
}

/**
 * Occurrences per flag type, absent types omitted, sorted by count
 * descending with alphabetical type as a deterministic tiebreak.
 */
export function countFlagsByType(flags: ReadonlyArray<{ type: FlagType }>): FlagTypeCount[] {
	const counts = new Map<FlagType, number>()
	for (const flag of flags) {
		counts.set(flag.type, (counts.get(flag.type) ?? 0) + 1)
	}
	return [...counts]
		.map(([type, count]) => ({ type, count }))
		.sort((a, b) => b.count - a.count || a.type.localeCompare(b.type))
}

// ─── Time-bucketed trend ─────────────────────────────────────────────────────

export interface TrendBucket {
	/** First calendar day of the bucket (YYYY-MM-DD, inclusive). */
	start: string
	/** Last calendar day of the bucket (YYYY-MM-DD, inclusive). */
	end: string
	executionCount: number
	/** Rounded mean of the scored executions in the bucket; null when none. */
	averageIntegrity: number | null
	flagCount: number
	severeFlagCount: number
}

export interface TrendOptions {
	/** Anchor day (YYYY-MM-DD); the last bucket ends on this day. */
	today: string
	/** Size of the observation window in days. */
	days: number
	/** Days per bucket. */
	bucketDays: number
}

interface TrendExecution {
	id: string
	startedAt: string
	integrityScore: number | null
}

const DAY_MS = 86_400_000

const toDayIso = (ms: number): string => new Date(ms).toISOString().slice(0, 10)

/**
 * Integrity over time in `ceil(days / bucketDays)` fixed calendar buckets,
 * the last one ending on `today`. Executions land in the bucket of their
 * start day; flags land in the bucket of their execution (flags without a
 * matching execution are ignored). When `days` is not a multiple of
 * `bucketDays` the first bucket simply reaches further back — executions
 * before it are excluded.
 */
export function integrityTrend(
	executions: ReadonlyArray<TrendExecution>,
	flags: ReadonlyArray<{ executionId: string; type: FlagType }>,
	options: TrendOptions
): TrendBucket[] {
	const { today, days, bucketDays } = options
	const todayMs = Date.parse(`${today}T00:00:00.000Z`)
	const bucketCount = Math.ceil(days / bucketDays)
	const firstStartMs = todayMs - (bucketCount * bucketDays - 1) * DAY_MS

	const buckets: TrendBucket[] = Array.from({ length: bucketCount }, (_, j) => {
		const startMs = firstStartMs + j * bucketDays * DAY_MS
		return {
			start: toDayIso(startMs),
			end: toDayIso(startMs + (bucketDays - 1) * DAY_MS),
			executionCount: 0,
			averageIntegrity: null,
			flagCount: 0,
			severeFlagCount: 0,
		}
	})

	const bucketIndexOf = (dayIso: string): number | null => {
		const dayMs = Date.parse(`${dayIso}T00:00:00.000Z`)
		if (dayMs < firstStartMs || dayMs > todayMs) return null
		return Math.floor((dayMs - firstStartMs) / (bucketDays * DAY_MS))
	}

	const bucketByExecution = new Map<string, number>()
	const scoreSums = new Array<number>(bucketCount).fill(0)
	const scoreCounts = new Array<number>(bucketCount).fill(0)

	for (const execution of executions) {
		const index = bucketIndexOf(execution.startedAt.slice(0, 10))
		if (index === null) continue
		bucketByExecution.set(execution.id, index)
		buckets[index].executionCount++
		if (execution.integrityScore !== null) {
			scoreSums[index] += execution.integrityScore
			scoreCounts[index]++
		}
	}

	for (const flag of flags) {
		const index = bucketByExecution.get(flag.executionId)
		if (index === undefined) continue
		buckets[index].flagCount++
		if (isSevereFlag(flag.type)) buckets[index].severeFlagCount++
	}

	for (let j = 0; j < bucketCount; j++) {
		if (scoreCounts[j] > 0) buckets[j].averageIntegrity = Math.round(scoreSums[j] / scoreCounts[j])
	}
	return buckets
}

// ─── Per-group summaries (by agent, by route, …) ─────────────────────────────

export interface GroupIntegritySummary {
	key: string
	executionCount: number
	/** Rounded mean of the group's scored executions; null when none. */
	averageIntegrity: number | null
	flagCount: number
	severeFlagCount: number
}

/**
 * Integrity summary per group key (worst average first, unscored groups
 * last, average ties broken by flag count descending, then by key).
 * Executions whose key is null are skipped; flags without a matching
 * execution are ignored.
 */
export function aggregateIntegrityBy<E extends { id: string; integrityScore: number | null }>(
	executions: readonly E[],
	flags: ReadonlyArray<{ executionId: string; type: FlagType }>,
	keyOf: (execution: E) => string | null
): GroupIntegritySummary[] {
	interface Accumulator extends GroupIntegritySummary {
		scoreSum: number
		scoredCount: number
	}
	const groups = new Map<string, Accumulator>()
	const keyByExecution = new Map<string, string>()

	for (const execution of executions) {
		const key = keyOf(execution)
		if (key === null) continue
		keyByExecution.set(execution.id, key)
		let group = groups.get(key)
		if (!group) {
			group = {
				key,
				executionCount: 0,
				averageIntegrity: null,
				flagCount: 0,
				severeFlagCount: 0,
				scoreSum: 0,
				scoredCount: 0,
			}
			groups.set(key, group)
		}
		group.executionCount++
		if (execution.integrityScore !== null) {
			group.scoreSum += execution.integrityScore
			group.scoredCount++
		}
	}

	for (const flag of flags) {
		const key = keyByExecution.get(flag.executionId)
		if (key === undefined) continue
		const group = groups.get(key)!
		group.flagCount++
		if (isSevereFlag(flag.type)) group.severeFlagCount++
	}

	return [...groups.values()]
		.map(({ scoreSum, scoredCount, ...summary }) => ({
			...summary,
			averageIntegrity: scoredCount > 0 ? Math.round(scoreSum / scoredCount) : null,
		}))
		.sort(
			(a, b) =>
				(a.averageIntegrity ?? Infinity) - (b.averageIntegrity ?? Infinity) ||
				b.flagCount - a.flagCount ||
				a.key.localeCompare(b.key)
		)
}

// ─── Whole-window overview ───────────────────────────────────────────────────

export interface IntegrityOverview {
	executionCount: number
	/** Executions with a derived integrity score. */
	scoredCount: number
	averageIntegrity: number | null
	flagCount: number
	severeFlagCount: number
	/** Share (0-1) of scored executions with no flags; null when none scored. */
	cleanShare: number | null
}

/** Aggregate KPIs over a set of executions and their flags. */
export function integrityOverview(
	executions: ReadonlyArray<{ id: string; integrityScore: number | null }>,
	flags: ReadonlyArray<{ executionId: string; type: FlagType }>
): IntegrityOverview {
	const executionIds = new Set(executions.map((e) => e.id))
	const flaggedExecutions = new Set<string>()
	let flagCount = 0
	let severeFlagCount = 0
	for (const flag of flags) {
		if (!executionIds.has(flag.executionId)) continue
		flaggedExecutions.add(flag.executionId)
		flagCount++
		if (isSevereFlag(flag.type)) severeFlagCount++
	}

	let scoreSum = 0
	let scoredCount = 0
	let cleanCount = 0
	for (const execution of executions) {
		if (execution.integrityScore === null) continue
		scoredCount++
		scoreSum += execution.integrityScore
		if (!flaggedExecutions.has(execution.id)) cleanCount++
	}

	return {
		executionCount: executions.length,
		scoredCount,
		averageIntegrity: scoredCount > 0 ? Math.round(scoreSum / scoredCount) : null,
		flagCount,
		severeFlagCount,
		cleanShare: scoredCount > 0 ? cleanCount / scoredCount : null,
	}
}
