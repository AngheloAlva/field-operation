/**
 * Tests for generateWorld pipeline.
 * Written first (TDD RED) before implementation exists.
 * Covers REQ-011 (determinism) and REQ-012 (coherence rules).
 */
import { describe, it, expect } from "vitest"
import { generateWorld, GENERATOR_REFERENCE_DATE } from "./generate"
import { DEFAULT_CONFIG } from "./config"
import seedJson from "./seed.json"
import { detectDegradationTrend, evaluatePotential } from "@/ops/lib/integrity/thresholds"
import { DEMO_TODAY } from "@/lib/seed/random"
import { CORRIDOR, OPERATOR } from "@/lib/seed/corridor"
import {
	CANONICAL_FACILITIES,
	CANONICAL_STATIONS,
	CANONICAL_STATION_TAGS,
	CANONICAL_TANKS,
	CANONICAL_LOCKED_PUMP_TAG,
	CUSTODY_MANIFOLD_TAG,
} from "./canonical"
import { computeCustodyDiff } from "@/ops/lib/volumetrics/custody"
import { resolveNodeStatus, NodeStatus } from "@/ops/lib/domain/nodeStatus"
import { EmissionScope, StoppageResponsible, EquipmentType } from "@/ops/lib/domain"

// ---------------------------------------------------------------------------
// REQ-011-A: Same seed produces same world
// ---------------------------------------------------------------------------
describe("generateWorld — determinism", () => {
	it("S-011-A: same seed produces deeply equal worlds", () => {
		const world1 = generateWorld({ seed: 42 })
		const world2 = generateWorld({ seed: 42 })
		// Compare JSON serialization for deep equality check
		expect(JSON.stringify(world1)).toBe(JSON.stringify(world2))
	})

	it("S-011-B: different seeds produce different worlds (station names differ)", () => {
		const world1 = generateWorld({ seed: 1 })
		const world2 = generateWorld({ seed: 2 })
		// At minimum, station names or tank levels differ
		const differ =
			JSON.stringify(world1.stations.map((s) => s.name)) !==
				JSON.stringify(world2.stations.map((s) => s.name)) ||
			JSON.stringify(world1.tanks.map((t) => t.currentLevelM3)) !==
				JSON.stringify(world2.tanks.map((t) => t.currentLevelM3))
		expect(differ).toBe(true)
	})

	it("S-011-C: no-arg call returns a complete world (all 11 entity collections present)", () => {
		const world = generateWorld()
		expect(world.pipeline).toBeDefined()
		expect(world.pipeline.segments.length).toBeGreaterThanOrEqual(1)
		// The five stations on the KP axis plus the facilities inside Terminal Costa (MV-2)
		expect(world.stations.length).toBe(CANONICAL_STATIONS.length + CANONICAL_FACILITIES.length)
		expect(world.tanks.length).toBeGreaterThanOrEqual(CANONICAL_TANKS.length)
		expect(world.shippers.length).toBe(DEFAULT_CONFIG.shipperCount)
		expect(world.equipment.length).toBeGreaterThanOrEqual(
			CANONICAL_STATIONS.length * DEFAULT_CONFIG.equipmentPerStation.min
		)
		expect(world.movements.length).toBeGreaterThanOrEqual(DEFAULT_CONFIG.historyDays)
		expect(world.volumeTargets.length).toBeGreaterThan(0)
		expect(world.maintenancePlans.length).toBeGreaterThan(0)
		expect(world.workOrders.length).toBeGreaterThan(0)
		expect(world.cathodicReadings.length).toBeGreaterThan(0)
		expect(world.telemetry.length).toBeGreaterThan(0)
	})
})

// ---------------------------------------------------------------------------
// REQ-012: Coherence rules
// ---------------------------------------------------------------------------
describe("generateWorld — coherence rules", () => {
	// Run once; re-use across all coherence tests
	const world = generateWorld({ seed: 100 })

	it("top-level stations are ordered by km (strictly increasing)", () => {
		const topLevel = world.stations.filter((s) => !s.parentId)
		for (let i = 0; i < topLevel.length - 1; i++) {
			expect(topLevel[i].km).toBeLessThan(topLevel[i + 1].km)
		}
	})

	it("facilities inside a station share their parent's km", () => {
		const facilities = world.stations.filter((s) => s.parentId)
		expect(facilities.length).toBe(CANONICAL_FACILITIES.length)
		for (const facility of facilities) {
			const parent = world.stations.find((s) => s.id === facility.parentId)
			expect(parent, `parent of ${facility.tag}`).toBeDefined()
			expect(facility.km).toBe(parent!.km)
		}
	})

	it("all station km values are within [0, totalLengthKm]", () => {
		const totalKm = world.pipeline.totalLengthKm
		for (const station of world.stations) {
			expect(station.km).toBeGreaterThanOrEqual(0)
			expect(station.km).toBeLessThanOrEqual(totalKm)
		}
	})

	it("all tank currentLevelM3 is between 20% and 90% of capacity", () => {
		for (const tank of world.tanks) {
			expect(tank.currentLevelM3).toBeGreaterThanOrEqual(tank.capacityM3 * 0.2 - 0.01)
			expect(tank.currentLevelM3).toBeLessThanOrEqual(tank.capacityM3 * 0.9 + 0.01)
		}
	})

	it("all movement volumes are positive", () => {
		for (const movement of world.movements) {
			expect(movement.volumeGsvM3).toBeGreaterThan(0)
			expect(movement.volume15CM3).toBeGreaterThan(0)
			expect(movement.volume60FM3).toBeGreaterThan(0)
		}
	})

	it("cathodic reading level matches evaluatePotential(potentialV)", async () => {
		const { evaluatePotential } = await import("@/ops/lib/integrity/thresholds")
		for (const reading of world.cathodicReadings) {
			const expected = evaluatePotential(reading.potentialV)
			expect(reading.level).toBe(expected)
		}
	})

	it("WorkOrder progress is coherent with status", async () => {
		const { WorkOrderStatus } = await import("@/ops/lib/domain")
		for (const wo of world.workOrders) {
			if (wo.status === WorkOrderStatus.COMPLETED) {
				expect(wo.progress).toBe(100)
			} else if (wo.status === WorkOrderStatus.PLANNED) {
				expect(wo.progress).toBe(0)
			} else if (wo.status === WorkOrderStatus.IN_PROGRESS) {
				expect(wo.progress).toBeGreaterThan(0)
				expect(wo.progress).toBeLessThan(100)
			}
		}
	})

	it("OT number format matches /^OT-[A-Z]+-\\d{4}$/", () => {
		const otPattern = /^OT-[A-Z]+-\d{4}$/
		for (const wo of world.workOrders) {
			expect(wo.otNumber).toMatch(otPattern)
		}
	})

	it("FK integrity: all tank stationIds reference existing stations", () => {
		const stationIds = new Set(world.stations.map((s) => s.id))
		for (const tank of world.tanks) {
			expect(stationIds.has(tank.stationId)).toBe(true)
		}
	})

	it("FK integrity: all equipment stationIds reference existing stations", () => {
		const stationIds = new Set(world.stations.map((s) => s.id))
		for (const equip of world.equipment) {
			expect(stationIds.has(equip.stationId)).toBe(true)
		}
	})

	it("FK integrity: all cathodic reading segmentIds reference existing segments", () => {
		const segmentIds = new Set(world.pipeline.segments.map((s) => s.id))
		for (const reading of world.cathodicReadings) {
			expect(segmentIds.has(reading.segmentId)).toBe(true)
		}
	})

	it("heightMm is coherent with currentLevelM3 (computed via gauge factor)", () => {
		// heightMm should be approximately round(currentLevelM3 / gaugeFactor)
		// We verify indirectly: heightMm > 0 for any tank with positive level
		for (const tank of world.tanks) {
			if (tank.currentLevelM3 > 0) {
				expect(tank.heightMm).toBeGreaterThan(0)
			}
		}
	})

	it("pipeline has at least one segment", () => {
		expect(world.pipeline.segments.length).toBeGreaterThanOrEqual(1)
	})

	it("pipeline segments cover the full length", () => {
		const last = world.pipeline.segments[world.pipeline.segments.length - 1]
		expect(last.toKm).toBeCloseTo(world.pipeline.totalLengthKm, 0)
	})

	it("each station has a pipelineId matching the pipeline", () => {
		for (const station of world.stations) {
			expect(station.pipelineId).toBe(world.pipeline.id)
		}
	})
})

// ---------------------------------------------------------------------------
// Minimum entity counts (REQ-011-C)
// ---------------------------------------------------------------------------
describe("generateWorld — minimum entity counts", () => {
	const world = generateWorld()

	it("has at least 10 tanks total", () => {
		expect(world.tanks.length).toBeGreaterThanOrEqual(10)
	})

	it("has at least 30 equipment total", () => {
		expect(world.equipment.length).toBeGreaterThanOrEqual(30)
	})

	it("has 4 shippers", () => {
		expect(world.shippers.length).toBe(4)
	})

	it("has at least 30 movements (≥1 per history day)", () => {
		expect(world.movements.length).toBeGreaterThanOrEqual(30)
	})

	it("has at least 1 cathodic reading per segment", () => {
		expect(world.cathodicReadings.length).toBeGreaterThanOrEqual(world.pipeline.segments.length)
	})

	it("has telemetry points", () => {
		expect(world.telemetry.length).toBeGreaterThan(0)
	})
})

// ---------------------------------------------------------------------------
// REQ-WO-TRACEABILITY: WorkOrder equipmentId traces back to plan's equipmentId
// ---------------------------------------------------------------------------
describe("generateWorld — WorkOrder equipment traceability", () => {
	const world = generateWorld({ seed: 100 })

	it("every WO with a taskId has equipmentId matching the parent plan's equipmentId", () => {
		// Build a map from taskId -> plan.equipmentId
		const taskToPlanEquipment = new Map<string, string>()
		for (const plan of world.maintenancePlans) {
			if (!plan.equipmentId) continue
			for (const task of plan.tasks) {
				taskToPlanEquipment.set(task.id, plan.equipmentId)
			}
		}

		for (const wo of world.workOrders) {
			if (!wo.taskId) continue
			const expectedEquipId = taskToPlanEquipment.get(wo.taskId)
			if (expectedEquipId === undefined) continue // task not from a plan with equipment
			expect(wo.equipmentId).toBe(expectedEquipId)
		}
	})
})

// ---------------------------------------------------------------------------
// SR-301: Seed enrichment — cathodic readings per point (6–12 per km:segmentId)
// ---------------------------------------------------------------------------
describe("generateWorld — SR-301 cathodic reading enrichment", () => {
	const world = generateWorld({ seed: 2026 })

	it("S-301-A: every km:segmentId group has between 6 and 12 readings", () => {
		// Group by km:segmentId composite key
		const groups = new Map<string, number>()
		for (const r of world.cathodicReadings) {
			const key = `${r.km}:${r.segmentId}`
			groups.set(key, (groups.get(key) ?? 0) + 1)
		}
		expect(groups.size).toBeGreaterThan(0)
		for (const [key, count] of groups) {
			expect(count, `group ${key} has ${count} readings`).toBeGreaterThanOrEqual(6)
			expect(count, `group ${key} has ${count} readings`).toBeLessThanOrEqual(12)
		}
	})

	it("S-301-B: at least 1 km:segmentId group returns detectDegradationTrend === true", () => {
		// Group readings by composite key
		const groups = new Map<string, typeof world.cathodicReadings>()
		for (const r of world.cathodicReadings) {
			const key = `${r.km}:${r.segmentId}`
			const existing = groups.get(key) ?? []
			existing.push(r)
			groups.set(key, existing)
		}
		let foundDegrading = false
		for (const readings of groups.values()) {
			if (detectDegradationTrend(readings)) {
				foundDegrading = true
				break
			}
		}
		expect(foundDegrading).toBe(true)
	})

	it("S-301-C: same seed produces identical cathodicReadings (determinism)", () => {
		const world2 = generateWorld({ seed: 2026 })
		expect(JSON.stringify(world.cathodicReadings)).toBe(JSON.stringify(world2.cathodicReadings))
	})

	it("S-301-D-level: every reading level === evaluatePotential(potentialV)", () => {
		for (const r of world.cathodicReadings) {
			expect(r.level, `reading ${r.id} level mismatch`).toBe(evaluatePotential(r.potentialV))
		}
	})

	it("S-301-E: a point with exactly 2 readings gets trend NEUTRAL from buildReadingTableRows", async () => {
		const { buildReadingTableRows, TrendFlag } = await import("@/ops/lib/integrity/selectors")
		const { AlertLevel } = await import("@/ops/lib/domain")
		const twoReadingWorld = {
			pipeline: { id: "PL-0001", name: "T", diameterInches: 16, totalLengthKm: 204, segments: [] },
			stations: [],
			tanks: [],
			shippers: [],
			equipment: [],
			movements: [],
			volumeTargets: [],
			maintenancePlans: [],
			workOrders: [],
			telemetry: [],
			cathodicReadings: [
				{
					id: "r1",
					segmentId: "SEG-0002",
					km: 1,
					potentialV: -0.9,
					takenAt: "2026-01-01T00:00:00Z",
					level: AlertLevel.OK,
					stationId: undefined,
				},
				{
					id: "r2",
					segmentId: "SEG-0002",
					km: 1,
					potentialV: -0.87,
					takenAt: "2026-01-02T00:00:00Z",
					level: AlertLevel.OK,
					stationId: undefined,
				},
			],
		}
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const rows = buildReadingTableRows(twoReadingWorld as any)
		expect(rows).toHaveLength(1)
		expect(rows[0].trend).toBe(TrendFlag.NEUTRAL)
	})
})

// ---------------------------------------------------------------------------
// MV-2: Canonical hero topology
// ---------------------------------------------------------------------------
describe("generateWorld — canonical hero topology (MV-2)", () => {
	const world = generateWorld({ seed: 7 })

	it("contains every canonical station tag with the expected kind", () => {
		for (const spec of [...CANONICAL_STATIONS, ...CANONICAL_FACILITIES]) {
			const station = world.stations.find((s) => s.tag === spec.tag)
			expect(station, `canonical station ${spec.tag} missing`).toBeDefined()
			expect(station!.kind).toBe(spec.kind)
			expect(station!.name).toBe(spec.name)
		}
	})

	it("contains every canonical custody tank at its canonical station with the right basis", () => {
		for (const spec of CANONICAL_TANKS) {
			const tank = world.tanks.find((t) => t.tag === spec.tag)
			expect(tank, `canonical tank ${spec.tag} missing`).toBeDefined()
			expect(tank!.volumeBasis).toBe(spec.volumeBasis)
			const station = world.stations.find((s) => s.id === tank!.stationId)
			expect(station?.tag).toBe(spec.stationTag)
		}
	})

	it("contains the custody manifold valve at Recepción", () => {
		const valve = world.equipment.find((e) => e.tag === CUSTODY_MANIFOLD_TAG)
		expect(valve).toBeDefined()
		expect(valve!.type).toBe(EquipmentType.VALVE)
		const station = world.stations.find((s) => s.id === valve!.stationId)
		expect(station?.tag).toBe(CANONICAL_STATION_TAGS.RECEPCION)
	})

	it("keeps tank tags unique", () => {
		const tags = world.tanks.map((t) => t.tag)
		expect(new Set(tags).size).toBe(tags.length)
	})
})

// ---------------------------------------------------------------------------
// MV-3/MV-4: Identity seed — operators, workstation, shift roster
// ---------------------------------------------------------------------------
describe("generateWorld — identity seed (MV-3/MV-4)", () => {
	const world = generateWorld({ seed: 7 })

	it("has a 5-operator crew with names and initials", () => {
		expect(world.operators).toHaveLength(5)
		for (const operator of world.operators) {
			expect(operator.name.length).toBeGreaterThan(0)
			expect(operator.initials.length).toBeGreaterThanOrEqual(2)
		}
	})

	it("has the SALA-CONTROL-PC1 workstation", () => {
		expect(world.workstations.length).toBeGreaterThanOrEqual(1)
		expect(world.workstations.some((w) => w.label === "SALA-CONTROL-PC1")).toBe(true)
	})

	it("has an active shift roster covering the full crew on the workstation", () => {
		expect(world.shiftRosters).toHaveLength(1)
		const roster = world.shiftRosters[0]
		expect(world.workstations.some((w) => w.id === roster.workstationId)).toBe(true)
		const operatorIds = new Set(world.operators.map((o) => o.id))
		expect(roster.operatorIds.length).toBe(5)
		for (const id of roster.operatorIds) {
			expect(operatorIds.has(id)).toBe(true)
		}
	})

	it("seeds structured shift log entries authored by crew members", () => {
		expect(world.shiftLogEntries.length).toBeGreaterThanOrEqual(1)
		const operatorIds = new Set(world.operators.map((o) => o.id))
		const workstationIds = new Set(world.workstations.map((w) => w.id))
		for (const entry of world.shiftLogEntries) {
			expect(entry.authorId !== undefined && operatorIds.has(entry.authorId)).toBe(true)
			expect(workstationIds.has(entry.workstationId)).toBe(true)
		}
	})
})

// ---------------------------------------------------------------------------
// MV-4: Report series — 12 months of targets, custody, and report entities
// ---------------------------------------------------------------------------
describe("generateWorld — report series (MV-4)", () => {
	const world = generateWorld({ seed: 7 })

	it("volume targets cover 12 distinct monthly periods", () => {
		const periods = new Set(world.volumeTargets.map((t) => t.period))
		expect(periods.size).toBeGreaterThanOrEqual(12)
	})

	it("every closed month has an actual volume on the reference month's scale", () => {
		const totals = world.volumeTargets.filter((t) => t.shipperId === undefined)
		const reference = totals.reduce((latest, t) => (t.period > latest.period ? t : latest))
		expect(reference.realM3).toBeGreaterThan(0)
		for (const target of world.volumeTargets) {
			expect(target.realM3, `${target.period} ${target.shipperId ?? "total"}`).toBeGreaterThan(0)
		}
		for (const total of totals) {
			const ratio = total.realM3! / reference.realM3!
			expect(ratio, total.period).toBeGreaterThan(0.8)
			expect(ratio, total.period).toBeLessThan(1.2)
			// The reference month sums real movements (some carry no shipper);
			// the drawn closed months split their total across the shippers.
			if (total.period === reference.period) continue
			const shipperSum = world.volumeTargets
				.filter((t) => t.period === total.period && t.shipperId !== undefined)
				.reduce((sum, t) => sum + t.realM3!, 0)
			expect(Math.abs(shipperSum - total.realM3!), total.period).toBeLessThanOrEqual(
				world.shippers.length
			)
		}
	})

	it("custody differences cover 12 months for every shipper", () => {
		const periods = new Set(world.custodyDifferences.map((c) => c.period))
		expect(periods.size).toBe(12)
		for (const shipper of world.shippers) {
			const shipperRecords = world.custodyDifferences.filter((c) => c.shipperId === shipper.id)
			expect(shipperRecords, `shipper ${shipper.id} custody series`).toHaveLength(12)
		}
	})

	it("custody diff fields are consistent with computeCustodyDiff", () => {
		for (const record of world.custodyDifferences) {
			const expected = computeCustodyDiff(record.originVolM3, record.destVolM3)
			expect(record.diffM3).toBeCloseTo(expected.diffM3, 6)
			expect(record.diffPct).toBeCloseTo(expected.diffPct, 6)
		}
	})

	it("emits pipeline stoppages with valid responsible values", () => {
		expect(world.pipelineStoppages.length).toBeGreaterThan(0)
		const validResponsible = new Set<string>(Object.values(StoppageResponsible))
		for (const stoppage of world.pipelineStoppages) {
			expect(validResponsible.has(stoppage.responsible)).toBe(true)
			expect(stoppage.durationHours).toBeGreaterThan(0)
		}
	})

	it("emits emission entries for all three scopes in each of 12 months", () => {
		const periods = new Set(world.emissionEntries.map((e) => e.period))
		expect(periods.size).toBe(12)
		for (const period of periods) {
			const scopes = new Set(
				world.emissionEntries.filter((e) => e.period === period).map((e) => e.scope)
			)
			expect(scopes.size).toBe(Object.values(EmissionScope).length)
		}
	})

	it("emits closing comments per area for each of 12 months", () => {
		const periods = new Set(world.closingComments.map((c) => c.period))
		expect(periods.size).toBe(12)
		for (const comment of world.closingComments) {
			expect(comment.area.length).toBeGreaterThan(0)
			expect(comment.comment.length).toBeGreaterThan(0)
		}
	})
})

// ---------------------------------------------------------------------------
// MV-27/MV-28: credible closing comments and emissions by source
// ---------------------------------------------------------------------------
describe("generateWorld — closing comments and emissions by source (MV-27/MV-28)", () => {
	const world = generateWorld({ seed: 7 })

	it("rotates credible operational closing subjects deterministically", () => {
		const comments = world.closingComments.map((comment) => comment.comment)
		for (const subject of [
			"inspección interna de la línea de 16 pulgadas",
			"taller volumétrico Recepción–Entrega",
			"instalación del rectificador de Portezuelo",
			"estudio de protección catódica PK0–204",
		]) {
			expect(comments.some((comment) => comment.includes(subject))).toBe(true)
		}
		const subjects = comments.map((comment) => comment.slice(comment.indexOf(": ") + 2))
		expect(new Set(subjects).size).toBeGreaterThanOrEqual(5)
	})

	it("allocates five realistic emissions sources per month that reconcile by scope", () => {
		const periods = new Set(world.emissionEntries.map((entry) => entry.period))
		for (const period of periods) {
			const entries = world.emissionEntries.filter((entry) => entry.period === period)
			expect(entries).toHaveLength(5)
			expect(entries.some((entry) => entry.source === "Combustión de bombas")).toBe(true)
			expect(entries.some((entry) => entry.source === "Electricidad comprada")).toBe(true)
			expect(entries.some((entry) => entry.source === "Transporte contratado")).toBe(true)

			for (const scope of Object.values(EmissionScope)) {
				const shares = entries.filter((entry) => entry.scope === scope)
				expect(shares.length).toBeGreaterThan(0)
				expect(shares.every((entry) => Number.isInteger(entry.tonsCo2e * 10))).toBe(true)
				const roundedScopeTotal =
					Math.round(shares.reduce((total, entry) => total + entry.tonsCo2e, 0) * 10) / 10
				expect(shares.reduce((total, entry) => total + entry.tonsCo2e, 0)).toBeCloseTo(
					roundedScopeTotal,
					10
				)
			}
			expect(entries.filter((entry) => entry.scope === EmissionScope.SCOPE_1)).toHaveLength(2)
			expect(entries.filter((entry) => entry.scope === EmissionScope.SCOPE_3)).toHaveLength(2)
		}
	})
})

// ---------------------------------------------------------------------------
// MV-5: Seeded non-OK node states
// ---------------------------------------------------------------------------
describe("generateWorld — seeded non-OK node states (MV-5)", () => {
	const world = generateWorld({ ...DEFAULT_CONFIG, seed: 2026 })

	it("Terminal Costa hosts the deliberately locked-out pump", () => {
		const pump = world.equipment.find((e) => e.tag === CANONICAL_LOCKED_PUMP_TAG)
		expect(pump).toBeDefined()
		expect(pump!.isOperational).toBe(false)
		const station = world.stations.find((s) => s.id === pump!.stationId)
		expect(station?.tag).toBe(CANONICAL_STATION_TAGS.ENTREGA)
	})

	it("Terminal Costa resolves to a non-OK status (LOTO or ALERT)", () => {
		const station = world.stations.find((s) => s.tag === CANONICAL_STATION_TAGS.ENTREGA)
		const status = resolveNodeStatus(world, station!.id, GENERATOR_REFERENCE_DATE)
		expect([NodeStatus.LOTO, NodeStatus.ALERT]).toContain(status)
	})

	it("leaves only two stations with a warning, so an alert means something", () => {
		const flagged = world.stations
			.filter((station) => !station.parentId)
			.map((station) => ({
				tag: station.tag,
				status: resolveNodeStatus(world, station.id, GENERATOR_REFERENCE_DATE),
			}))
			.filter((entry) => entry.status !== NodeStatus.OK)
		expect(flagged).toEqual([
			{ tag: "EB-PORTEZUELO", status: NodeStatus.ALERT },
			{ tag: CANONICAL_STATION_TAGS.ENTREGA, status: NodeStatus.LOTO },
		])
	})

	it("keeps overdue open work only where equipment is already out of service", () => {
		const lockedStations = new Set(
			world.equipment.filter((item) => !item.isOperational).map((item) => item.stationId)
		)
		const overdueOpen = world.workOrders.filter(
			(order) =>
				["PLANNED", "IN_PROGRESS", "ON_HOLD"].includes(order.status) &&
				order.programDate < GENERATOR_REFERENCE_DATE
		)
		expect(overdueOpen.length).toBeGreaterThan(0)
		expect(overdueOpen.every((order) => lockedStations.has(order.stationId!))).toBe(true)
	})
})

// ---------------------------------------------------------------------------
// Corridor re-cast: stations, custody tags and the 30-day history window
// ---------------------------------------------------------------------------
describe("generateWorld — corridor re-cast", () => {
	const world = generateWorld({ ...DEFAULT_CONFIG, seed: 2026 })

	it("has five stations at the corridor KPs, named after the corridor places", () => {
		const topLevel = world.stations.filter((s) => !s.parentId)
		expect(topLevel.map((s) => s.km)).toEqual([0, 34, 78, 131, 204])
		for (const station of topLevel) {
			const spec = CANONICAL_STATIONS.find((c) => c.tag === station.tag)
			const place = CORRIDOR.find((p) => p.name === spec?.corridorName)
			expect(place, `corridor place for ${station.tag}`).toBeDefined()
			expect(station.km).toBe(place!.kp)
			expect(station.name).toContain(place!.name)
		}
	})

	it("measures custody at Recepción (REC-PASOALTO) and Entrega (ENT-TERMCOSTA)", () => {
		const recepcion = world.stations.find((s) => s.tag === "REC-PASOALTO")
		const entrega = world.stations.find((s) => s.tag === "ENT-TERMCOSTA")
		expect(recepcion?.km).toBe(0)
		expect(entrega?.km).toBe(204)
		const basisAt = (stationId: string) =>
			world.tanks
				.filter((t) => t.stationId === stationId && t.volumeBasis)
				.map((t) => t.volumeBasis)
		expect(new Set(basisAt(recepcion!.id))).toEqual(new Set(["15C"]))
		expect(new Set(basisAt(entrega!.id))).toEqual(new Set(["60F"]))
	})

	it("names the line after the operator and takes its length from the corridor", () => {
		expect(world.pipeline.name).toBe(OPERATOR.line)
		expect(world.pipeline.totalLengthKm).toBe(204)
		expect(world.pipeline.totalLengthKm).toBe(CORRIDOR[CORRIDOR.length - 1].kp)
	})

	it("uses the demo date as reference and has no recorded event after it", () => {
		expect(GENERATOR_REFERENCE_DATE).toBe(DEMO_TODAY)
		const endOfDay = `${DEMO_TODAY}T23:59:59.999Z`
		const recorded: string[] = [
			...world.movements.flatMap((m) => [m.startedAt, m.endedAt ?? m.startedAt]),
			...world.telemetry.map((t) => t.timestamp),
			...world.cathodicReadings.map((r) => r.takenAt),
			...world.shiftRosters.map((r) => r.startedAt),
			...world.shiftLogEntries.map((e) => e.timestamp),
			...world.pipelineStoppages.map((p) => p.startedAt),
			...world.workOrders.flatMap((w) => [w.startedAt, w.endedAt].filter((d): d is string => !!d)),
		]
		expect(recorded.length).toBeGreaterThan(0)
		for (const date of recorded) {
			// ISO strings and "YYYY-MM-DD" both compare lexicographically.
			expect(date <= endOfDay, `${date} is after ${DEMO_TODAY}`).toBe(true)
		}
		const lastMovementDay = world.movements
			.map((m) => m.startedAt.slice(0, 10))
			.sort()
			.at(-1)
		expect(lastMovementDay).toBe(DEMO_TODAY)
	})

	it("covers a 30-day movement window", () => {
		const days = new Set(world.movements.map((m) => m.startedAt.slice(0, 10)))
		expect(days.size).toBeGreaterThanOrEqual(DEFAULT_CONFIG.historyDays - 2)
	})

	it("derives equipment tags and work-order numbers from station codes", () => {
		for (const equip of world.equipment) {
			expect(equip.tag).toMatch(/^[A-Z]+-[A-Z]+(-\d{2})?$|^MOV-CUSTODIA$/)
		}
		for (const wo of world.workOrders) {
			expect(wo.otNumber).toMatch(/^OT-(PASOALTO|PORTEZUELO|VEGACENTRAL|RIOCLARO|TERMCOSTA)-\d{4}$/)
		}
	})

	it("uses fictional shippers and crude grades only", () => {
		expect(world.shippers.map((s) => s.name)).toEqual([
			"Cargador Norte S.A.",
			"Petróleos del Valle SpA",
			"Energía Cordillera SpA",
			"Hidrocarburos Litre Ltda.",
		])
		const grades = new Set([
			"Crudo Liviano Cordillera",
			"Mezcla Costa",
			"Crudo Pesado Valle",
			"Condensado Paso Alto",
		])
		for (const tank of world.tanks) expect(grades.has(tank.product)).toBe(true)
	})

	it("uses the Spanish stoppage responsibilities", () => {
		expect(Object.values(StoppageResponsible)).toEqual(["OPERADOR", "CARGADOR", "AMBOS"])
	})
})

// ---------------------------------------------------------------------------
// REQ-SEED-STALENESS: committed seed.json matches generateWorld with FIXED_SEED
// ---------------------------------------------------------------------------
describe("generateWorld — seed.json staleness guard", () => {
	it("seed.json matches generateWorld({ ...DEFAULT_CONFIG, seed: 2026 })", () => {
		const generated = generateWorld({ ...DEFAULT_CONFIG, seed: 2026 })
		expect(JSON.stringify(generated)).toBe(JSON.stringify(seedJson))
	})
})

describe("generateWorld — maintenance story around DEMO_TODAY", () => {
	const world = seedJson as unknown as ReturnType<typeof generateWorld>

	it("names generated equipment after its type and the station's place name", () => {
		const nameByType: Record<string, RegExp> = {
			PUMP: /^Bomba/,
			AGITATOR: /^Agitador/,
			VALVE: /^Válvula/,
			RECTIFIER: /^Rectificador/,
			MOTOR: /^Motor/,
			TRANSFORMER: /^Transformador/,
		}
		const generated = world.equipment.filter((e) => /^[A-Z]+-[A-Z]+-\d{2}$/.test(e.tag))
		expect(generated.length).toBeGreaterThan(0)
		for (const e of generated) {
			const rule = nameByType[e.type]
			if (rule) expect(e.name, `${e.tag} (${e.type})`).toMatch(rule)
			expect(e.name, e.tag).not.toMatch(/Estación/)
		}
	})

	it("has overdue preventive tasks in July 2026 and tasks due within a week", () => {
		const tasks = world.maintenancePlans.flatMap((p) => p.tasks)
		const overdue = tasks.filter((t) => t.nextDueDate < DEMO_TODAY)
		const julyOverdue = overdue.filter((t) => t.nextDueDate.startsWith("2026-07"))
		const upcoming = tasks.filter(
			(t) => t.nextDueDate >= DEMO_TODAY && t.nextDueDate <= "2026-08-07"
		)
		expect(julyOverdue.length).toBeGreaterThan(0)
		expect(upcoming.length).toBeGreaterThan(0)
	})
})
