import { DEMO_TODAY } from "@/lib/seed/random"
import type { VolumeTarget } from "@/ops/lib/domain"

/**
 * Volume targets of the period being reported. Only the current period (the
 * month of DEMO_TODAY) carries real volumes, so comparing real against the
 * program of every period would understate compliance. When the current period
 * has no real volumes, falls back to the latest period that does.
 */
export function selectCurrentPeriodTargets(
	targets: readonly VolumeTarget[],
	today: string = DEMO_TODAY
): VolumeTarget[] {
	const hasReal = (t: VolumeTarget) => t.realM3 != null
	const currentPeriod = today.slice(0, 7)
	if (targets.some((t) => t.period === currentPeriod && hasReal(t))) {
		return targets.filter((t) => t.period === currentPeriod)
	}
	const latest = targets
		.filter(hasReal)
		.map((t) => t.period)
		.sort()
		.at(-1)
	return latest ? targets.filter((t) => t.period === latest) : []
}

/**
 * Line-wide totals of a period: the row without shipper is the whole-line
 * total, so it is used alone when present (summing it with the per-shipper
 * rows would count the same volume twice).
 */
export function lineTotalTargets(periodTargets: readonly VolumeTarget[]): VolumeTarget[] {
	const total = periodTargets.filter((t) => !t.shipperId)
	return total.length > 0 ? total : [...periodTargets]
}
