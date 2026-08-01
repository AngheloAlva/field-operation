import type { Verdict } from "@/lib/domain/types"

/** Weight of each check-in verdict in the integrity index (§5). */
export const VERDICT_WEIGHTS: Record<Verdict, number> = {
	VERIFIED: 100,
	WEAK: 60,
	MANUAL: 40,
	SUSPECT: 0,
}

/** Points subtracted per execution-level integrity flag. */
export const FLAG_PENALTY = 5

interface IntegrityInput {
	checkIns: ReadonlyArray<{ verdict: Verdict }>
	flags: ReadonlyArray<unknown>
}

/**
 * Integrity index of an execution (§5): weighted average of its check-in
 * verdicts, penalized by missed route stops and integrity flags.
 *
 * Documented penalty choices:
 * - Each route stop without a check-in counts as a zero-weight check-in
 *   (equivalent to a SUSPECT) in the average.
 * - Each execution-level integrity flag subtracts {@link FLAG_PENALTY} points.
 * - The result is rounded and clamped to 0-100.
 */
export function integrityScore(execution: IntegrityInput, routeStopCount: number): number {
	const missed = Math.max(0, routeStopCount - execution.checkIns.length)
	const denominator = execution.checkIns.length + missed
	const total = execution.checkIns.reduce((sum, c) => sum + VERDICT_WEIGHTS[c.verdict], 0)
	const base = denominator === 0 ? 100 : total / denominator
	const score = Math.round(base - execution.flags.length * FLAG_PENALTY)
	return Math.min(100, Math.max(0, score))
}
