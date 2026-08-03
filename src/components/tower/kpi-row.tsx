"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import {
	Activity03Icon,
	Alert02Icon,
	Calendar03Icon,
	CheckmarkCircle02Icon,
	Flag02Icon,
	SecurityCheckIcon,
} from "@hugeicons/core-free-icons"

import { useMemo } from "react"

import { cn } from "@/lib/utils"
import { useAppStore } from "@/lib/store"
import {
	selectAverageIntegrity,
	selectOpenFindingsCount,
	selectTodayBuckets,
} from "@/lib/store/selectors"
import { liveCompletionsUpTo, useTowerLiveStore } from "@/lib/store/tower-live"

type KpiTone = "neutral" | "teal" | "emerald" | "amber" | "red"

const TONE_CHIP: Record<KpiTone, string> = {
	neutral: "bg-muted text-muted-foreground",
	teal: "bg-primary/10 text-primary",
	emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
	amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
	red: "bg-red-500/10 text-red-600 dark:text-red-400",
}

const TONE_VALUE: Record<KpiTone, string | undefined> = {
	neutral: undefined,
	teal: undefined,
	emerald: undefined,
	amber: "text-amber-600 dark:text-amber-400",
	red: "text-red-600 dark:text-red-400",
}

function Kpi({
	label,
	value,
	suffix,
	icon,
	tone = "neutral",
}: {
	label: string
	value: string | number
	suffix?: string
	icon: typeof Calendar03Icon
	tone?: KpiTone
}) {
	return (
		<div className="flex items-center gap-3 px-4 py-3.5">
			<div
				aria-hidden
				className={cn(
					"flex size-8 shrink-0 items-center justify-center rounded-md",
					TONE_CHIP[tone]
				)}
			>
				<HugeiconsIcon icon={icon} strokeWidth={1.8} className="size-4" />
			</div>
			<div className="grid min-w-0 gap-0.5">
				<span className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
					{label}
				</span>
				<span
					className={cn("text-2xl leading-none font-semibold tabular-nums", TONE_VALUE[tone])}
				>
					{/* Keyed so a live-feed change re-enters with a subtle rise. */}
					<span
						key={String(value)}
						className="inline-block motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in motion-safe:slide-in-from-bottom-1"
					>
						{value}
					</span>
					{suffix ? (
						<span className="text-muted-foreground ml-0.5 text-sm font-normal">{suffix}</span>
					) : null}
				</span>
			</div>
		</div>
	)
}

/** Today's compliance indicators (§6.1). Quiet by design: color only where it means something. */
export function KpiRow() {
	const seededBuckets = useAppStore(selectTodayBuckets)
	const averageIntegrity = useAppStore(selectAverageIntegrity)
	const openFindings = useAppStore(selectOpenFindingsCount)
	const applied = useTowerLiveStore((s) => s.applied)

	// Live feed overlay: rounds finished during the session move between buckets.
	const buckets = useMemo(() => {
		const completions = liveCompletionsUpTo(applied)
		if (completions.size === 0) return seededBuckets
		return {
			...seededBuckets,
			completadas: seededBuckets.completadas + completions.size,
			enCurso: Math.max(0, seededBuckets.enCurso - completions.size),
		}
	}, [seededBuckets, applied])

	return (
		<section
			aria-label="Indicadores del día"
			className="bg-card grid grid-cols-2 divide-y rounded-xl border sm:grid-cols-3 sm:divide-x md:divide-y-0 xl:grid-cols-6"
		>
			<Kpi label="Programadas" value={buckets.programadas} icon={Calendar03Icon} />
			<Kpi
				label="Completadas"
				value={buckets.completadas}
				icon={CheckmarkCircle02Icon}
				tone="emerald"
			/>
			<Kpi label="En curso" value={buckets.enCurso} icon={Activity03Icon} tone="teal" />
			<Kpi
				label="Vencidas"
				value={buckets.vencidas}
				icon={Alert02Icon}
				tone={buckets.vencidas > 0 ? "red" : "neutral"}
			/>
			<Kpi
				label="Integridad"
				value={averageIntegrity ?? "—"}
				suffix={averageIntegrity !== null ? "/100" : undefined}
				icon={SecurityCheckIcon}
				tone={averageIntegrity !== null && averageIntegrity < 80 ? "amber" : "teal"}
			/>
			<Kpi
				label="Hallazgos"
				value={openFindings}
				icon={Flag02Icon}
				tone={openFindings > 0 ? "amber" : "neutral"}
			/>
		</section>
	)
}
