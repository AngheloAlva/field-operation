/**
 * Spanish (es-CL) display labels for the domain enums shown in the
 * Mantenimiento module. One place for every enum → text mapping so raw values
 * (CORRECTIVE, HIGH, IN_PROGRESS...) never reach the UI.
 */

export const LOCALE = "es-CL"

export const WORK_ORDER_STATUS_LABELS: Record<string, string> = {
	PLANNED: "Planificada",
	IN_PROGRESS: "En progreso",
	ON_HOLD: "En espera",
	COMPLETED: "Completada",
	CANCELLED: "Cancelada",
}

export const PRIORITY_LABELS: Record<string, string> = {
	URGENT: "Urgente",
	HIGH: "Alta",
	MEDIUM: "Media",
	LOW: "Baja",
}

export const CRITICALITY_LABELS: Record<string, string> = {
	LOW: "Baja",
	MEDIUM: "Media",
	HIGH: "Alta",
	CRITICAL: "Crítica",
}

export const MAINTENANCE_TYPE_LABELS: Record<string, string> = {
	PREVENTIVE: "Preventiva",
	CORRECTIVE: "Correctiva",
	PREDICTIVE: "Predictiva",
}

export const FREQUENCY_LABELS: Record<string, string> = {
	DAILY: "Diaria",
	WEEKLY: "Semanal",
	MONTHLY: "Mensual",
	QUARTERLY: "Trimestral",
	BIANNUAL: "Semestral",
	ANNUAL: "Anual",
	BY_HOURS: "Por horas",
}

export const EQUIPMENT_TYPE_LABELS: Record<string, string> = {
	PUMP: "Bombas",
	AGITATOR: "Agitadores",
	VALVE: "Válvulas",
	RECTIFIER: "Rectificadores",
	MOTOR: "Motores",
	TRANSFORMER: "Transformadores",
	OTHER: "Otros",
}

export const TASK_STATUS_LABELS: Record<string, string> = {
	OVERDUE: "Vencida",
	UPCOMING: "Próxima",
	OK: "Al día",
}

/** Label for an enum value, falling back to the raw value only if unmapped. */
export function labelOf(labels: Record<string, string>, value: string): string {
	return labels[value] ?? value
}

const MONTH_NAMES = [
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

/** "julio 2026" from a 1-based month. */
export function monthLabel(year: number, month: number): string {
	return `${MONTH_NAMES[month - 1]} ${year}`
}
