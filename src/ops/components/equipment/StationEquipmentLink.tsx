"use client"

/**
 * StationEquipmentLink — patrol checkpoint → station equipment.
 *
 * Shown next to a checkpoint that sits at a corridor station (place bridge in
 * src/integration/places.ts); links to the station's equipment in
 * Mantenimiento, where ?focus=<stationId> filters the board to that station.
 * Renders nothing for checkpoints between stations.
 */

import Link from "next/link"
import type { Checkpoint } from "@/lib/domain/types"
import { stationAtCheckpoint } from "@/integration/places"
import { useOpsStore } from "@/ops/store/worldStore"
import { shortStationName } from "@/ops/components/shared/stationName"
import { MODULE_PATH } from "@/ops/lib/focus/focusUrl"
import { cn } from "@/ops/lib/cn"

interface StationEquipmentLinkProps {
	checkpoint: Pick<Checkpoint, "code" | "siteId">
	className?: string
}

export function StationEquipmentLink({ checkpoint, className }: StationEquipmentLinkProps) {
	const stations = useOpsStore((s) => s.world?.stations)
	const station = stations ? stationAtCheckpoint(checkpoint, stations) : null
	if (!station) return null

	return (
		<Link
			href={`${MODULE_PATH.maintenance}?focus=${station.id}`}
			className={cn(
				"text-primary inline-flex min-h-11 items-center text-xs font-medium underline-offset-4 hover:underline",
				className
			)}
		>
			Equipos de {shortStationName(station.name)}
		</Link>
	)
}
