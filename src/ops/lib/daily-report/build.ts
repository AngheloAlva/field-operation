/**
 * Daily reports of the control room, derived from the pipeline world.
 *
 * `buildDailyReports` is a pure function of the world: the scripted week in
 * `plan.ts` supplies what happened, the world supplies who and what it
 * happened to. Two anchors tie the reports to the rest of the demo:
 *
 * - The closing stock of the last report equals each tank's level in the
 *   world, so the report and the line view show the same volumes. Earlier
 *   closings are walked backwards through the movements of each day.
 * - The custody difference accumulated in the month ends on the total that
 *   the «Diferencias» report shows for the same month.
 */

import {
	BALANCE_TOLERANCE_OK,
	BALANCE_TOLERANCE_WARN,
	StoppageResponsible,
	type PipelineStoppage,
	type PipelineWorld,
	type Tank,
} from "@/ops/lib/domain"
import { shortStationName } from "@/ops/components/shared/stationName"
import {
	DAY_PLANS,
	FIRST_VISIBLE_INDEX,
	MATERIAL_DELIVERIES,
	MATERIALS,
	OBSERVATIONS,
	OPERATOR_ROLE,
	REPORT_REVIEWER,
	type DayPlan,
	type PlanMove,
} from "./plan"
import {
	AttentionLevel,
	ReportCategory,
	ReportStatus,
	type AttentionItem,
	type DailyReport,
	type ReportMaterial,
	type ReportObservation,
	type ReportStoppage,
	type ReportSummary,
	type ReportVisit,
	type ReportWork,
	type TankClose,
	type TimelineEntry,
	type TrendPoint,
} from "./types"

/** Hour of the operational close; a report runs from 07:00 to 07:00. */
export const CLOSE_CLOCK = "07:00"
/** Compliance below this share of the programmed volume is called out. */
export const COMPLIANCE_ATTENTION_PCT = 90
/** An observation open for more than these days is called out. */
export const OBSERVATION_ATTENTION_DAYS = 3

const DAY_MS = 86_400_000
const MINUTE_MS = 60_000

export function previousDate(date: string): string {
	return new Date(Date.parse(`${date}T00:00:00.000Z`) - DAY_MS).toISOString().slice(0, 10)
}

export function nextDate(date: string): string {
	return new Date(Date.parse(`${date}T00:00:00.000Z`) + DAY_MS).toISOString().slice(0, 10)
}

function daysBetween(from: string, to: string): number {
	return Math.round(
		(Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY_MS
	)
}

/** ISO instant of a clock time inside the report's 07:00 to 07:00 window. */
export function clockToIso(reportDate: string, clock: string): string {
	const day = clock >= CLOSE_CLOCK ? previousDate(reportDate) : reportDate
	return `${day}T${clock}:00.000Z`
}

function minutesBetween(startIso: string, endIso: string): number {
	return Math.round((Date.parse(endIso) - Date.parse(startIso)) / MINUTE_MS)
}

const round1 = (value: number) => Math.round(value * 10) / 10
const round2 = (value: number) => Math.round(value * 100) / 100

/** Tank temperatures drift a little from day to day; index 0 is the last report. */
const TEMPERATURE_DRIFT_F = [0, -0.4, 0.3, -0.2, 0.6, -0.3, 0.2, -0.5]

/** Volume correction to 60 °F, good enough to tell gross from net in a demo. */
function grossFromNet(netM3: number, temperatureF: number): number {
	return Math.round(netM3 / (1 - 0.00046 * (temperatureF - 60)))
}

interface TankEffect {
	tag: string
	deltaM3: number
	startMs: number
	endMs: number
}

function moveEffects(move: PlanMove, date: string, periodEndMs: number): TankEffect[] {
	const startMs = Date.parse(clockToIso(date, move.start))
	const endMs = move.end === null ? periodEndMs : Date.parse(clockToIso(date, move.end))
	if (move.kind === "REC") return [{ tag: move.to, deltaM3: move.dest, startMs, endMs }]
	if (move.kind === "OUT") return [{ tag: move.from, deltaM3: -move.vol, startMs, endMs }]
	return [
		{ tag: move.from, deltaM3: -move.vol, startMs, endMs },
		{ tag: move.to, deltaM3: move.vol, startMs, endMs },
	]
}

/** Net change of every tank over one scripted day, by tag. */
function dayDeltas(plan: DayPlan): Map<string, number> {
	const deltas = new Map<string, number>()
	const periodEndMs = Date.parse(`${plan.date}T${CLOSE_CLOCK}:00.000Z`)
	for (const move of plan.moves) {
		for (const effect of moveEffects(move, plan.date, periodEndMs)) {
			deltas.set(effect.tag, (deltas.get(effect.tag) ?? 0) + effect.deltaM3)
		}
	}
	return deltas
}

/** Tanks in the order of the line, head station first. */
function orderedTanks(world: PipelineWorld): Tank[] {
	const stationOrder = new Map(world.stations.map((station, index) => [station.id, index]))
	return [...world.tanks].sort(
		(a, b) =>
			(stationOrder.get(a.stationId) ?? 0) - (stationOrder.get(b.stationId) ?? 0) ||
			a.tag.localeCompare(b.tag)
	)
}

/** Programmed volume of one day: the month's programme spread evenly. */
function dailyProgramM3(world: PipelineWorld, date: string): number {
	const period = date.slice(0, 7)
	const target = world.volumeTargets.find((t) => t.period === period && !t.shipperId)
	if (!target) return 0
	const daysInMonth = new Date(
		Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)
	).getUTCDate()
	return Math.round(target.programM3 / daysInMonth)
}

function openWorkOrdersAt(world: PipelineWorld, date: string): number {
	return world.workOrders.filter((wo) => {
		if (wo.status === "CANCELLED") return false
		const started = !wo.startedAt || wo.startedAt.slice(0, 10) < date
		const ended = wo.endedAt !== undefined && wo.endedAt.slice(0, 10) < date
		return started && !ended
	}).length
}

function buildTimeline(
	plan: DayPlan,
	world: PipelineWorld,
	openings: Map<string, number>,
	driftF: number
): { timeline: TimelineEntry[]; stoppages: ReportStoppage[] } {
	const periodEnd = `${plan.date}T${CLOSE_CLOCK}:00.000Z`
	const periodEndMs = Date.parse(periodEnd)
	const tankByTag = new Map(world.tanks.map((tank) => [tank.tag, tank]))
	const stationName = (stationId: string) =>
		shortStationName(world.stations.find((s) => s.id === stationId)?.name ?? stationId)
	const tankPlace = (tag: string) => {
		const tank = tankByTag.get(tag)
		return tank ? `${tag} · ${stationName(tank.stationId)}` : tag
	}
	const stationOfKind = (kind: string) => world.stations.find((s) => s.kind === kind)?.name ?? kind
	const prefix = plan.date.slice(5).replace("-", "")

	const effects = plan.moves.flatMap((move) => moveEffects(move, plan.date, periodEndMs))
	/** Tank volume at an instant, with every movement spread evenly over its duration. */
	const volumeAt = (tag: string, atMs: number): number => {
		let volume = openings.get(tag) ?? 0
		for (const effect of effects) {
			if (effect.tag !== tag || atMs <= effect.startMs) continue
			const span = Math.max(effect.endMs - effect.startMs, 1)
			volume += effect.deltaM3 * Math.min((atMs - effect.startMs) / span, 1)
		}
		return volume
	}
	const levelMm = (tank: Tank, volumeM3: number) =>
		Math.round(volumeM3 * (tank.heightMm / tank.currentLevelM3))

	const moveEntries: TimelineEntry[] = plan.moves.map((move, index) => {
		const startedAt = clockToIso(plan.date, move.start)
		const endedAt = move.end === null ? null : clockToIso(plan.date, move.end)
		const startMs = Date.parse(startedAt)
		const endMs = endedAt === null ? periodEndMs : Date.parse(endedAt)
		const tags =
			move.kind === "REC" ? [move.to] : move.kind === "OUT" ? [move.from] : [move.from, move.to]
		const levels = tags.flatMap((tag) => {
			const tank = tankByTag.get(tag)
			if (!tank) return []
			return [
				{
					tankId: tank.id,
					tag,
					startMm: levelMm(tank, volumeAt(tag, startMs)),
					endMm: levelMm(tank, volumeAt(tag, endMs)),
				},
			]
		})
		const measured = tankByTag.get(tags[0])
		const temperatureF = round1((measured?.temperatureF ?? 60) + driftF)
		const apiGravity = round1(measured?.apiGravity ?? 0)
		const base = {
			id: `${prefix}-m${index + 1}`,
			startedAt,
			endedAt,
			inProgress: endedAt === null,
			durationMin: minutesBetween(startedAt, endedAt ?? periodEnd),
			temperatureF,
			apiGravity,
			levels,
			fields: [],
		}

		if (move.kind === "REC") {
			const shipper = world.shippers.find((s) => s.id === move.shipperId)
			const diffM3 = move.dest - move.origin
			const diffPct = (diffM3 / move.origin) * 100
			return {
				...base,
				category: ReportCategory.RECEPTION,
				title: `Recepción desde ${shipper?.name ?? move.shipperId}`,
				origin: shipper?.name ?? move.shipperId,
				destination: tankPlace(move.to),
				netM3: move.dest,
				grossM3: grossFromNet(move.dest, temperatureF),
				originM3: move.origin,
				diffM3,
				diffPct,
				flagged: Math.abs(diffPct) > BALANCE_TOLERANCE_OK,
			}
		}
		if (move.kind === "TRF") {
			return {
				...base,
				category: ReportCategory.TRANSFER,
				title: move.via === "ducto" ? "Trasvasije por ducto" : "Trasvasije entre estanques",
				origin: tankPlace(move.from),
				destination: tankPlace(move.to),
				netM3: move.vol,
				grossM3: grossFromNet(move.vol, temperatureF),
				flagged: false,
			}
		}
		const toVessel = move.target === "VESSEL"
		return {
			...base,
			category: ReportCategory.LOADING,
			title: toVessel ? `Carga a ${move.vessel ?? "nave"}` : "Entrega a planta de proceso",
			origin: tankPlace(move.from),
			destination: toVessel ? stationOfKind("VESSEL") : stationOfKind("REFINERY"),
			netM3: move.vol,
			grossM3: grossFromNet(move.vol, temperatureF),
			programmedM3: move.programmed,
			flagged: false,
		}
	})

	const eventEntries: TimelineEntry[] = plan.events.map((event, index) => {
		const startedAt = clockToIso(plan.date, event.start)
		const endedAt = event.end ? clockToIso(plan.date, event.end) : startedAt
		const equipment = event.equipmentId
			? world.equipment.find((e) => e.id === event.equipmentId)
			: undefined
		const order = event.workOrderId
			? world.workOrders.find((wo) => wo.id === event.workOrderId)
			: undefined
		const fields = (event.fields ?? []).map(([label, value]) => ({ label, value }))
		if (equipment)
			fields.unshift({ label: "Equipo", value: `${equipment.tag} · ${equipment.name}` })
		if (order) fields.push({ label: "Orden de trabajo", value: order.otNumber })
		return {
			id: `${prefix}-e${index + 1}`,
			category: event.category,
			title: event.title,
			startedAt,
			endedAt,
			inProgress: false,
			durationMin: event.end ? minutesBetween(startedAt, endedAt) : null,
			levels: [],
			fields,
			flagged: event.outOfService === true,
		}
	})

	const stoppages: ReportStoppage[] = plan.stoppages.map((stoppage, index) => {
		const startedAt = clockToIso(plan.date, stoppage.start)
		const endedAt = clockToIso(plan.date, stoppage.end)
		return {
			id: `${prefix}-d${index + 1}`,
			startedAt,
			endedAt,
			hours: round1(minutesBetween(startedAt, endedAt) / 60),
			planned: stoppage.planned,
			cause: stoppage.cause,
			otNumber: world.workOrders.find((wo) => wo.id === stoppage.workOrderId)?.otNumber,
		}
	})

	const stoppageEntries: TimelineEntry[] = stoppages.map((stoppage) => ({
		id: stoppage.id,
		category: ReportCategory.OTHER,
		title: stoppage.planned
			? "Detención programada de la línea"
			: "Detención no programada de la línea",
		startedAt: stoppage.startedAt,
		endedAt: stoppage.endedAt,
		inProgress: false,
		durationMin: minutesBetween(stoppage.startedAt, stoppage.endedAt),
		levels: [],
		fields: [
			{ label: "Causa", value: stoppage.cause },
			...(stoppage.otNumber ? [{ label: "Orden de trabajo", value: stoppage.otNumber }] : []),
		],
		flagged: !stoppage.planned,
	}))

	const timeline = [...moveEntries, ...eventEntries, ...stoppageEntries].sort(
		(a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id)
	)
	return { timeline, stoppages }
}

function buildAttention(
	summary: ReportSummary,
	timeline: TimelineEntry[],
	stoppages: ReportStoppage[],
	observations: ReportObservation[]
): AttentionItem[] {
	const items: AttentionItem[] = []
	const number = (value: number, digits = 0) =>
		value.toLocaleString("es-CL", { minimumFractionDigits: digits, maximumFractionDigits: digits })

	for (const stoppage of stoppages.filter((s) => !s.planned)) {
		items.push({
			id: `detencion-${stoppage.id}`,
			level: AttentionLevel.CRITICAL,
			title: `Detención no programada de ${number(stoppage.hours, 1)} h`,
			detail: stoppage.cause,
			anchor: `entrada-${stoppage.id}`,
		})
	}
	for (const entry of timeline) {
		if (
			entry.category === ReportCategory.RECEPTION &&
			entry.flagged &&
			entry.diffPct !== undefined
		) {
			items.push({
				id: `diferencia-${entry.id}`,
				level:
					Math.abs(entry.diffPct) > BALANCE_TOLERANCE_WARN
						? AttentionLevel.CRITICAL
						: AttentionLevel.WARNING,
				title: `Diferencia de medición de ${number(entry.diffPct, 2)} % sobre la tolerancia`,
				detail: `${entry.origin}: ${number(entry.diffM3 ?? 0)} m³ entre origen y destino. Tolerancia ±${number(BALANCE_TOLERANCE_OK, 1)} %.`,
				anchor: `entrada-${entry.id}`,
			})
		}
		if (entry.category === ReportCategory.EQUIPMENT && entry.flagged) {
			const equipment = entry.fields.find((f) => f.label === "Equipo")?.value
			const order = entry.fields.find((f) => f.label === "Orden de trabajo")?.value
			items.push({
				id: `equipo-${entry.id}`,
				level: AttentionLevel.WARNING,
				title: "Equipo fuera de servicio",
				detail: [equipment, order ? `Orden ${order}` : null].filter(Boolean).join(". "),
				anchor: `entrada-${entry.id}`,
			})
		}
	}
	if (summary.programM3 > 0 && summary.compliancePct < COMPLIANCE_ATTENTION_PCT) {
		items.push({
			id: "cumplimiento",
			level: AttentionLevel.WARNING,
			title: `Volumen recibido bajo el programa: ${number(summary.compliancePct, 1)} %`,
			detail: `Se recibieron ${number(summary.receivedM3)} m³ de ${number(summary.programM3)} m³ programados.`,
			anchor: "bloque-resumen",
		})
	}
	for (const observation of observations) {
		if (!observation.open || observation.daysOpen <= OBSERVATION_ATTENTION_DAYS) continue
		items.push({
			id: `observacion-${observation.id}`,
			level: AttentionLevel.WARNING,
			title: `Observación abierta hace ${observation.daysOpen} días`,
			detail: `${observation.id} · ${observation.area}: ${observation.text}`,
			anchor: "bloque-observaciones",
		})
	}
	return items
}

const cache = new WeakMap<PipelineWorld, DailyReport[]>()

/** The week is scripted for the demo dataset: it needs every tank it names. */
function planFitsWorld(world: PipelineWorld): boolean {
	const tags = new Set((world.tanks ?? []).map((tank) => tank.tag))
	return DAY_PLANS.every((plan) =>
		plan.moves.every((move) =>
			move.kind === "REC"
				? tags.has(move.to)
				: move.kind === "OUT"
					? tags.has(move.from)
					: tags.has(move.from) && tags.has(move.to)
		)
	)
}

/**
 * The navigable reports, oldest first. The last one is the demo day.
 * Empty for a world the week was not scripted for.
 */
export function buildDailyReports(world: PipelineWorld): DailyReport[] {
	const cached = cache.get(world)
	if (cached) return cached
	if (!planFitsWorld(world)) return []

	const tanks = orderedTanks(world)
	const lastIndex = DAY_PLANS.length - 1

	// Closings walked backwards from the levels the world holds today.
	const closings: Array<Map<string, number>> = new Array(DAY_PLANS.length)
	const openings: Array<Map<string, number>> = new Array(DAY_PLANS.length)
	let closing = new Map(tanks.map((tank) => [tank.tag, tank.currentLevelM3]))
	for (let i = lastIndex; i >= 0; i--) {
		const deltas = dayDeltas(DAY_PLANS[i])
		closings[i] = closing
		openings[i] = new Map(
			[...closing].map(([tag, volume]) => [tag, volume - (deltas.get(tag) ?? 0)])
		)
		closing = openings[i]
	}

	const period = DAY_PLANS[lastIndex].date.slice(0, 7)
	const monthCustody = world.custodyDifferences.filter((c) => c.period === period)
	const monthEndDiff = monthCustody.reduce((sum, c) => sum + c.diffM3, 0)
	const monthEndOrigin = monthCustody.reduce((sum, c) => sum + c.originVolM3, 0)
	const capacityM3 = tanks.reduce((sum, tank) => sum + tank.capacityM3, 0)

	const receptionTotals = DAY_PLANS.map((plan) => {
		const receptions = plan.moves.filter((m) => m.kind === "REC")
		return {
			origin: receptions.reduce((sum, m) => sum + m.origin, 0),
			dest: receptions.reduce((sum, m) => sum + m.dest, 0),
		}
	})

	const built = DAY_PLANS.map((plan, i) => {
		const driftF = TEMPERATURE_DRIFT_F[lastIndex - i] ?? 0
		const { timeline, stoppages } = buildTimeline(plan, world, openings[i], driftF)

		const tankCloses: TankClose[] = tanks.map((tank) => {
			const closingM3 = closings[i].get(tank.tag) ?? 0
			const openingM3 = openings[i].get(tank.tag) ?? 0
			return {
				tankId: tank.id,
				tag: tank.tag,
				stationId: tank.stationId,
				stationName: shortStationName(
					world.stations.find((s) => s.id === tank.stationId)?.name ?? tank.stationId
				),
				product: tank.product,
				capacityM3: tank.capacityM3,
				openingM3,
				closingM3,
				deltaM3: closingM3 - openingM3,
				levelMm: Math.round(closingM3 * (tank.heightMm / tank.currentLevelM3)),
				temperatureF: round1(tank.temperatureF + driftF),
				fillPct: (closingM3 / tank.capacityM3) * 100,
			}
		})

		const laterOrigin = receptionTotals.slice(i + 1).reduce((sum, t) => sum + t.origin, 0)
		const laterDiff = receptionTotals.slice(i + 1).reduce((sum, t) => sum + (t.dest - t.origin), 0)
		const { origin: originM3, dest: receivedM3 } = receptionTotals[i]
		const programM3 = dailyProgramM3(world, plan.date)
		const monthDiffM3 = round2(monthEndDiff - laterDiff)
		const monthOriginM3 = monthEndOrigin - laterOrigin
		const stockM3 = tankCloses.reduce((sum, t) => sum + t.closingM3, 0)
		const movements = timeline.filter((entry) => entry.netM3 !== undefined)

		const summary: ReportSummary = {
			receivedM3,
			programM3,
			compliancePct: programM3 > 0 ? (receivedM3 / programM3) * 100 : 0,
			originM3,
			diffM3: receivedM3 - originM3,
			diffPct: originM3 > 0 ? ((receivedM3 - originM3) / originM3) * 100 : 0,
			monthDiffM3,
			monthDiffPct: monthOriginM3 > 0 ? (monthDiffM3 / monthOriginM3) * 100 : 0,
			stockM3,
			capacityM3,
			stockPct: (stockM3 / capacityM3) * 100,
			stoppageHours: round1(stoppages.reduce((sum, s) => sum + s.hours, 0)),
			unplannedStoppageHours: round1(
				stoppages.filter((s) => !s.planned).reduce((sum, s) => sum + s.hours, 0)
			),
			movementCount: movements.length,
			movedM3: movements.reduce((sum, entry) => sum + (entry.netM3 ?? 0), 0),
			worksCount: plan.works.length,
			openWorkOrders: openWorkOrdersAt(world, plan.date),
		}

		const works: ReportWork[] = plan.works.flatMap((work) => {
			const order = world.workOrders.find((wo) => wo.id === work.workOrderId)
			if (!order) return []
			return [
				{
					workOrderId: order.id,
					otNumber: order.otNumber,
					area: shortStationName(
						world.stations.find((s) => s.id === order.stationId)?.name ?? order.stationId
					),
					type: order.type,
					company: work.company,
					description: order.description,
					status: order.status,
					note: work.note,
				},
			]
		})

		const periodEnd = `${plan.date}T${CLOSE_CLOCK}:00.000Z`
		const visits: ReportVisit[] = plan.visits.map((visit, index) => {
			const inAt = clockToIso(plan.date, visit.in)
			const outAt = visit.out === null ? null : clockToIso(plan.date, visit.out)
			return {
				id: `${plan.date}-v${index + 1}`,
				who: visit.who,
				reason: visit.reason,
				people: visit.people,
				inAt,
				outAt,
				stayMin: minutesBetween(inAt, outAt ?? periodEnd),
			}
		})

		const materials: ReportMaterial[] = MATERIALS.map((spec, index) => {
			const consumedSoFar = DAY_PLANS.slice(0, i + 1).reduce((sum, p) => sum + p.consumed[index], 0)
			const deliveries = MATERIAL_DELIVERIES.filter(([, item]) => item === index)
			const receivedSoFar = deliveries
				.filter(([date]) => date <= plan.date)
				.reduce((sum, [, , units]) => sum + units, 0)
			const remaining = spec.initial - consumedSoFar + receivedSoFar
			return {
				item: spec.item,
				unit: spec.unit,
				consumed: plan.consumed[index],
				remaining,
				received: deliveries
					.filter(([date]) => date === plan.date)
					.reduce((sum, [, , units]) => sum + units, 0),
				low: remaining < spec.lowBelow,
			}
		})

		const observations: ReportObservation[] = OBSERVATIONS.filter(
			(o) => o.raisedOn <= plan.date && (o.closedOn === null || o.closedOn >= plan.date)
		).map((o) => ({
			id: o.id,
			text: o.text,
			area: o.area,
			raisedOn: o.raisedOn,
			closedOn: o.closedOn,
			open: o.closedOn === null || o.closedOn > plan.date,
			daysOpen: daysBetween(o.raisedOn, plan.date),
			raisedToday: o.raisedOn === plan.date,
			closedToday: o.closedOn === plan.date,
		}))

		const operator = world.operators.find((o) => o.id === plan.closedBy)
		const report: Omit<DailyReport, "previous"> = {
			date: plan.date,
			periodStart: `${previousDate(plan.date)}T${CLOSE_CLOCK}:00.000Z`,
			periodEnd,
			status: plan.reviewedAt ? ReportStatus.REVIEWED : ReportStatus.CLOSED,
			closed: {
				name: operator?.name ?? plan.closedBy,
				role: OPERATOR_ROLE,
				at: `${plan.date}T${plan.closedAt}:00.000Z`,
			},
			reviewed: plan.reviewedAt
				? { ...REPORT_REVIEWER, at: `${plan.date}T${plan.reviewedAt}:00.000Z` }
				: null,
			summary,
			attention: buildAttention(summary, timeline, stoppages, observations),
			tanks: tankCloses,
			timeline,
			stoppages,
			works,
			visits,
			externalPeople: visits.reduce((sum, visit) => sum + visit.people, 0),
			materials,
			observations,
			remarks: plan.remarks,
		}
		return report
	})

	const reports: DailyReport[] = built
		.map((report, i) => ({ ...report, previous: (built[i - 1] ?? report).summary }))
		.slice(FIRST_VISIBLE_INDEX)
	cache.set(world, reports)
	return reports
}

/**
 * The stoppages of the daily reports in the shape of the «Detenciones» report,
 * so the month there counts the same hours the daily reports show.
 */
export function dailyReportStoppages(world: PipelineWorld): PipelineStoppage[] {
	return buildDailyReports(world).flatMap((report) =>
		report.stoppages.map((stoppage) => ({
			id: `STP-ID-${stoppage.id}`,
			period: stoppage.startedAt.slice(0, 7),
			startedAt: stoppage.startedAt,
			durationHours: stoppage.hours,
			responsible: StoppageResponsible.OPERADOR,
			cause: stoppage.cause,
		}))
	)
}

/** Received against programmed volume and the custody difference, day by day. */
export function weekTrend(reports: readonly DailyReport[]): TrendPoint[] {
	return reports.map((report) => ({
		date: report.date,
		receivedM3: report.summary.receivedM3,
		programM3: report.summary.programM3,
		diffPct: report.summary.diffPct,
	}))
}

/** The report of a date, or the latest one when the date has none. */
export function reportForDate(reports: readonly DailyReport[], date: string | null): DailyReport {
	return reports.find((report) => report.date === date) ?? reports[reports.length - 1]
}
