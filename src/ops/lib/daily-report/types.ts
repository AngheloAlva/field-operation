/**
 * Daily report of the control room — domain types.
 *
 * One report covers 24 hours, from 07:00 of the previous day to 07:00 of its
 * own date. Everything here is derived data: `build.ts` turns the scripted
 * week in `plan.ts` plus the pipeline world into these shapes.
 */

export const ReportCategory = {
	RECEPTION: "RECEPTION",
	TRANSFER: "TRANSFER",
	LOADING: "LOADING",
	CALIBRATION: "CALIBRATION",
	EQUIPMENT: "EQUIPMENT",
	COMMS: "COMMS",
	OTHER: "OTHER",
} as const
export type ReportCategory = (typeof ReportCategory)[keyof typeof ReportCategory]

export const REPORT_CATEGORY_LABEL: Record<ReportCategory, string> = {
	RECEPTION: "Recepción",
	TRANSFER: "Trasvasije",
	LOADING: "Carga o descarga",
	CALIBRATION: "Calibración",
	EQUIPMENT: "Equipos",
	COMMS: "Comunicaciones",
	OTHER: "Otro",
}

/** Categories that move product and therefore change tank levels. */
export const MOVEMENT_CATEGORIES: readonly ReportCategory[] = [
	ReportCategory.RECEPTION,
	ReportCategory.TRANSFER,
	ReportCategory.LOADING,
]

export const ReportStatus = {
	IN_PROGRESS: "IN_PROGRESS",
	CLOSED: "CLOSED",
	REVIEWED: "REVIEWED",
} as const
export type ReportStatus = (typeof ReportStatus)[keyof typeof ReportStatus]

export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
	IN_PROGRESS: "En curso",
	CLOSED: "Cerrado por el operador",
	REVIEWED: "Revisado por jefatura",
}

/** Who did a step of the report's life and when. */
export interface ReportSignature {
	name: string
	role: string
	at: string
}

/** Level of one tank at the start and at the end of a movement. */
export interface TankLevelChange {
	tankId: string
	tag: string
	startMm: number
	endMm: number
}

export interface EntryField {
	label: string
	value: string
}

/** One entry of the operational log: a movement or any other event. */
export interface TimelineEntry {
	id: string
	category: ReportCategory
	title: string
	startedAt: string
	/** Null while the entry is still running at the 07:00 close. */
	endedAt: string | null
	inProgress: boolean
	/** Minutes from start to end; to the close when still in progress. Null for instant events. */
	durationMin: number | null
	origin?: string
	destination?: string
	/** Net standard volume moved inside this report's period (m³). */
	netM3?: number
	/** Gross observed volume (m³). */
	grossM3?: number
	/** Volume measured at origin (custody receptions only). */
	originM3?: number
	diffM3?: number
	diffPct?: number
	temperatureF?: number
	apiGravity?: number
	/** Programmed total for a movement that continues after the close. */
	programmedM3?: number
	levels: TankLevelChange[]
	fields: EntryField[]
	/** True when the entry itself is out of the ordinary (feeds «Requiere atención»). */
	flagged: boolean
}

export interface TankClose {
	tankId: string
	tag: string
	stationId: string
	stationName: string
	product: string
	capacityM3: number
	openingM3: number
	closingM3: number
	deltaM3: number
	levelMm: number
	temperatureF: number
	fillPct: number
}

export interface ReportStoppage {
	id: string
	startedAt: string
	endedAt: string
	hours: number
	planned: boolean
	cause: string
	otNumber?: string
}

export interface ReportWork {
	workOrderId: string
	otNumber: string
	area: string
	type: string
	company: string
	description: string
	/** Status as the seed records it; the screen overlays live changes from Mantenimiento. */
	status: string
	note?: string
}

export interface ReportVisit {
	id: string
	who: string
	reason: string
	people: number
	inAt: string
	/** Null when still on site at the close. */
	outAt: string | null
	stayMin: number
}

export interface ReportMaterial {
	item: string
	unit: string
	consumed: number
	remaining: number
	/** Units received that day, when there was a delivery. */
	received: number
	low: boolean
}

export interface ReportObservation {
	id: string
	text: string
	area: string
	raisedOn: string
	closedOn: string | null
	/** As of this report's date. */
	open: boolean
	daysOpen: number
	raisedToday: boolean
	closedToday: boolean
}

export const AttentionLevel = { WARNING: "WARNING", CRITICAL: "CRITICAL" } as const
export type AttentionLevel = (typeof AttentionLevel)[keyof typeof AttentionLevel]

export interface AttentionItem {
	id: string
	level: AttentionLevel
	title: string
	detail: string
	/** DOM id of the block or entry that holds the detail. */
	anchor: string
}

/** The figures of the summary row; also what the week trend plots. */
export interface ReportSummary {
	receivedM3: number
	programM3: number
	compliancePct: number
	originM3: number
	diffM3: number
	diffPct: number
	monthDiffM3: number
	monthDiffPct: number
	stockM3: number
	capacityM3: number
	stockPct: number
	stoppageHours: number
	unplannedStoppageHours: number
	movementCount: number
	movedM3: number
	worksCount: number
	openWorkOrders: number
}

export interface DailyReport {
	/** ISO date of the 07:00 close; the report's identity. */
	date: string
	periodStart: string
	periodEnd: string
	status: ReportStatus
	closed: ReportSignature | null
	reviewed: ReportSignature | null
	summary: ReportSummary
	/** Summary of the previous report, for the day-over-day comparison. */
	previous: ReportSummary
	attention: AttentionItem[]
	tanks: TankClose[]
	timeline: TimelineEntry[]
	stoppages: ReportStoppage[]
	works: ReportWork[]
	visits: ReportVisit[]
	externalPeople: number
	materials: ReportMaterial[]
	observations: ReportObservation[]
	/** Free-text remarks of the shift (section E of the formal document). */
	remarks: string[]
}

/** One point of the seven-day trend. */
export interface TrendPoint {
	date: string
	receivedM3: number
	programM3: number
	diffPct: number
}
