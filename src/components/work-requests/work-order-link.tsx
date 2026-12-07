"use client"

import Link from "next/link"

import { workOrderForRequest } from "@/integration/work-orders"
import { cn } from "@/lib/utils"
import { useOpsStore } from "@/ops/store/worldStore"

/**
 * Link from a work request to the work order raised from it in Mantenimiento,
 * or null while there is none. Mantenimiento has no tab parameter, so it
 * focuses the equipment (the Órdenes tab is one click away).
 */
export function WorkOrderLink({
	workRequestId,
	className,
}: {
	workRequestId: string
	className?: string
}) {
	const order = useOpsStore((s) => (s.world ? workOrderForRequest(s.world, workRequestId) : null))
	if (!order) return null
	return (
		<Link
			href={`/mantenimiento?tab=ordenes&focus=${order.equipmentId}`}
			className={cn(
				"text-muted-foreground hover:text-foreground font-mono text-xs underline underline-offset-4",
				className
			)}
		>
			{order.otNumber} →
		</Link>
	)
}
