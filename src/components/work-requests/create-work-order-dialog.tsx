"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import {
	checkpointForFinding,
	draftWorkOrderFromRequest,
	equipmentAtStation,
	stationForCheckpoint,
} from "@/integration/work-orders"
import { DEMO_TODAY } from "@/lib/seed/random"
import type { Finding, WorkRequest } from "@/lib/domain/types"
import { useAppStore } from "@/lib/store"
import { useOpsStore } from "@/ops/store/worldStore"

/**
 * Turns a work request into a corrective work order in Mantenimiento: the
 * station comes from the finding's checkpoint, the equipment is suggested from
 * that station and the person confirms or changes it.
 */
export function CreateWorkOrderDialog({
	request,
	finding,
}: {
	request: WorkRequest
	finding: Finding
}) {
	const world = useOpsStore((s) => s.world)
	const addWorkOrder = useOpsStore((s) => s.addWorkOrder)
	const checkIns = useAppStore((s) => s.checkIns)
	const routeStops = useAppStore((s) => s.routeStops)
	const checkpoints = useAppStore((s) => s.checkpoints)

	const [open, setOpen] = useState(false)
	const [equipmentId, setEquipmentId] = useState("")

	if (!world) return null

	const checkpoint = checkpointForFinding(finding, { checkIns, routeStops, checkpoints })
	const station = stationForCheckpoint(checkpoint, world)
	const options = station ? equipmentAtStation(world, station) : []
	const selected = options.some((e) => e.id === equipmentId) ? equipmentId : (options[0]?.id ?? "")

	const submit = () => {
		addWorkOrder(
			draftWorkOrderFromRequest({
				request,
				finding,
				checkpoint,
				world,
				now: DEMO_TODAY,
				equipmentId: selected,
			})
		)
		setOpen(false)
	}

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				render={
					<Button
						size="sm"
						variant="outline"
						aria-label="Crear orden de trabajo"
						className="min-h-11 sm:min-h-9"
					/>
				}
			>
				Crear OT
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Crear orden de trabajo en Mantenimiento</DialogTitle>
					<DialogDescription>
						Solicitud {request.code} · orden correctiva
						{station ? ` en ${station.name}` : ""}, vinculada al hallazgo de la ronda{" "}
						{finding.executionId}.
					</DialogDescription>
				</DialogHeader>

				<div className="grid gap-1.5">
					<Label htmlFor="wo-equipment">Equipo</Label>
					<NativeSelect
						id="wo-equipment"
						className="w-full"
						value={selected}
						onChange={(e) => setEquipmentId(e.target.value)}
					>
						{options.map((e) => (
							<NativeSelectOption key={e.id} value={e.id}>
								{e.tag} · {e.name}
								{e.isOperational ? "" : " (fuera de servicio)"}
							</NativeSelectOption>
						))}
					</NativeSelect>
				</div>

				<DialogFooter>
					<Button variant="outline" className="min-h-11 sm:min-h-9" onClick={() => setOpen(false)}>
						Cancelar
					</Button>
					<Button className="min-h-11 sm:min-h-9" onClick={submit} disabled={selected === ""}>
						Crear orden
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
