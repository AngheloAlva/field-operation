"use client"

/**
 * Point-of-attention badge for a patrol stop: shown when a low cathodic
 * protection reading sits near the stop's KP. The join lives in
 * src/integration; this component only reads the operations world and links to
 * the reading on /proteccion-catodica.
 */

import Link from "next/link"
import { useMemo } from "react"

import type { Checkpoint } from "@/lib/domain/types"
import { attentionForCheckpoint, cathodicAttentionPoints } from "@/integration/cathodic-attention"
import { AlertLevel } from "@/ops/lib/domain"
import { formatKm, formatPotential } from "@/ops/components/cathodic/labels"
import { useOpsStore } from "@/ops/store/worldStore"
import { cn } from "@/lib/utils"

export function CathodicAttentionBadge({
	checkpoint,
	className,
}: {
	checkpoint: Pick<Checkpoint, "code">
	className?: string
}) {
	const readings = useOpsStore((s) => s.world?.cathodicReadings)
	const point = useMemo(
		() => (readings ? attentionForCheckpoint(checkpoint, cathodicAttentionPoints(readings)) : null),
		[readings, checkpoint]
	)
	if (!point) return null

	const critical = point.level === AlertLevel.CRITICAL
	return (
		<Link
			href={`/proteccion-catodica?focus=${encodeURIComponent(point.pointKey)}`}
			aria-label={`Protección catódica baja: ${formatPotential(point.potentialV)} en PK ${formatKm(point.km)}`}
			data-level={point.level}
			className={cn(
				"inline-flex min-h-11 items-center self-start rounded-md px-2 text-[11px] font-medium",
				critical ? "bg-red-600/10 text-red-800" : "bg-amber-600/10 text-amber-800",
				className
			)}
		>
			Protección catódica baja
			<span className="ml-1 font-mono tabular-nums">{formatPotential(point.potentialV)}</span>
		</Link>
	)
}
