/**
 * Shared presentation kit for the capture components (MV-10 / MV-11).
 *
 * Style constants + tiny label/format helpers reused by every capture form.
 * Design contract: light surface, LARGE typography and touch targets,
 * semantic tokens only — never hex or var() inside className.
 * No component logic here; validation/identity/ledger live in lib/capture.
 */

import type { PipelineWorld } from "@/ops/lib/domain"
import { MovementType } from "@/ops/lib/domain"
import type {
	MovementInput,
	PumpRunInput,
	ShiftNoteInput,
	TankReadingInput,
} from "@/ops/lib/capture/validate"
import { CaptureRecordKind } from "@/ops/store/captureStore"
import type { CaptureValues } from "@/ops/store/captureStore"
import { HourlyField, formatHourlyCell } from "@/ops/lib/turno/hourly"
import type { HourlyControlInput } from "@/ops/lib/turno/hourly"
import { formatDay, formatTime } from "@/lib/labels"

// ---------------------------------------------------------------------------
// Shared style tokens
// ---------------------------------------------------------------------------

/** Monospace stack — applied via style, matching the existing panels. */
export const MONO_STYLE = { fontFamily: "var(--font-geist-mono), monospace" } as const

export const FIELD_LABEL_CLASS = "text-[13px] font-medium text-foreground/80"

/** Large input for 3 AM data entry — bigger type and hit area than the widgets. */
export const FIELD_INPUT_CLASS =
	"min-h-11 w-full rounded-md border bg-background px-3 py-2.5 text-[16px] text-foreground tabular-nums focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:bg-muted/40 disabled:text-muted-foreground"

/** shadcn SelectTrigger sized like FIELD_INPUT_CLASS (same height, full width, same type). */
export const SELECT_TRIGGER_CLASS =
	"w-full rounded-md border border-input bg-background px-3 py-2.5 text-[16px] text-foreground data-[size=default]:h-11 data-[size=default]:min-h-11 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"

/** The main action of a form: filled, so it reads as a button and not as content. */
export const PRIMARY_BUTTON_CLASS =
	"min-h-11 w-full rounded-lg bg-primary px-4 py-2.5 text-[15px] font-medium text-primary-foreground transition-colors hover:bg-primary/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"

/** Secondary action: a quiet filled pill, never an outline that blends with the content. */
export const GHOST_BUTTON_CLASS =
	"min-h-10 rounded-lg bg-muted px-4 py-2 text-[14px] font-medium text-foreground transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"

// ---------------------------------------------------------------------------
// Spanish labels for domain unions (UI copy)
// ---------------------------------------------------------------------------

export const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
	[MovementType.RECEPTION]: "Recepción",
	[MovementType.TRANSFER]: "Transferencia",
	[MovementType.PIPELINE]: "Bombeo por oleoducto",
	[MovementType.VESSEL_LOAD]: "Carga a buque",
	[MovementType.VESSEL_UNLOAD]: "Descarga de buque",
	[MovementType.REFINERY_DELIVERY]: "Entrega a planta de proceso",
}

/** Structured shift-note types (same vocabulary as the seed's shift log). */
export const SHIFT_NOTE_TYPE_OPTIONS = [
	{ value: "OPERATION", label: "Operación" },
	{ value: "HANDOVER", label: "Entrega de turno" },
	{ value: "INCIDENT", label: "Incidente" },
] as const

export const CAPTURE_KIND_LABELS: Record<CaptureRecordKind, string> = {
	[CaptureRecordKind.TANK_READING]: "Lectura de estanque",
	[CaptureRecordKind.MOVEMENT]: "Movimiento",
	[CaptureRecordKind.SHIFT_NOTE]: "Novedad de turno",
	[CaptureRecordKind.PUMP_RUN]: "Horas de bomba",
	[CaptureRecordKind.HOURLY_CONTROL]: "Control horario",
}

// ---------------------------------------------------------------------------
// Formatting helpers (presentational only)
// ---------------------------------------------------------------------------

export function formatM3(value: number): string {
	return `${Math.round(value).toLocaleString("es-CL")} m³`
}

export function formatMm(value: number): string {
	return `${Math.round(value).toLocaleString("es-CL")} mm`
}

/** Operating hours with at most one decimal, e.g. "2.003 h". */
export function formatHours(value: number): string {
	return `${value.toLocaleString("es-CL", { maximumFractionDigits: 1 })} h`
}

/** Compact local timestamp for capture stamps: "31 jul, 18:02". */
export function formatDateTime(iso: string): string {
	if (Number.isNaN(Date.parse(iso))) return iso
	return `${formatDay(iso)}, ${formatTime(iso)}`
}

/** Display name of a node (tank tag or station name), falling back to the id. */
export function nodeName(world: PipelineWorld | null, nodeId: string): string {
	if (!world) return nodeId
	const tank = world.tanks.find((t) => t.id === nodeId)
	if (tank) return tank.tag
	const station = world.stations.find((s) => s.id === nodeId)
	return station?.name ?? nodeId
}

/** Display label of an equipment ("tag — name"), falling back to the id. */
export function equipmentLabel(world: PipelineWorld | null, equipmentId: string): string {
	const equipment = world?.equipment.find((e) => e.id === equipmentId)
	return equipment ? `${equipment.tag} — ${equipment.name}` : equipmentId
}

/** Display label of a workstation, falling back to the id. */
export function workstationLabel(world: PipelineWorld | null, workstationId: string): string {
	return world?.workstations.find((w) => w.id === workstationId)?.label ?? workstationId
}

/**
 * One-line Spanish summary of a captured record's values, per kind.
 * Used by the ledger list and the amendment trail (also to describe the
 * PREVIOUS values kept by an amendment's audit envelope).
 */
export function describeCaptureValues(
	kind: CaptureRecordKind,
	values: CaptureValues,
	world: PipelineWorld | null
): string {
	switch (kind) {
		case CaptureRecordKind.TANK_READING: {
			const v = values as TankReadingInput
			return v.levelMm === undefined
				? `${nodeName(world, v.tankId)}: nivel ${formatM3(v.levelM3)}`
				: `${nodeName(world, v.tankId)}: nivel ${formatMm(v.levelMm)}, volumen ${formatM3(v.levelM3)}`
		}
		case CaptureRecordKind.MOVEMENT: {
			const v = values as MovementInput
			return `${MOVEMENT_TYPE_LABELS[v.type]}: ${nodeName(world, v.fromNodeId)} → ${nodeName(world, v.toNodeId)}, ${formatM3(v.volumeM3)}`
		}
		case CaptureRecordKind.SHIFT_NOTE: {
			const v = values as ShiftNoteInput
			const typeLabel = SHIFT_NOTE_TYPE_OPTIONS.find((o) => o.value === v.type)?.label ?? v.type
			return `${typeLabel}: ${v.description}`
		}
		case CaptureRecordKind.PUMP_RUN: {
			const v = values as PumpRunInput
			return `${equipmentLabel(world, v.equipmentId)}: +${formatHours(v.hoursRun)} de operación`
		}
		case CaptureRecordKind.HOURLY_CONTROL: {
			const v = values as HourlyControlInput
			return `${formatTime(v.hourIso)} · origen ${formatHourlyCell(HourlyField.ORIGIN, v.originM3)} m³, destino ${formatHourlyCell(HourlyField.DESTINATION, v.destinationM3)} m³, ${nodeName(world, v.tankId)} a ${formatHourlyCell(HourlyField.LEVEL, v.levelMm)} mm, ${formatHourlyCell(HourlyField.TEMPERATURE, v.temperatureF)} °F, ${formatHourlyCell(HourlyField.API, v.apiGravity)} °API`
		}
	}
}
