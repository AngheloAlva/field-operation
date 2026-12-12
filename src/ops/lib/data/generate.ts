/**
 * World generator for the operations modules (control room, maintenance, integrity).
 * Implements DATA_GENERATOR_SPEC.md §3–§5.
 * Pure TypeScript — no faker, no React, no Next.js.
 * All randomness is injected via a seeded PRNG (ADR-2).
 *
 * Runs FK-ordered steps to produce a fully coherent PipelineWorld,
 * including the canonical topology (MV-2), custody differences (MV-4),
 * identity roster (MV-3), and report-only entities (MV-4).
 *
 * The geography is not invented here: the line name comes from the operator
 * and the stations sit at corridor places (see ./canonical). The reference
 * date is the demo's fixed "today", so the history ends on a known day and
 * nothing reads the real clock.
 */

import type {
	Pipeline,
	PipelineSegment,
	Station,
	Tank,
	Shipper,
	Equipment,
	Movement,
	VolumeTarget,
	CustodyDifference,
	MaintenancePlan,
	MaintenanceTask,
	WorkOrder,
	CathodicReading,
	TelemetryPoint,
	Operator,
	Workstation,
	ShiftRoster,
	ShiftLogEntry,
	PipelineStoppage,
	EmissionEntry,
	ClosingComment,
	PipelineWorld,
} from "@/ops/lib/domain"
import {
	NodeKind,
	EquipmentType,
	MovementType,
	WorkOrderStatus,
	WorkOrderPriority,
	MaintenanceType,
	MaintenanceFrequency,
	TelemetryMetric,
	Criticality,
	VolumeBasis,
	StoppageResponsible,
	EmissionScope,
} from "@/ops/lib/domain"
import { toVolume15C, toVolume60F, toGsv } from "@/ops/lib/volumetrics/conversions"
import { makeCustodyDifference } from "@/ops/lib/volumetrics/custody"
import { evaluatePotential } from "@/ops/lib/integrity/thresholds"
import { nextDueDateByCalendar } from "@/ops/lib/maintenance/scheduling"
import { OPERATOR } from "@/lib/seed/corridor"
import { DEMO_TODAY } from "@/lib/seed/random"
import { DEFAULT_CONFIG } from "./config"
import type { GeneratorConfig } from "./config"
import {
	CANONICAL_STATIONS,
	CANONICAL_FACILITIES,
	CANONICAL_STATION_TAGS,
	CANONICAL_TANKS,
	corridorKp,
	CANONICAL_LOCKED_PUMP_TAG,
	CUSTODY_MANIFOLD_TAG,
} from "./canonical"
import {
	createRng,
	pickInt,
	pickFloat,
	pickOne,
	SHIPPER_NAMES,
	PRODUCT_NAMES,
	EQUIPMENT_NAMES_BY_TYPE,
} from "./rng"
import type { Rng } from "./rng"

// ============================================================================
// ID GENERATOR
// ============================================================================

/**
 * Reference date for every time-based calculation in the generator: the demo's
 * fixed "today". The 30-day history ends on it; nothing reads the real clock.
 * Exported so tests and consumers can anchor "now" to the same instant.
 */
export const GENERATOR_REFERENCE_DATE = DEMO_TODAY

/** Reference instant (noon UTC of the reference date). */
function referenceInstant(): Date {
	return new Date(GENERATOR_REFERENCE_DATE + "T12:00:00Z")
}

/** "YYYY-MM" of the month `monthsBack` months before the reference month (UTC, no day overflow). */
function periodBack(monthsBack: number): string {
	const ref = referenceInstant()
	const total = ref.getUTCFullYear() * 12 + ref.getUTCMonth() - monthsBack
	const year = Math.floor(total / 12)
	const month = (total % 12) + 1
	return `${year}-${String(month).padStart(2, "0")}`
}

let _idCounter = 0

function resetIdCounter(): void {
	_idCounter = 0
}

function nextId(prefix: string): string {
	_idCounter++
	return `${prefix}-${String(_idCounter).padStart(4, "0")}`
}

// ============================================================================
// STEP 1 — Stations (canonical, read from the corridor)
// ============================================================================

/**
 * Short station code used in equipment tags, tank tags and work-order numbers.
 * Derived from the station tag ("EB-PORTEZUELO" → "PORTEZUELO").
 */
function stationCode(station: Pick<Station, "tag">): string {
	if (!station.tag) return "GEN"
	return station.tag.split("-").slice(1).join("")
}

/**
 * The five stations on the KP axis plus the facilities inside Terminal Costa.
 * Stations are ordered by KP; facilities follow their parent and share its KP.
 * Deterministic — no RNG draws.
 */
function generateStations(pipelineId: string): Station[] {
	const stations: Station[] = CANONICAL_STATIONS.map((spec) => ({
		id: nextId("STA"),
		name: spec.name,
		kind: spec.kind,
		km: corridorKp(spec.corridorName),
		pipelineId,
		tag: spec.tag,
	}))
	const byTag = new Map(stations.map((s) => [s.tag as string, s]))
	for (const spec of CANONICAL_FACILITIES) {
		const parent = byTag.get(spec.parentTag)
		if (!parent) continue // unreachable: facility specs only reference canonical tags
		stations.push({
			id: nextId("STA"),
			name: spec.name,
			kind: spec.kind,
			km: parent.km,
			parentId: parent.id,
			pipelineId,
			tag: spec.tag,
		})
	}
	return stations
}

// ============================================================================
// STEP 2 — Pipeline + Segments (one segment between consecutive stations)
// ============================================================================

function generatePipeline(cfg: GeneratorConfig): Pipeline {
	const id = nextId("PL")
	const totalLengthKm = cfg.pipelineLengthKm

	const breakpoints = [
		...CANONICAL_STATIONS.map((spec) => corridorKp(spec.corridorName)).filter(
			(kp) => kp > 0 && kp < totalLengthKm
		),
	]
	breakpoints.unshift(0)
	breakpoints.push(totalLengthKm)

	const segments: PipelineSegment[] = []
	for (let i = 0; i < breakpoints.length - 1; i++) {
		const fromKm = breakpoints[i]
		const toKm = breakpoints[i + 1]
		segments.push({
			id: nextId("SEG"),
			pipelineId: id,
			fromKm,
			toKm,
			// The first segment is the mountain section (the descent from the head station).
			label: i === 0 ? `Alta montaña pk${fromKm}-pk${toKm}` : undefined,
		})
	}

	return {
		id,
		name: OPERATOR.line,
		diameterInches: cfg.pipelineDiameterInches,
		totalLengthKm,
		segments,
	}
}

// ============================================================================
// STEP 3 — Generic tanks (pump-station surge tanks and the Terminal Costa tank yard)
// ============================================================================

function generateTanks(stations: Station[], cfg: GeneratorConfig, rng: Rng): Tank[] {
	// The head station and the terminal host the canonical custody tanks
	// (see applyCanonicalTopology); generic tanks go to pump stations and the yard.
	const hostKinds = new Set<NodeKind>([NodeKind.PUMP_STATION, NodeKind.TANK])
	const tanks: Tank[] = []

	for (const station of stations) {
		if (!hostKinds.has(station.kind)) continue
		const count = pickInt(rng, cfg.tanksPerStation.min, cfg.tanksPerStation.max)
		const code = station.parentId
			? stationCode(stations.find((s) => s.id === station.parentId) ?? station)
			: stationCode(station)
		for (let i = 0; i < count; i++) {
			const capacity = pickInt(rng, 15000, 100000)
			const levelFraction = pickFloat(rng, 0.2, 0.9)
			const currentLevelM3 = Math.round(capacity * levelFraction)
			// Gauge factor: capacity / maxHeightMm (assume maxHeight = 20_000 mm for large tanks)
			const maxHeightMm = 20000
			const gaugeFactor = capacity / maxHeightMm
			const heightMm = Math.round(currentLevelM3 / gaugeFactor)
			tanks.push({
				id: nextId("TNK"),
				tag: `TK-${code}-${String(i + 1).padStart(2, "0")}`,
				stationId: station.id,
				capacityM3: capacity,
				currentLevelM3,
				heightMm,
				product: pickOne(rng, PRODUCT_NAMES),
				apiGravity: pickFloat(rng, 30, 40),
				temperatureF: pickFloat(rng, 70, 85),
			})
		}
	}

	return tanks
}

// ============================================================================
// STEP 4 — Equipment
// ============================================================================

const EQUIPMENT_TYPE_BY_KIND: Record<string, EquipmentType[]> = {
	[NodeKind.SOURCE]: [EquipmentType.PUMP, EquipmentType.AGITATOR, EquipmentType.VALVE],
	[NodeKind.PUMP_STATION]: [
		EquipmentType.PUMP,
		EquipmentType.MOTOR,
		EquipmentType.VALVE,
		EquipmentType.RECTIFIER,
	],
	[NodeKind.TERMINAL]: [
		EquipmentType.PUMP,
		EquipmentType.AGITATOR,
		EquipmentType.VALVE,
		EquipmentType.TRANSFORMER,
	],
	[NodeKind.REFINERY]: [
		EquipmentType.PUMP,
		EquipmentType.VALVE,
		EquipmentType.MOTOR,
		EquipmentType.TRANSFORMER,
	],
	[NodeKind.TANK]: [EquipmentType.AGITATOR, EquipmentType.VALVE, EquipmentType.RECTIFIER],
}

const TYPE_TAG_PREFIX: Partial<Record<EquipmentType, string>> = {
	[EquipmentType.PUMP]: "J",
	[EquipmentType.AGITATOR]: "AG",
	[EquipmentType.VALVE]: "MOV",
	[EquipmentType.RECTIFIER]: "REC",
	[EquipmentType.MOTOR]: "MOT",
	[EquipmentType.TRANSFORMER]: "TRF",
	[EquipmentType.OTHER]: "EQ",
}

const ALL_CRITICALITIES: Criticality[] = [
	Criticality.LOW,
	Criticality.MEDIUM,
	Criticality.MEDIUM,
	Criticality.HIGH,
	Criticality.HIGH,
	Criticality.CRITICAL,
]

/** Corridor place of a station ("Estación de Bombeo Portezuelo" → "Portezuelo"). */
function stationPlaceName(station: Station): string {
	return station.name.replace(/^Estación (Cabecera|de Bombeo) /, "")
}

function generateEquipment(stations: Station[], cfg: GeneratorConfig, rng: Rng): Equipment[] {
	const equipment: Equipment[] = []

	for (const station of stations) {
		// Facilities inside a station (tank yard, plant, berth) share its equipment.
		if (station.parentId) continue
		const count = pickInt(rng, cfg.equipmentPerStation.min, cfg.equipmentPerStation.max)
		const typePool = EQUIPMENT_TYPE_BY_KIND[station.kind] ?? Object.values(EquipmentType)
		const code = stationCode(station)

		for (let i = 0; i < count; i++) {
			const type = pickOne(rng, typePool)
			const prefix = TYPE_TAG_PREFIX[type] ?? "EQ"
			const namePrefix = pickOne(rng, EQUIPMENT_NAMES_BY_TYPE[type] ?? EQUIPMENT_NAMES_BY_TYPE.OTHER)
			equipment.push({
				id: nextId("EQP"),
				tag: `${prefix}-${code}-${String(i + 1).padStart(2, "0")}`,
				name: `${namePrefix} ${stationPlaceName(station)}`,
				type,
				criticality: pickOne(rng, ALL_CRITICALITIES),
				isOperational: rng() > 0.15, // ~85% operational
				stationId: station.id,
				operatingHours: pickInt(rng, 500, 8000),
			})
		}
	}

	return equipment
}

// ============================================================================
// STEP 4b — Canonical custody topology (MV-2)
// ============================================================================

/**
 * Extend the generated world with the canonical custody topology: the
 * Recepción tanks (15 °C regime) at the head station, the custody manifold
 * valve, and the Entrega tanks (60 °F regime) at Terminal Costa. Also seeds
 * one deliberately locked-out pump so every seed contains a LOTO node state
 * (MV-5). Deterministic — no RNG draws.
 */
function applyCanonicalTopology(
	stations: Station[],
	tanks: Tank[],
	equipment: Equipment[]
): { tanks: Tank[]; equipment: Equipment[] } {
	const stationByTag = new Map<string, Station>()
	for (const station of stations) {
		if (station.tag) stationByTag.set(station.tag, station)
	}

	const extendedTanks = [...tanks]
	const maxHeightMm = 20000
	for (const spec of CANONICAL_TANKS) {
		const station = stationByTag.get(spec.stationTag)
		if (!station) continue // unreachable: specs only reference canonical tags
		const currentLevelM3 = Math.round(spec.capacityM3 * spec.levelFraction)
		const gaugeFactor = spec.capacityM3 / maxHeightMm
		extendedTanks.push({
			id: nextId("TNK"),
			tag: spec.tag,
			stationId: station.id,
			capacityM3: spec.capacityM3,
			currentLevelM3,
			heightMm: Math.round(currentLevelM3 / gaugeFactor),
			product: spec.volumeBasis === VolumeBasis.C15 ? PRODUCT_NAMES[0] : PRODUCT_NAMES[1],
			apiGravity: 34,
			// 15°C regime tanks sit at 59°F (= 15°C); 60°F regime tanks at 60°F
			temperatureF: spec.volumeBasis === VolumeBasis.C15 ? 59 : 60,
			volumeBasis: spec.volumeBasis,
		})
	}

	const extendedEquipment = [...equipment]
	const recepcion = stationByTag.get(CANONICAL_STATION_TAGS.RECEPCION)
	const entrega = stationByTag.get(CANONICAL_STATION_TAGS.ENTREGA)

	if (recepcion) {
		extendedEquipment.push({
			id: nextId("EQP"),
			tag: CUSTODY_MANIFOLD_TAG,
			name: `Múltiple de custodia ${recepcion.name}`,
			type: EquipmentType.VALVE,
			criticality: Criticality.CRITICAL,
			isOperational: true,
			stationId: recepcion.id,
			operatingHours: 0,
		})
	}

	if (entrega) {
		// Deliberately locked out: guarantees a LOTO node state in every seed (MV-5)
		extendedEquipment.push({
			id: nextId("EQP"),
			tag: CANONICAL_LOCKED_PUMP_TAG,
			name: `Bomba de despacho ${entrega.name}`,
			type: EquipmentType.PUMP,
			criticality: Criticality.HIGH,
			isOperational: false,
			stationId: entrega.id,
			operatingHours: 3200,
		})
	}

	return { tanks: extendedTanks, equipment: extendedEquipment }
}

// ============================================================================
// STEP 5 — Shippers
// ============================================================================

function generateShippers(cfg: GeneratorConfig): Shipper[] {
	// The pool is the fixed list of fictional shippers; no RNG draws.
	return SHIPPER_NAMES.slice(0, cfg.shipperCount).map((name) => ({ id: nextId("SHP"), name }))
}

// ============================================================================
// STEP 6 — Movements (FK-ordered; maintains running tank levels)
// ============================================================================

function generateMovements(
	pipeline: Pipeline,
	stations: Station[],
	tanks: Tank[],
	shippers: Shipper[],
	cfg: GeneratorConfig,
	rng: Rng
): Movement[] {
	const movements: Movement[] = []

	// Build a mutable running stock map per tank
	const runningLevel = new Map<string, number>()
	for (const tank of tanks) {
		runningLevel.set(tank.id, tank.currentLevelM3)
	}

	const tanksByStation = new Map<string, Tank[]>()
	for (const tank of tanks) {
		const list = tanksByStation.get(tank.stationId) ?? []
		list.push(tank)
		tanksByStation.set(tank.stationId, list)
	}

	const stationsWithTanks = stations.filter((s) => (tanksByStation.get(s.id) ?? []).length > 0)
	if (stationsWithTanks.length < 2) {
		// Fallback: just use all stations as nodes
		stationsWithTanks.push(...stations)
	}

	// History window: the last historyDays days, ending on the reference date.
	const refDate = referenceInstant()
	const startDate = new Date(
		Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth(), refDate.getUTCDate())
	)
	startDate.setUTCDate(startDate.getUTCDate() - (cfg.historyDays - 1))

	// Generate at least 1 movement per day
	const movementsPerDay = 3 // 3 per day → 90 total for 30 days
	const totalMovements = cfg.historyDays * movementsPerDay

	for (let m = 0; m < totalMovements; m++) {
		const dayOffset = Math.floor(m / movementsPerDay)
		// Start by hour 15 at the latest so a movement (≤ 8 h) ends on the same day.
		const hourOffset = pickInt(rng, 0, 15)
		const startedAt = new Date(startDate)
		startedAt.setUTCDate(startedAt.getUTCDate() + dayOffset)
		startedAt.setUTCHours(hourOffset, 0, 0, 0)
		const endedAt = new Date(startedAt)
		endedAt.setUTCHours(endedAt.getUTCHours() + pickInt(rng, 2, 8))

		// Pick from and to stations
		const fromIdx = pickInt(rng, 0, stationsWithTanks.length - 1)
		let toIdx = pickInt(rng, 0, stationsWithTanks.length - 1)
		if (toIdx === fromIdx) toIdx = (fromIdx + 1) % stationsWithTanks.length

		const fromStation = stationsWithTanks[fromIdx]
		const toStation = stationsWithTanks[toIdx]

		const fromTanks = tanksByStation.get(fromStation.id) ?? []
		if (fromTanks.length === 0) continue

		const fromTank = pickOne(rng, fromTanks)
		const availableVolume = runningLevel.get(fromTank.id) ?? 0

		// Ensure we never exceed available stock (min 100 m³ to be meaningful)
		if (availableVolume < 100) continue

		const maxFlow = Math.min(availableVolume * 0.3, 1500)
		const flowRate = pickFloat(rng, 300, Math.max(300, maxFlow))
		const hours = pickFloat(rng, 2, 8)
		const vObs = flowRate * hours
		const temperature = fromTank.temperatureF
		const api = fromTank.apiGravity

		const volumeGsvM3 = toGsv(vObs, temperature)
		const volume15CM3 = toVolume15C(vObs, temperature)
		const volume60FM3 = toVolume60F(vObs, temperature)

		// Inject intentional ±0.2–0.3% mismatch on 10% of movements
		const isIntentionalMismatch = rng() < 0.1
		const mismatchFactor = isIntentionalMismatch ? 1 + pickFloat(rng, -0.003, 0.003) : 1

		// Update running level
		runningLevel.set(fromTank.id, availableVolume - vObs * mismatchFactor)

		const toTankList = tanksByStation.get(toStation.id) ?? []
		if (toTankList.length > 0) {
			const toTank = pickOne(rng, toTankList)
			const toLevel = runningLevel.get(toTank.id) ?? 0
			runningLevel.set(toTank.id, toLevel + vObs)
		}

		movements.push({
			id: nextId("MOV"),
			type: pickOne(rng, [MovementType.PIPELINE, MovementType.TRANSFER, MovementType.RECEPTION]),
			fromNodeId: fromStation.id,
			toNodeId: toStation.id,
			shipperId: rng() > 0.2 ? pickOne(rng, shippers).id : undefined,
			volumeGsvM3: Math.max(0.01, volumeGsvM3),
			volume15CM3: Math.max(0.01, volume15CM3),
			volume60FM3: Math.max(0.01, volume60FM3),
			temperatureF: temperature,
			apiGravity: api,
			startedAt: startedAt.toISOString(),
			endedAt: endedAt.toISOString(),
		})
	}

	return movements
}

// ============================================================================
// STEP 7 — Volume Targets
// ============================================================================

/** Offset for the closed-months rng stream (keeps the main stream unchanged). */
const CLOSED_MONTHS_SEED_OFFSET = 0x5eed

function generateVolumeTargets(
	movements: Movement[],
	shippers: Shipper[],
	cfg: GeneratorConfig,
	rng: Rng
): VolumeTarget[] {
	const targets: VolumeTarget[] = []
	// Monthly periods: at least the historyDays range, extended to the full
	// report window so the report pages get 12 months of series (MV-4)
	const monthsBack = Math.max(cfg.reportMonths, Math.ceil(cfg.historyDays / 30))
	// Closed months before the movement history have no movements to sum, so
	// their actual volume is drawn on the reference month's scale. Those draws
	// use a separate stream so the main rng sequence (and every entity
	// generated after this step) stays exactly as before.
	const closedRng = createRng((cfg.seed ?? 0) + CLOSED_MONTHS_SEED_OFFSET)
	let referenceReal = 0
	const referenceShare = new Map<string, number>()

	for (let m = 0; m < monthsBack; m++) {
		const period = periodBack(m)

		// Total target
		const realMovements = movements.filter((mv) => mv.startedAt.startsWith(period))
		const movementReal = realMovements.reduce((sum, mv) => sum + mv.volumeGsvM3, 0)
		const shipperMovementReal = new Map(
			shippers.map((shipper) => [
				shipper.id,
				realMovements
					.filter((mv) => mv.shipperId === shipper.id)
					.reduce((sum, mv) => sum + mv.volumeGsvM3, 0),
			])
		)
		if (m === 0 && movementReal > 0) {
			referenceReal = movementReal
			for (const [shipperId, volume] of shipperMovementReal) {
				referenceShare.set(shipperId, volume / movementReal)
			}
		}

		let realM3 = movementReal
		let programM3: number
		if (movementReal > 0) {
			programM3 = movementReal * pickFloat(rng, 0.95, 1.05)
		} else if (referenceReal > 0) {
			programM3 = referenceReal * pickFloat(rng, 0.9, 1.1)
			realM3 = programM3 * pickFloat(closedRng, 0.94, 1.04)
		} else {
			programM3 = pickFloat(rng, 50000, 150000)
		}
		const budgetM3 = programM3 * pickFloat(rng, 0.9, 1.1)

		targets.push({
			id: nextId("VTG"),
			period,
			budgetM3: Math.round(budgetM3),
			programM3: Math.round(programM3),
			realM3: realM3 > 0 ? Math.round(realM3) : undefined,
		})

		// Closed months without movements split the total by the reference
		// month's shipper shares (with a little noise), normalized to the total.
		const syntheticSplit = movementReal === 0 && realM3 > 0
		const weights = shippers.map(
			(shipper) => (referenceShare.get(shipper.id) ?? 0) * pickFloat(closedRng, 0.9, 1.1)
		)
		const weightSum = weights.reduce((sum, w) => sum + w, 0)

		// Per-shipper targets
		shippers.forEach((shipper, index) => {
			const shipperReal = syntheticSplit
				? weightSum > 0
					? (realM3 * weights[index]) / weightSum
					: 0
				: (shipperMovementReal.get(shipper.id) ?? 0)
			const shipperProgram =
				shipperReal > 0 ? shipperReal * pickFloat(rng, 0.95, 1.05) : pickFloat(rng, 10000, 40000)
			targets.push({
				id: nextId("VTG"),
				period,
				shipperId: shipper.id,
				budgetM3: Math.round(shipperProgram * pickFloat(rng, 0.9, 1.1)),
				programM3: Math.round(shipperProgram),
				realM3: shipperReal > 0 ? Math.round(shipperReal) : undefined,
			})
		})
	}

	return targets
}

// ============================================================================
// STEP 7b — Custody differences (MV-1/MV-4)
// ============================================================================

/**
 * Generate the monthly Recepción↔Entrega custody difference series per shipper,
 * covering cfg.reportMonths months ending at the reference month.
 * Origin volumes are plausible monthly shipper volumes; the destination
 * differs by a small transit fraction (−0.4% … +0.15%).
 */
function generateCustodyDifferences(
	shippers: Shipper[],
	cfg: GeneratorConfig,
	rng: Rng
): CustodyDifference[] {
	const records: CustodyDifference[] = []

	for (let m = cfg.reportMonths - 1; m >= 0; m--) {
		const period = periodBack(m)

		for (const shipper of shippers) {
			const originVolM3 = Math.round(pickFloat(rng, 20000, 60000))
			const destVolM3 = Math.round(originVolM3 * (1 + pickFloat(rng, -0.004, 0.0015)) * 100) / 100
			records.push(
				makeCustodyDifference({
					id: nextId("CDF"),
					period,
					shipperId: shipper.id,
					originVolM3,
					destVolM3,
				})
			)
		}
	}

	return records
}

// ============================================================================
// STEP 8 — Maintenance Plans + Tasks
// ============================================================================

const CALENDAR_FREQUENCIES: MaintenanceFrequency[] = [
	MaintenanceFrequency.MONTHLY,
	MaintenanceFrequency.QUARTERLY,
	MaintenanceFrequency.BIANNUAL,
	MaintenanceFrequency.ANNUAL,
]

function todayString(): string {
	return GENERATOR_REFERENCE_DATE
}

function offsetDate(base: string, days: number): string {
	const d = new Date(base + "T00:00:00Z")
	d.setUTCDate(d.getUTCDate() + days)
	return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`
}

function generateMaintenancePlans(
	equipment: Equipment[],
	rng: Rng
): { plans: MaintenancePlan[]; tasks: MaintenanceTask[] } {
	const plans: MaintenancePlan[] = []
	const allTasks: MaintenanceTask[] = []
	const today = todayString()

	// Generate plans for rotating equipment types
	const rotatingTypes = new Set<EquipmentType>([
		EquipmentType.PUMP,
		EquipmentType.AGITATOR,
		EquipmentType.MOTOR,
	])

	for (const equip of equipment) {
		if (!rotatingTypes.has(equip.type)) continue
		if (rng() > 0.8) continue // 80% of rotating equipment gets a plan

		const planId = nextId("PLN")
		const tasks: MaintenanceTask[] = []

		// Generate 1–3 tasks per plan
		const taskCount = pickInt(rng, 1, 3)
		for (let t = 0; t < taskCount; t++) {
			const useHours = rng() > 0.6 // 40% are BY_HOURS
			const taskId = nextId("TSK")

			let nextDueDate: string
			let intervalHours: number | undefined
			let nextDueAtHours: number | undefined
			let frequency: MaintenanceFrequency

			if (useHours) {
				frequency = MaintenanceFrequency.BY_HOURS
				intervalHours = equip.type === EquipmentType.PUMP ? 2000 : 1500
				const lastInterventionHours = Math.max(
					0,
					equip.operatingHours - pickInt(rng, 100, intervalHours)
				)
				nextDueAtHours = lastInterventionHours + intervalHours
				// Derive a rough calendar date based on hours remaining
				const hoursRemaining = nextDueAtHours - equip.operatingHours
				// Spread to yield ~15% OVERDUE, 25% UPCOMING, 60% OK
				const daysOffset =
					hoursRemaining > 0 ? Math.round(hoursRemaining / 12) : pickInt(rng, -60, -1)
				nextDueDate = offsetDate(today, daysOffset)
			} else {
				frequency = pickOne(rng, CALENDAR_FREQUENCIES)
				// Target status mix: 15% OVERDUE, 25% UPCOMING (≤7 days), 60% OK.
				// The due date is drawn directly for the bucket; deriving it from a
				// "last executed" offset made every quarterly/annual task land in the
				// future, so the demo never showed overdue work.
				const roll = rng()
				if (roll < 0.15) {
					nextDueDate = offsetDate(today, -pickInt(rng, 2, 25)) // OVERDUE, inside July 2026
				} else if (roll < 0.4) {
					nextDueDate = offsetDate(today, pickInt(rng, 1, 7)) // UPCOMING
				} else {
					// OK: next cycle after a recent execution
					const lastExecuted = offsetDate(today, -pickInt(rng, 1, 20))
					nextDueDate = nextDueDateByCalendar(lastExecuted, frequency)
				}
			}

			const task: MaintenanceTask = {
				id: taskId,
				planId,
				name: `${equip.name} — Mantenimiento ${t + 1}`,
				type: MaintenanceType.PREVENTIVE,
				frequency,
				intervalHours,
				nextDueDate,
				nextDueAtHours,
			}
			tasks.push(task)
			allTasks.push(task)
		}

		const plan: MaintenancePlan = {
			id: planId,
			name: `Plan Preventivo — ${equip.name}`,
			description: `Plan de mantenimiento preventivo para ${equip.tag}`,
			isActive: true,
			equipmentId: equip.id,
			tasks,
		}
		plans.push(plan)
	}

	return { plans, tasks: allTasks }
}

// ============================================================================
// STEP 9 — Work Orders
// ============================================================================

function generateWorkOrders(
	tasks: MaintenanceTask[],
	plans: MaintenancePlan[],
	equipment: Equipment[],
	stations: Station[],
	rng: Rng
): WorkOrder[] {
	const workOrders: WorkOrder[] = []
	const today = todayString()
	const equipById = new Map(equipment.map((e) => [e.id, e]))
	// Build map from planId -> plan.equipmentId for task → plan → equipment resolution
	const planEquipmentId = new Map<string, string | undefined>(
		plans.map((p) => [p.id, p.equipmentId])
	)
	// Build map from taskId -> planId
	const taskPlanId = new Map<string, string>(tasks.map((t) => [t.id, t.planId]))

	// Work-order counter per station code
	const otCounters = new Map<string, number>()

	function makeOtNumber(stationId: string): string {
		const station = stations.find((s) => s.id === stationId)
		const abbr = station ? stationCode(station) : "GEN"
		const count = (otCounters.get(abbr) ?? 0) + 1
		otCounters.set(abbr, count)
		return `OT-${abbr}-${String(count).padStart(4, "0")}`
	}

	// Create WOs from tasks (preventive) — about 50% of tasks become WOs
	for (const task of tasks) {
		if (rng() > 0.5) continue
		// Resolve equipment via task → plan → plan.equipmentId chain
		const planId = taskPlanId.get(task.id)
		const resolvedEquipId = planId ? planEquipmentId.get(planId) : undefined
		const resolvedEquip = resolvedEquipId ? equipById.get(resolvedEquipId) : undefined
		// Fall back to random equipment only when the chain cannot resolve
		// (e.g. plan has no equipmentId), to guarantee a valid FK reference
		const targetEquip = resolvedEquip ?? equipment[pickInt(rng, 0, equipment.length - 1)]
		const stationId = targetEquip.stationId
		const statusRoll = rng()
		let status: string
		let progress: number

		if (statusRoll < 0.3) {
			status = WorkOrderStatus.COMPLETED
			progress = 100
		} else if (statusRoll < 0.6) {
			status = WorkOrderStatus.IN_PROGRESS
			progress = pickInt(rng, 10, 90)
		} else if (statusRoll < 0.8) {
			status = WorkOrderStatus.PLANNED
			progress = 0
		} else {
			status = WorkOrderStatus.ON_HOLD
			progress = pickInt(rng, 0, 50)
		}

		workOrders.push({
			id: nextId("WO"),
			otNumber: makeOtNumber(stationId),
			type: MaintenanceType.PREVENTIVE,
			status: status as WorkOrder["status"],
			priority: pickOne(rng, Object.values(WorkOrderPriority)),
			progress,
			description: `Mantenimiento preventivo — ${task.name}`,
			equipmentId: targetEquip.id,
			stationId,
			taskId: task.id,
			programDate: offsetDate(today, pickInt(rng, -30, 30)),
			estimatedHours: pickFloat(rng, 2, 16),
			startedAt:
				status !== WorkOrderStatus.PLANNED ? offsetDate(today, -pickInt(rng, 1, 30)) : undefined,
			endedAt:
				status === WorkOrderStatus.COMPLETED ? offsetDate(today, -pickInt(rng, 1, 20)) : undefined,
		})
	}

	// Add corrective WOs for non-operational equipment
	for (const equip of equipment) {
		if (equip.isOperational) continue
		const stationId = equip.stationId
		workOrders.push({
			id: nextId("WO"),
			otNumber: makeOtNumber(stationId),
			type: MaintenanceType.CORRECTIVE,
			status: WorkOrderStatus.IN_PROGRESS,
			priority: WorkOrderPriority.URGENT,
			progress: pickInt(rng, 10, 80),
			description: `Reparación correctiva — ${equip.name}`,
			equipmentId: equip.id,
			stationId,
			programDate: offsetDate(today, -pickInt(rng, 1, 10)),
			estimatedHours: pickFloat(rng, 4, 24),
			startedAt: offsetDate(today, -pickInt(rng, 1, 5)),
		})
	}

	// Canonical overdue permit work order on the custody manifold (MV-5):
	// guarantees a PERMIT node state at Recepción in every seed.
	const manifold = equipment.find((e) => e.tag === CUSTODY_MANIFOLD_TAG)
	if (manifold) {
		workOrders.push({
			id: nextId("WO"),
			otNumber: makeOtNumber(manifold.stationId),
			type: MaintenanceType.PREVENTIVE,
			status: WorkOrderStatus.PLANNED,
			priority: WorkOrderPriority.HIGH,
			progress: 0,
			description: "Permiso de trabajo — prueba de hermeticidad del múltiple de custodia",
			equipmentId: manifold.id,
			stationId: manifold.stationId,
			programDate: offsetDate(today, -5),
			estimatedHours: 6,
		})
	}

	return keepOverdueWorkWhereItMatters(workOrders, equipment, today)
}

/** Statuses of a work order that is still open. */
const OPEN_WORK_ORDER_STATUSES: readonly string[] = [
	WorkOrderStatus.PLANNED,
	WorkOrderStatus.IN_PROGRESS,
	WorkOrderStatus.ON_HOLD,
]

/**
 * An alert has to mean something: a line where every station shows a warning
 * teaches the operator to ignore them. Overdue open work stays only at the
 * stations that already have equipment out of service; everywhere else the
 * open orders are programmed for the coming days. Together with the single
 * cathodic alert, that leaves two stations with a warning. No RNG is drawn, so
 * every other value of the dataset stays as it was.
 */
function keepOverdueWorkWhereItMatters(
	workOrders: WorkOrder[],
	equipment: Equipment[],
	today: string
): WorkOrder[] {
	const stationsWithLockedEquipment = new Set(
		equipment.filter((item) => !item.isOperational).map((item) => item.stationId)
	)
	return workOrders.map((order, index) => {
		const overdueOpen =
			OPEN_WORK_ORDER_STATUSES.includes(order.status) && order.programDate < today
		if (!overdueOpen || !order.stationId || stationsWithLockedEquipment.has(order.stationId)) {
			return order
		}
		return { ...order, programDate: offsetDate(today, 2 + (index % 9)) }
	})
}

// ============================================================================
// STEP 10 — Cathodic Readings
// ============================================================================

function generateCathodicReadings(
	pipeline: Pipeline,
	stations: Station[],
	rng: Rng
): CathodicReading[] {
	const readings: CathodicReading[] = []
	const today = referenceInstant()

	for (const segment of pipeline.segments) {
		// Generate 3–6 distinct km positions per segment
		const positionCount = pickInt(rng, 3, 6)
		const segLen = segment.toKm - segment.fromKm

		for (let i = 0; i < positionCount; i++) {
			const km = segment.fromKm + (segLen * i) / (positionCount - 1)
			const roundedKm = Math.round(km * 10) / 10

			const nearestStation = stations.reduce((best, s) =>
				Math.abs(s.km - km) < Math.abs(best.km - km) ? s : best
			)

			// Draw base potential for this position — same band scheme as before
			// (preserves band-distribution intent; first rng() draw per position is unchanged)
			const roll = rng()
			let pBase: number
			if (roll < 0.05) {
				// CRITICAL: underprotected (above -0.750)
				pBase = pickFloat(rng, -0.74, -0.3)
			} else if (roll < 0.2) {
				// WARNING: marginal or overprotected
				if (rng() > 0.5) {
					pBase = pickFloat(rng, -0.849, -0.751)
				} else {
					pBase = pickFloat(rng, -1.5, -1.201)
				}
			} else {
				// OK: well protected
				pBase = pickFloat(rng, -1.199, -0.851)
			}

			// Draw how many readings this position will have (6–12)
			const seriesLen = pickInt(rng, 6, 12)

			// Emit seriesLen readings spread over ~seriesLen*5 days ending near GENERATOR_REFERENCE_DATE.
			// takenAt walks backward: most-recent reading is near today, older ones farther back.
			const totalDays = seriesLen * 5
			for (let j = 0; j < seriesLen; j++) {
				// j=0 → oldest (furthest back), j=seriesLen-1 → most recent
				const daysAgo = Math.round((totalDays * (seriesLen - 1 - j)) / (seriesLen - 1))
				const takenAt = new Date(today)
				takenAt.setUTCDate(takenAt.getUTCDate() - daysAgo)

				// Each reading gets a small jitter around the base potential
				const jitter = pickFloat(rng, -0.03, 0.03)
				const potentialV = Math.round((pBase + jitter) * 1000) / 1000
				const level = evaluatePotential(potentialV)

				readings.push({
					id: nextId("CAT"),
					segmentId: segment.id,
					stationId: nearestStation.id,
					km: roundedKm,
					potentialV,
					takenAt: takenAt.toISOString(),
					level,
				})
			}
		}
	}

	// Inject a deterministic degrading series (RNG-free) to guarantee ≥1 group
	// returns detectDegradationTrend === true.
	// The series has 8 readings: the first 5 are flat-ish, the last 3 are
	// strictly increasing (less negative) so detectDegradationTrend returns true.
	const firstSegment = pipeline.segments[0]
	const baseKm = Math.round((firstSegment.toKm + 0.1) * 10) / 10
	const nearestStation = stations[0]

	// 8-reading series: first 5 stable around -0.93, last 3 strictly increasing
	const degradingPotentials = [-0.93, -0.93, -0.93, -0.93, -0.93, -0.9, -0.87, -0.84]
	const seriesStart = new Date(today)
	seriesStart.setUTCDate(seriesStart.getUTCDate() - (degradingPotentials.length - 1) * 5)

	for (let i = 0; i < degradingPotentials.length; i++) {
		const potentialV = degradingPotentials[i]
		const takenAt = new Date(seriesStart)
		takenAt.setUTCDate(takenAt.getUTCDate() + i * 5)
		readings.push({
			id: nextId("CAT"),
			segmentId: firstSegment.id,
			stationId: nearestStation?.id,
			km: baseKm,
			potentialV,
			takenAt: takenAt.toISOString(),
			level: evaluatePotential(potentialV),
		})
	}

	return readings
}

// ============================================================================
// STEP 11 — Telemetry
// ============================================================================

function generateTelemetry(
	tanks: Tank[],
	pipeline: Pipeline,
	equipment: Equipment[],
	cfg: GeneratorConfig,
	rng: Rng
): TelemetryPoint[] {
	const points: TelemetryPoint[] = []
	const now = referenceInstant()

	// Tank level telemetry — one point per tank per day (subsampled for performance)
	const daysToGenerate = Math.min(cfg.historyDays, 7) // keep JSON size reasonable
	for (const tank of tanks) {
		for (let d = 0; d < daysToGenerate; d++) {
			const ts = new Date(now)
			ts.setUTCDate(ts.getUTCDate() - d)
			ts.setUTCHours(pickInt(rng, 0, 23), 0, 0, 0)
			const noiseLevel = tank.currentLevelM3 * pickFloat(rng, 0.98, 1.02)
			points.push({
				id: nextId("TEL"),
				metric: TelemetryMetric.LEVEL,
				sourceId: tank.id,
				value: Math.round(noiseLevel),
				unit: "mm",
				timestamp: ts.toISOString(),
			})
		}
	}

	// Pressure telemetry per segment
	for (const segment of pipeline.segments) {
		const daysP = Math.min(cfg.historyDays, 3)
		for (let d = 0; d < daysP; d++) {
			const ts = new Date(now)
			ts.setUTCDate(ts.getUTCDate() - d)
			points.push({
				id: nextId("TEL"),
				metric: TelemetryMetric.PRESSURE,
				sourceId: segment.id,
				value: Math.round(pickFloat(rng, 20, 40) * 10) / 10,
				unit: "kg/cm²",
				timestamp: ts.toISOString(),
			})
		}
	}

	// Flow rate telemetry per pump equipment
	const pumps = equipment.filter((e) => e.type === EquipmentType.PUMP)
	for (const pump of pumps.slice(0, 10)) {
		// Limit to avoid huge JSON
		const ts = new Date(now)
		points.push({
			id: nextId("TEL"),
			metric: TelemetryMetric.FLOW_RATE,
			sourceId: pump.id,
			value: Math.round(pickFloat(rng, 300, 1500)),
			unit: "m³/h",
			timestamp: ts.toISOString(),
		})
	}

	return points
}

// ============================================================================
// STEP 12 — Identity: operators, workstation, shift roster, shift log (MV-3)
// ============================================================================

/** The fixed 5-person control-room crew (deterministic, no RNG draws). */
const OPERATOR_ROSTER: readonly { name: string; initials: string }[] = [
	{ name: "María Soto", initials: "MS" },
	{ name: "Juan Pérez", initials: "JP" },
	{ name: "Carla Muñoz", initials: "CM" },
	{ name: "Diego Herrera", initials: "DH" },
	{ name: "Ana Riquelme", initials: "AR" },
]

/**
 * Generate the identity seed: the 5-operator crew, the permanent control-room
 * workstation, the shift roster declared at shift start, and a couple of
 * structured shift log entries so the capture UI has data (MV-4).
 */
function generateIdentity(stations: Station[]): {
	operators: Operator[]
	workstations: Workstation[]
	shiftRosters: ShiftRoster[]
	shiftLogEntries: ShiftLogEntry[]
} {
	const operators: Operator[] = OPERATOR_ROSTER.map((op) => ({ id: nextId("OPR"), ...op }))
	const workstation: Workstation = { id: nextId("WST"), label: "SALA-CONTROL-PC1" }

	const roster: ShiftRoster = {
		id: nextId("ROS"),
		workstationId: workstation.id,
		operatorIds: operators.map((o) => o.id),
		startedAt: `${GENERATOR_REFERENCE_DATE}T08:00:00.000Z`,
	}

	const recepcion = stations.find((s) => s.tag === CANONICAL_STATION_TAGS.RECEPCION)
	const shiftLogEntries: ShiftLogEntry[] = [
		{
			id: nextId("SLE"),
			timestamp: `${GENERATOR_REFERENCE_DATE}T08:05:00.000Z`,
			type: "HANDOVER",
			description: "Recepción de turno sin novedades. Dotación completa declarada.",
			authorId: operators[0].id,
			workstationId: workstation.id,
		},
		{
			id: nextId("SLE"),
			timestamp: `${GENERATOR_REFERENCE_DATE}T10:30:00.000Z`,
			type: "OPERATION",
			description: "Alineación de múltiple para despacho desde TK-R101.",
			stationId: recepcion?.id,
			authorId: operators[1].id,
			workstationId: workstation.id,
		},
	]

	return { operators, workstations: [workstation], shiftRosters: [roster], shiftLogEntries }
}

// ============================================================================
// STEP 13 — Report-only entities: stoppages, emissions, closing comments (MV-4)
// ============================================================================

const STOPPAGE_CAUSES = [
	"Mantenimiento programado de bombas",
	"Corte de energía en estación intermedia",
	"Mal tiempo en terminal marítimo",
	"Falla en bomba de refuerzo",
	"Inspección de integridad en línea",
] as const

const EMISSION_SOURCES: Record<EmissionScope, readonly string[]> = {
	[EmissionScope.SCOPE_1]: ["Combustión de bombas", "Generadores de respaldo"],
	[EmissionScope.SCOPE_2]: ["Electricidad comprada"],
	[EmissionScope.SCOPE_3]: ["Transporte contratado", "Servicios logísticos de terceros"],
}

/** Monthly CO₂e ranges (tons) per scope. */
const EMISSION_RANGES: Record<EmissionScope, { min: number; max: number }> = {
	[EmissionScope.SCOPE_1]: { min: 800, max: 1500 },
	[EmissionScope.SCOPE_2]: { min: 200, max: 500 },
	[EmissionScope.SCOPE_3]: { min: 50, max: 150 },
}

const CLOSING_AREAS = ["Operaciones", "Mantenimiento", "Integridad", "Medio Ambiente"] as const

const CLOSING_COMMENT_SUBJECTS = [
	"inspección interna de la línea de 16 pulgadas: revisión de hallazgos y priorización de intervenciones completada.",
	"taller volumétrico Recepción–Entrega: criterios de conversión y conciliación validados con las partes.",
	"instalación del rectificador de Portezuelo: puesta en servicio verificada y parámetros iniciales registrados.",
	"estudio de protección catódica PK0–204: campaña de potenciales y plan de seguimiento emitidos.",
	"programa de mantenimiento de bombeo: disponibilidad revisada y ventanas de intervención coordinadas.",
	"balance de despacho en Terminal Costa: documentación de transferencia y trazabilidad de cargadores conciliadas.",
] as const

/** Split a rounded monthly scope total into display-safe per-source shares. */
function splitEmissionSources(total: number, sourceCount: number, rng: Rng): number[] {
	const shares: number[] = []
	let residual = total

	for (let sourceIndex = 0; sourceIndex < sourceCount - 1; sourceIndex++) {
		const share = Math.round(residual * pickFloat(rng, 0.35, 0.65) * 10) / 10
		shares.push(share)
		residual = Math.round((residual - share) * 10) / 10
	}

	// The final source absorbs the display-rounded residual, preserving the scope total.
	shares.push(residual)
	return shares
}

/**
 * Generate the report-only series over cfg.reportMonths months:
 * pipeline stoppages (with OPERADOR/CARGADOR/AMBOS responsibility), GHG emission
 * entries per scope, and closing comments per area.
 */
function generateReportEntities(
	cfg: GeneratorConfig,
	rng: Rng,
	operators: Operator[]
): {
	pipelineStoppages: PipelineStoppage[]
	emissionEntries: EmissionEntry[]
	closingComments: ClosingComment[]
} {
	const pipelineStoppages: PipelineStoppage[] = []
	const emissionEntries: EmissionEntry[] = []
	const closingComments: ClosingComment[] = []

	for (let m = cfg.reportMonths - 1; m >= 0; m--) {
		const period = periodBack(m)

		// 0–2 stoppages per month
		const stoppageCount = pickInt(rng, 0, 2)
		for (let s = 0; s < stoppageCount; s++) {
			const day = String(pickInt(rng, 1, 28)).padStart(2, "0")
			const hour = String(pickInt(rng, 0, 23)).padStart(2, "0")
			pipelineStoppages.push({
				id: nextId("STP"),
				period,
				startedAt: `${period}-${day}T${hour}:00:00.000Z`,
				durationHours: Math.round(pickFloat(rng, 0.5, 24) * 10) / 10,
				responsible: pickOne(rng, Object.values(StoppageResponsible)),
				cause: pickOne(rng, STOPPAGE_CAUSES),
			})
		}

		for (const scope of Object.values(EmissionScope)) {
			const range = EMISSION_RANGES[scope]
			const total = Math.round(pickFloat(rng, range.min, range.max) * 10) / 10
			const sources = EMISSION_SOURCES[scope]
			const shares = splitEmissionSources(total, sources.length, rng)
			for (const [sourceIndex, source] of sources.entries()) {
				emissionEntries.push({
					id: nextId("EMI"),
					period,
					scope,
					tonsCo2e: shares[sourceIndex],
					source,
				})
			}
		}

		for (const [areaIndex, area] of CLOSING_AREAS.entries()) {
			const subjectIndex =
				((cfg.reportMonths - 1 - m) * CLOSING_AREAS.length + areaIndex) %
				CLOSING_COMMENT_SUBJECTS.length
			closingComments.push({
				id: nextId("CLC"),
				period,
				area,
				comment: `Cierre ${period} — ${area}: ${CLOSING_COMMENT_SUBJECTS[subjectIndex]}`,
				authorId: operators.length > 0 ? pickOne(rng, operators).id : undefined,
			})
		}
	}

	// Guarantee at least one stoppage for the report pages
	if (pipelineStoppages.length === 0) {
		const period = periodBack(0)
		pipelineStoppages.push({
			id: nextId("STP"),
			period,
			startedAt: `${period}-05T06:00:00.000Z`,
			durationHours: 4,
			responsible: StoppageResponsible.AMBOS,
			cause: STOPPAGE_CAUSES[0],
		})
	}

	return { pipelineStoppages, emissionEntries, closingComments }
}

// ============================================================================
// MAIN: generateWorld
// ============================================================================

/**
 * Generate a complete PipelineWorld deterministically.
 * Given the same seed, returns structurally identical output.
 *
 * @param config - Optional partial config; merged with DEFAULT_CONFIG. seed controls PRNG.
 * @returns A fully coherent PipelineWorld satisfying all DATA_GENERATOR_SPEC.md §4 rules.
 */
export function generateWorld(config?: Partial<GeneratorConfig>): PipelineWorld {
	resetIdCounter()

	const cfg: GeneratorConfig = { ...DEFAULT_CONFIG, ...config }
	const seed = cfg.seed ?? 0
	const rng = createRng(seed)

	// Run FK-ordered steps
	const pipeline = generatePipeline(cfg)
	const stations = generateStations(pipeline.id)
	const baseTanks = generateTanks(stations, cfg, rng)
	const baseEquipment = generateEquipment(stations, cfg, rng)
	const { tanks, equipment } = applyCanonicalTopology(stations, baseTanks, baseEquipment)
	const shippers = generateShippers(cfg)
	const movements = generateMovements(pipeline, stations, tanks, shippers, cfg, rng)
	const volumeTargets = generateVolumeTargets(movements, shippers, cfg, rng)
	const custodyDifferences = generateCustodyDifferences(shippers, cfg, rng)
	const { plans: maintenancePlans, tasks } = generateMaintenancePlans(equipment, rng)
	const workOrders = generateWorkOrders(tasks, maintenancePlans, equipment, stations, rng)
	const cathodicReadings = generateCathodicReadings(pipeline, stations, rng)
	const telemetry = generateTelemetry(tanks, pipeline, equipment, cfg, rng)
	const { operators, workstations, shiftRosters, shiftLogEntries } = generateIdentity(stations)
	const { pipelineStoppages, emissionEntries, closingComments } = generateReportEntities(
		cfg,
		rng,
		operators
	)

	return {
		pipeline,
		stations,
		tanks,
		shippers,
		equipment,
		movements,
		volumeTargets,
		custodyDifferences,
		maintenancePlans,
		workOrders,
		cathodicReadings,
		telemetry,
		operators,
		workstations,
		shiftRosters,
		shiftLogEntries,
		pipelineStoppages,
		emissionEntries,
		closingComments,
	}
}
