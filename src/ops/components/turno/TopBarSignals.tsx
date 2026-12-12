"use client"

/**
 * TopBarSignals — the three things an operator checks without looking for
 * them, on every screen: the local time, the shift in course with its crew,
 * and whether the last entry is saved ("Guardando…" → "Guardado 18:02").
 */

import { HugeiconsIcon } from "@hugeicons/react"
import {
	CheckmarkCircle02Icon,
	Clock01Icon,
	Loading03Icon,
	UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { formatDay, formatTime } from "@/lib/labels"
import { cn } from "@/ops/lib/cn"
import { formatCrewCount, rosterNames, shiftWindowAt } from "@/ops/lib/capture/shift"
import { useDemoNow } from "@/ops/hooks/useDemoNow"
import { SaveState, useCaptureStore } from "@/ops/store/captureStore"
import { useOpsStore } from "@/ops/store/worldStore"

export interface TopBarSignalsProps {
	className?: string
}

export function TopBarSignals({ className }: TopBarSignalsProps) {
	const world = useOpsStore((state) => state.world)
	const activeRoster = useCaptureStore((state) => state.activeRoster)
	const saveState = useCaptureStore((state) => state.saveState)
	const lastSavedAt = useCaptureStore((state) => state.lastSavedAt)
	const nowIso = useDemoNow()

	const shift = shiftWindowAt(nowIso)
	const roster =
		activeRoster && shiftWindowAt(activeRoster.startedAt).startIso === shift.startIso
			? activeRoster
			: null

	return (
		<div className={cn("flex items-center gap-x-4 gap-y-1 text-[13px]", className)}>
			<p className="flex items-center gap-1.5 whitespace-nowrap" title="Hora local de la planta">
				<HugeiconsIcon icon={Clock01Icon} size={16} className="text-muted-foreground" aria-hidden />
				<span className="sr-only">Hora local:</span>
				<span className="text-muted-foreground max-sm:hidden">{formatDay(nowIso)}</span>
				<time dateTime={nowIso} className="font-mono text-[15px] font-semibold tabular-nums">
					{formatTime(nowIso)}
				</time>
			</p>

			<p
				className="flex items-center gap-1.5 whitespace-nowrap"
				title={roster ? rosterNames(world, roster).join(", ") : undefined}
			>
				<HugeiconsIcon
					icon={UserGroupIcon}
					size={16}
					className="text-muted-foreground"
					aria-hidden
				/>
				<span>
					Turno{" "}
					<span className="font-mono tabular-nums">
						{formatTime(shift.startIso)} a {formatTime(shift.endIso)}
					</span>
					{" · "}
					{roster ? formatCrewCount(roster.operatorIds.length) : "sin dotación declarada"}
				</span>
			</p>

			<p role="status" className="flex items-center gap-1.5 whitespace-nowrap">
				{saveState === SaveState.SAVING ? (
					<>
						<HugeiconsIcon
							icon={Loading03Icon}
							size={16}
							className="text-primary animate-spin"
							aria-hidden
						/>
						<span className="font-medium">Guardando…</span>
					</>
				) : saveState === SaveState.SAVED && lastSavedAt ? (
					<>
						<HugeiconsIcon
							icon={CheckmarkCircle02Icon}
							size={16}
							className="text-ops-ok"
							aria-hidden
						/>
						<span className="font-medium">
							Guardado <span className="font-mono tabular-nums">{formatTime(lastSavedAt)}</span>
						</span>
					</>
				) : (
					<span className="text-muted-foreground">Sin cambios por guardar</span>
				)}
			</p>
		</div>
	)
}
