"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import { MapPinIcon, PencilEdit02Icon } from "@hugeicons/core-free-icons"
import type maplibregl from "maplibre-gl"
import { useEffect, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import {
	Map as MapCanvas,
	MapControls,
	MapMarker,
	MapRoute,
	MarkerContent,
	MarkerTooltip,
	useMap,
} from "@/components/ui/map"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import type { Checkpoint, TagType } from "@/lib/domain/types"
import { useAppStore } from "@/lib/store"
import { selectCorridorBounds, selectCorridorLine } from "@/lib/store/selectors"
import { StationEquipmentLink } from "@/ops/components/equipment/StationEquipmentLink"

const CORRIDOR_COLOR = "#78716c" // stone-500, same quiet underlay as the tower

/** Attaches a map-level click handler while create mode is on. */
function MapClickCapture({
	enabled,
	onPick,
}: {
	enabled: boolean
	onPick: (coordinate: { latitude: number; longitude: number }) => void
}) {
	const { map, isLoaded } = useMap()

	useEffect(() => {
		if (!map || !isLoaded || !enabled) return
		const handleClick = (e: maplibregl.MapMouseEvent) => {
			onPick({ latitude: e.lngLat.lat, longitude: e.lngLat.lng })
		}
		map.on("click", handleClick)
		map.getCanvas().style.cursor = "crosshair"
		return () => {
			map.off("click", handleClick)
			map.getCanvas().style.cursor = ""
		}
	}, [map, isLoaded, enabled, onPick])

	return null
}

function EditCheckpointDialog({
	checkpoint,
	onClose,
}: {
	checkpoint: Checkpoint
	onClose: () => void
}) {
	const updateCheckpoint = useAppStore((s) => s.updateCheckpoint)

	const [label, setLabel] = useState(checkpoint.label)
	const [tagType, setTagType] = useState<TagType>(checkpoint.tagType)
	const [radiusM, setRadiusM] = useState(String(checkpoint.radiusM))
	const [active, setActive] = useState(checkpoint.active)

	const save = () => {
		const radius = Number(radiusM)
		updateCheckpoint(checkpoint.id, {
			label: label.trim() || checkpoint.label,
			tagType,
			radiusM: Number.isFinite(radius) && radius > 0 ? Math.round(radius) : checkpoint.radiusM,
			active,
		})
		onClose()
	}

	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Editar punto de control</DialogTitle>
					<DialogDescription>
						{checkpoint.code} · {checkpoint.latitude.toFixed(5)}, {checkpoint.longitude.toFixed(5)}
					</DialogDescription>
				</DialogHeader>

				<div className="grid gap-4">
					<div className="grid gap-1.5">
						<Label htmlFor="cp-label">Nombre</Label>
						<Input id="cp-label" value={label} onChange={(e) => setLabel(e.target.value)} />
					</div>
					<div className="grid grid-cols-2 gap-4">
						<div className="grid gap-1.5">
							<Label htmlFor="cp-tag">Etiqueta física</Label>
							<NativeSelect
								id="cp-tag"
								className="w-full"
								value={tagType}
								onChange={(e) => setTagType(e.target.value as TagType)}
							>
								<NativeSelectOption value="NFC">NFC</NativeSelectOption>
								<NativeSelectOption value="QR">QR impreso</NativeSelectOption>
							</NativeSelect>
						</div>
						<div className="grid gap-1.5">
							<Label htmlFor="cp-radius">Radio de geocerca (m)</Label>
							<Input
								id="cp-radius"
								type="number"
								inputMode="numeric"
								min={10}
								value={radiusM}
								onChange={(e) => setRadiusM(e.target.value)}
							/>
						</div>
					</div>
					<label className="flex items-center gap-2 text-sm">
						<Switch checked={active} onCheckedChange={setActive} />
						Punto activo
					</label>
				</div>

				<p className="text-muted-foreground text-xs">
					Los cambios no se guardan entre visitas: esta demo vuelve a sus datos al recargar.
				</p>

				<DialogFooter>
					<Button variant="outline" onClick={onClose}>
						Cancelar
					</Button>
					<Button onClick={save}>Guardar cambios</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

/**
 * Points admin (§6.6): every checkpoint on the map and in a table, editable
 * basic fields, and creation of a new point by clicking the map.
 */
export function CheckpointsAdmin() {
	const checkpoints = useAppStore((s) => s.checkpoints)
	const addCheckpoint = useAppStore((s) => s.addCheckpoint)
	const bounds = useAppStore(selectCorridorBounds)
	const corridorLine = useAppStore(selectCorridorLine)

	const [createMode, setCreateMode] = useState(false)
	const [editingId, setEditingId] = useState<string | null>(null)

	const editing = editingId ? (checkpoints.find((c) => c.id === editingId) ?? null) : null

	const handlePick = (coordinate: { latitude: number; longitude: number }) => {
		const id = addCheckpoint(coordinate)
		setCreateMode(false)
		setEditingId(id)
	}

	return (
		<div className="gap-page flex flex-col">
			<div className="flex flex-wrap items-center gap-2">
				<Button
					variant={createMode ? "destructive" : "default"}
					size="sm"
					onClick={() => setCreateMode((v) => !v)}
				>
					<HugeiconsIcon icon={MapPinIcon} strokeWidth={2} data-icon="inline-start" />
					{createMode ? "Cancelar alta" : "Nuevo punto"}
				</Button>
				{createMode && (
					<p className="text-sm font-medium text-amber-700 dark:text-amber-400">
						Haga clic en el mapa para ubicar el nuevo punto de control.
					</p>
				)}
				<p className="text-muted-foreground ml-auto text-xs tabular-nums">
					{checkpoints.length} puntos · {checkpoints.filter((c) => c.active).length} activos
				</p>
			</div>

			<div
				className={cn(
					"relative h-[360px] overflow-hidden rounded-xl border",
					createMode && "ring-primary/40 ring-2"
				)}
			>
				<MapCanvas bounds={bounds} fitBoundsOptions={{ padding: 48 }}>
					<MapClickCapture enabled={createMode} onPick={handlePick} />
					<MapRoute
						id="admin-corridor"
						coordinates={corridorLine}
						color={CORRIDOR_COLOR}
						width={1.5}
						opacity={0.45}
						interactive={false}
					/>
					{checkpoints.map((checkpoint) => (
						<MapMarker
							key={checkpoint.id}
							longitude={checkpoint.longitude}
							latitude={checkpoint.latitude}
							onClick={() => {
								if (!createMode) setEditingId(checkpoint.id)
							}}
						>
							<MarkerContent>
								<span
									className={cn(
										"block cursor-pointer rounded-full border transition-transform hover:scale-150",
										checkpoint.active
											? checkpoint.tagType === "NFC"
												? "bg-foreground/70 border-background size-2"
												: "border-foreground/70 bg-background size-2"
											: "bg-muted-foreground/30 border-background size-2"
									)}
								/>
							</MarkerContent>
							<MarkerTooltip offset={10}>
								<span className="font-medium">{checkpoint.label}</span>
								<span className="opacity-70">
									{" "}
									· {checkpoint.tagType} · radio {checkpoint.radiusM} m
								</span>
							</MarkerTooltip>
						</MapMarker>
					))}
					<MapControls position="bottom-right" showZoom />
				</MapCanvas>
			</div>

			<Card className="gap-0 overflow-hidden py-0">
				<CardContent className="max-h-[420px] overflow-y-auto p-0">
					<Table>
						<TableHeader>
							<TableRow className="hover:bg-transparent">
								<TableHead className="pl-4">Código</TableHead>
								<TableHead>Punto</TableHead>
								<TableHead>Etiqueta</TableHead>
								<TableHead className="text-right">Radio</TableHead>
								<TableHead>Estado</TableHead>
								<TableHead className="pr-4 text-right">Editar</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{checkpoints.map((checkpoint) => (
								<TableRow key={checkpoint.id}>
									<TableCell className="text-muted-foreground pl-4 font-mono text-xs">
										{checkpoint.code}
									</TableCell>
									<TableCell className="font-medium">
										{checkpoint.label}
										<StationEquipmentLink checkpoint={checkpoint} className="block" />
									</TableCell>
									<TableCell>
										<Badge variant={checkpoint.tagType === "NFC" ? "secondary" : "outline"}>
											{checkpoint.tagType}
										</Badge>
									</TableCell>
									<TableCell className="text-muted-foreground text-right tabular-nums">
										{checkpoint.radiusM} m
									</TableCell>
									<TableCell>
										{checkpoint.active ? (
											<span className="text-emerald-600 dark:text-emerald-400">Activo</span>
										) : (
											<span className="text-muted-foreground">Inactivo</span>
										)}
									</TableCell>
									<TableCell className="pr-4 text-right">
										<Button
											variant="ghost"
											size="icon-xs"
											aria-label={`Editar ${checkpoint.label}`}
											onClick={() => setEditingId(checkpoint.id)}
										>
											<HugeiconsIcon icon={PencilEdit02Icon} strokeWidth={2} />
										</Button>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</CardContent>
			</Card>

			{editing && <EditCheckpointDialog checkpoint={editing} onClose={() => setEditingId(null)} />}
		</div>
	)
}
