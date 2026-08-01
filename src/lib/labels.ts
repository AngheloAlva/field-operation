/**
 * Spanish user-facing labels and anchored date formatting.
 *
 * Formatting reads the UTC parts of the ISO strings directly so server and
 * client render identical text (no wall clock, no timezone drift).
 */
import type {
	ExecutionStatus,
	FindingStatus,
	FlagType,
	FormItemType,
	Frequency,
	Severity,
	Verdict,
	WorkRequestPriority,
	WorkRequestStatus,
} from "@/lib/domain/types"

export const FLAG_TYPE_LABEL: Record<FlagType, string> = {
	OUT_OF_GEOFENCE: "Fuera de geocerca",
	POOR_GPS_ACCURACY: "Precisión GPS insuficiente",
	IMPOSSIBLE_SPEED: "Velocidad imposible",
	OUT_OF_ORDER: "Recorrido fuera de orden",
	MOCK_LOCATION: "Ubicación simulada",
	DUPLICATE_PHOTO: "Fotografía reutilizada",
	TOO_FAST: "Ronda demasiado rápida",
	MISSED_CHECKPOINT: "Punto sin registro",
}

export const EXECUTION_STATUS_LABEL: Record<ExecutionStatus, string> = {
	IN_PROGRESS: "En curso",
	COMPLETED: "Completada",
	ABANDONED: "Abandonada",
	EXPIRED: "Vencida",
}

export const VERDICT_LABEL: Record<Verdict, string> = {
	VERIFIED: "Verificado",
	WEAK: "Débil",
	SUSPECT: "Sospechoso",
	MANUAL: "Manual",
}

export const SEVERITY_LABEL: Record<Severity, string> = {
	LOW: "Baja",
	MEDIUM: "Media",
	HIGH: "Alta",
	CRITICAL: "Crítica",
}

export const FINDING_STATUS_LABEL: Record<FindingStatus, string> = {
	OPEN: "Abierto",
	CONVERTED: "Convertido",
	DISMISSED: "Descartado",
	RESOLVED: "Resuelto",
}

export const FORM_ITEM_TYPE_LABEL: Record<FormItemType, string> = {
	BOOLEAN: "Sí / No",
	SELECT: "Selección",
	NUMBER: "Número",
	TEXT: "Texto",
	PHOTO: "Fotografía",
}

export const FREQUENCY_LABEL: Record<Frequency, string> = {
	DAILY: "Diaria",
	WEEKLY: "Semanal",
	BIWEEKLY: "Quincenal",
	MONTHLY: "Mensual",
}

export const WORK_REQUEST_STATUS_LABEL: Record<WorkRequestStatus, string> = {
	NEW: "Nueva",
	SCHEDULED: "Programada",
	IN_PROGRESS: "En ejecución",
	DONE: "Cerrada",
}

export const WORK_REQUEST_PRIORITY_LABEL: Record<WorkRequestPriority, string> = {
	LOW: "Baja",
	MEDIUM: "Media",
	HIGH: "Alta",
	URGENT: "Urgente",
}

const MONTH_SHORT = [
	"ene",
	"feb",
	"mar",
	"abr",
	"may",
	"jun",
	"jul",
	"ago",
	"sep",
	"oct",
	"nov",
	"dic",
]

const MONTH_LONG = [
	"enero",
	"febrero",
	"marzo",
	"abril",
	"mayo",
	"junio",
	"julio",
	"agosto",
	"septiembre",
	"octubre",
	"noviembre",
	"diciembre",
]

/** "06:55" from an ISO string (UTC parts). */
export function formatTime(iso: string): string {
	return iso.slice(11, 16)
}

/** "31 jul" from an ISO date or datetime string (UTC parts). */
export function formatDay(iso: string): string {
	const day = Number(iso.slice(8, 10))
	const month = MONTH_SHORT[Number(iso.slice(5, 7)) - 1]
	return `${day} ${month}`
}

/** "31 jul · 06:55" from an ISO string (UTC parts). */
export function formatDayTime(iso: string): string {
	const day = Number(iso.slice(8, 10))
	const month = MONTH_SHORT[Number(iso.slice(5, 7)) - 1]
	return `${day} ${month} · ${formatTime(iso)}`
}

/** "31 de julio de 2026" from an ISO date or datetime string. */
export function formatLongDate(iso: string): string {
	const day = Number(iso.slice(8, 10))
	const month = MONTH_LONG[Number(iso.slice(5, 7)) - 1]
	return `${day} de ${month} de ${iso.slice(0, 4)}`
}

/** "5 h 32 min" (or "45 min") from a minute count. */
export function formatMinutes(totalMinutes: number): string {
	const minutes = Math.round(totalMinutes)
	const h = Math.floor(minutes / 60)
	const m = minutes % 60
	return h > 0 ? `${h} h ${m} min` : `${m} min`
}

/** "182 km" / "850 m" from a meter count. */
export function formatDistance(meters: number): string {
	return meters >= 10_000 ? `${Math.round(meters / 1000)} km` : `${Math.round(meters)} m`
}
