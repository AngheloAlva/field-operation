/**
 * Capture store (MV-9) — the write path of the demo.
 *
 * Responsibilities (PLAN_MEJORAS_VENTA §6):
 *   - Hold the capture session: the workstation and the roster declared for
 *     the current shift (declareRoster).
 *   - Commit operator captures (tank reading / movement / shift note):
 *     each commit runs MV-6 validation (blocks reject, warns pass flagged),
 *     attributes the record to the shift in course (workstation + declared
 *     roster, no individual author), stamps CaptureMeta (roster + workstation
 *     + timestamp), appends to the ledger, and APPLIES the effect to the
 *     in-memory world.
 *   - Amend committed records with ledger semantics (MV-8): a correction is
 *     a NEW record superseding the original, it requires a short reason, and
 *     the world is re-applied.
 *
 * World-propagation design (integration choice, documented):
 *   captureStore owns the write path, so it is the one store allowed to push
 *   into the world stores — a one-way dependency (captureStore → worldStore /
 *   simulationStore) with no cycles:
 *     1. It derives the next PipelineWorld immutably and publishes it through
 *        worldStore's existing loadWorld() action. Everything that reads the
 *        world (balance selectors, hero, reports) sees the commit at once.
 *     2. It nudges the LIVE tank levels through simulationStore's
 *        applyCapturedLevels() action so the running simulation reflects the
 *        capture immediately without a disruptive re-init.
 *   (maintenanceStore's "no cross-store imports" rule is scoped to SR-205's
 *   overrides slice; the capture store's entire purpose is propagation.)
 */

import { create } from "zustand"
import type {
	CaptureMeta,
	Equipment,
	Movement,
	PipelineWorld,
	ShiftLogEntry,
	ShiftRoster,
	Tank,
} from "@/ops/lib/domain"
import {
	validateHourlyControl,
	validateMovement,
	validatePumpRun,
	validateShiftNote,
	validateTankReading,
	hasBlockingIssue,
	CaptureIssueSeverity,
	CaptureIssueCode,
} from "@/ops/lib/capture/validate"
import type {
	CaptureIssue,
	MovementInput,
	PumpRunInput,
	ShiftNoteInput,
	TankReadingInput,
} from "@/ops/lib/capture/validate"
import { resolveShift, ShiftRejectionCode } from "@/ops/lib/capture/shift"
import {
	amendRecord as ledgerAmend,
	getAmendmentTrail,
	getEffectiveRecords,
	isSuperseded,
} from "@/ops/lib/capture/ledger"
import { toGsv, toVolume15C, toVolume60F } from "@/ops/lib/volumetrics/conversions"
import { useOpsStore } from "./worldStore"
import { useSimulationStore } from "./simulationStore"
import { demoNowIso, hourStartIso } from "@/ops/lib/clock"
import { levelMmToM3 } from "@/ops/lib/turno/hourly"
import type { HourlyControlInput } from "@/ops/lib/turno/hourly"
import { demoHourlyEntries, demoShiftRoster } from "@/ops/lib/turno/demoShift"

// ---------------------------------------------------------------------------
// Const objects + derived types (ADR-3)
// ---------------------------------------------------------------------------

/** Kind of a captured record in the ledger. */
export const CaptureRecordKind = {
	TANK_READING: "TANK_READING",
	MOVEMENT: "MOVEMENT",
	SHIFT_NOTE: "SHIFT_NOTE",
	PUMP_RUN: "PUMP_RUN",
	HOURLY_CONTROL: "HOURLY_CONTROL",
} as const
export type CaptureRecordKind = (typeof CaptureRecordKind)[keyof typeof CaptureRecordKind]

/** Outcome of a commit attempt. */
export const CommitStatus = {
	COMMITTED: "committed",
	BLOCKED: "blocked",
	REJECTED: "rejected",
} as const
export type CommitStatus = (typeof CommitStatus)[keyof typeof CommitStatus]

/** Why a commit was rejected (shift/session — validation issues use BLOCKED). */
export const CaptureRejectionCode = {
	...ShiftRejectionCode,
	NO_ACTIVE_SESSION: "NO_ACTIVE_SESSION",
	WORLD_NOT_LOADED: "WORLD_NOT_LOADED",
} as const
export type CaptureRejectionCode = (typeof CaptureRejectionCode)[keyof typeof CaptureRejectionCode]

// ---------------------------------------------------------------------------
// Record types (discriminated by kind)
// ---------------------------------------------------------------------------

interface CaptureRecordBase {
	id: string
	/** Non-blocking validation issues accepted at commit time (flagged warns). */
	warnings: CaptureIssue[]
	/** Provenance: shift roster + workstation + timestamp (+ amendment envelope). */
	captureMeta: CaptureMeta
}

export interface TankReadingRecord extends CaptureRecordBase {
	kind: typeof CaptureRecordKind.TANK_READING
	values: TankReadingInput
}

export interface MovementRecord extends CaptureRecordBase {
	kind: typeof CaptureRecordKind.MOVEMENT
	values: MovementInput
}

export interface ShiftNoteRecord extends CaptureRecordBase {
	kind: typeof CaptureRecordKind.SHIFT_NOTE
	values: ShiftNoteInput
}

export interface PumpRunRecord extends CaptureRecordBase {
	kind: typeof CaptureRecordKind.PUMP_RUN
	values: PumpRunInput
}

/** One row of the hourly control sheet. At most one is in force per hour. */
export interface HourlyControlRecord extends CaptureRecordBase {
	kind: typeof CaptureRecordKind.HOURLY_CONTROL
	values: HourlyControlInput
}

export type CaptureRecord =
	TankReadingRecord | MovementRecord | ShiftNoteRecord | PumpRunRecord | HourlyControlRecord

/** Values of any record kind. */
export type CaptureValues =
	TankReadingInput | MovementInput | ShiftNoteInput | PumpRunInput | HourlyControlInput

/** Values an amendment may change, depending on the record kind. */
export type AmendableValues = Partial<CaptureValues>

// ---------------------------------------------------------------------------
// Action results
// ---------------------------------------------------------------------------

/** How the last write went; the top bar shows it ("Guardando…" / "Guardado 18:02"). */
export const SaveState = { IDLE: "idle", SAVING: "saving", SAVED: "saved" } as const
export type SaveState = (typeof SaveState)[keyof typeof SaveState]

export type DeclareRosterResult = { ok: true; roster: ShiftRoster } | { ok: false; message: string }

export type CommitResult =
	| { status: typeof CommitStatus.COMMITTED; record: CaptureRecord; warnings: CaptureIssue[] }
	| { status: typeof CommitStatus.BLOCKED; issues: CaptureIssue[] }
	| { status: typeof CommitStatus.REJECTED; code: CaptureRejectionCode; message: string }

/** Per-commit options. enteredAt is injectable for deterministic tests. */
export interface CommitOptions {
	/** ISO 8601 timestamp — defaults to the current time. */
	enteredAt?: string
}

// ---------------------------------------------------------------------------
// Store types
// ---------------------------------------------------------------------------

interface CaptureSlice {
	/** Workstation of the current capture session (null until declareRoster). */
	workstationId: string | null
	/** Roster declared for the current shift (null until declareRoster). */
	activeRoster: ShiftRoster | null
	/** The capture ledger: every committed record, amendments included. */
	records: CaptureRecord[]
	/** Explicit propagation event consumed by hero/balance highlights (MV-24). */
	lastPropagation: CapturePropagation | null
	/** How the last write went; the top bar shows it. */
	saveState: SaveState
	/** ISO 8601 instant of the last completed save (null until the first one). */
	lastSavedAt: string | null
	// Internal sequence counters for deterministic IDs
	_recordSeq: number
	_rosterSeq: number
	_propagationSeq: number
}

export interface CapturePropagation {
	sequence: number
	recordId: string
	tankIds: string[]
	highlightBalance: boolean
	highlightCustody: boolean
}

export interface DeclareRosterInput {
	workstationId: string
	operatorIds: string[]
	/** ISO 8601 shift start — defaults to the current time. */
	startedAt?: string
}

interface CaptureActions {
	declareRoster: (input: DeclareRosterInput) => DeclareRosterResult
	commitTankReading: (input: TankReadingInput, opts?: CommitOptions) => CommitResult
	commitMovement: (input: MovementInput, opts?: CommitOptions) => CommitResult
	commitShiftNote: (input: ShiftNoteInput, opts?: CommitOptions) => CommitResult
	commitPumpRun: (input: PumpRunInput, opts?: CommitOptions) => CommitResult
	/** Save one row of the hourly control. A second save for the same hour must be an amendment. */
	commitHourlyControl: (input: HourlyControlInput, opts?: CommitOptions) => CommitResult
	/**
	 * Ledger amendment: creates a NEW record superseding recordId (MV-8).
	 * `reason` is mandatory: a correction always says why.
	 */
	amendRecord: (
		recordId: string,
		newValues: AmendableValues,
		reason: string,
		opts?: CommitOptions
	) => CommitResult
}

export type CaptureStore = CaptureSlice & CaptureActions

// ---------------------------------------------------------------------------
// Initial state
// ---------------------------------------------------------------------------

export const INITIAL_CAPTURE_SLICE: CaptureSlice = {
	workstationId: null,
	activeRoster: null,
	records: [],
	lastPropagation: null,
	saveState: SaveState.IDLE,
	lastSavedAt: null,
	_recordSeq: 1,
	_rosterSeq: 1,
	_propagationSeq: 1,
}

/**
 * What the capture session holds when the demo opens: the crew of the shift in
 * course is declared and the hourly control carries the rows entered since
 * 07:00. Derived from the world, so a reload restores it.
 */
export function demoCaptureSlice(world: PipelineWorld | null): Partial<CaptureSlice> {
	const roster = world ? demoShiftRoster(world) : null
	if (!world || !roster || !world.shiftRosters.some((existing) => existing.id === roster.id)) {
		return {}
	}
	const records: CaptureRecord[] = demoHourlyEntries(world).map((entry) => ({
		id: `HOR-${entry.values.hourIso.slice(11, 13)}00`,
		kind: CaptureRecordKind.HOURLY_CONTROL,
		values: entry.values,
		warnings: [],
		captureMeta: {
			rosterId: entry.rosterId,
			enteredAt: entry.enteredAt,
			workstationId: entry.workstationId,
		},
	}))
	return { workstationId: roster.workstationId, activeRoster: roster, records }
}

/** How long "Guardando…" stays up before it turns into "Guardado hh:mm". */
export const SAVE_FEEDBACK_MS = 450

// ---------------------------------------------------------------------------
// Pure world-application helpers (internal)
// ---------------------------------------------------------------------------

function padSeq(seq: number): string {
	return String(seq).padStart(4, "0")
}

/** Immutably set a tank's level (and optionally temperature) in a tank list. */
function withTankLevel(
	tanks: Tank[],
	tankId: string,
	levelM3: number,
	temperatureF?: number
): Tank[] {
	return tanks.map((tank) =>
		tank.id === tankId
			? { ...tank, currentLevelM3: levelM3, temperatureF: temperatureF ?? tank.temperatureF }
			: tank
	)
}

/**
 * Immutably apply a movement's volume delta to any tank endpoints.
 * direction +1 applies the movement; −1 reverts it (used by amendments).
 * Levels are clamped to [0, capacity].
 */
function withMovementDeltas(tanks: Tank[], input: MovementInput, direction: 1 | -1): Tank[] {
	return tanks.map((tank) => {
		let delta = 0
		if (tank.id === input.fromNodeId) delta -= input.volumeM3 * direction
		if (tank.id === input.toNodeId) delta += input.volumeM3 * direction
		if (delta === 0) return tank
		const level = Math.min(Math.max(tank.currentLevelM3 + delta, 0), tank.capacityM3)
		return { ...tank, currentLevelM3: level }
	})
}

/**
 * Immutably shift an equipment's accumulated operating hours (MV-19).
 * direction +1 applies the run; −1 reverts it (used by amendments).
 * Hours are clamped to ≥ 0.
 */
function withEquipmentHours(
	equipment: Equipment[],
	equipmentId: string,
	hoursRun: number,
	direction: 1 | -1
): Equipment[] {
	return equipment.map((item) =>
		item.id === equipmentId
			? { ...item, operatingHours: Math.max(0, item.operatingHours + hoursRun * direction) }
			: item
	)
}

/** Build the domain Movement for a committed movement capture. */
function buildMovement(
	world: PipelineWorld,
	id: string,
	input: MovementInput,
	captureMeta: CaptureMeta
): Movement {
	const temperatureF = input.temperatureF ?? 60
	const originTank = world.tanks.find((t) => t.id === input.fromNodeId)
	return {
		id,
		type: input.type,
		fromNodeId: input.fromNodeId,
		toNodeId: input.toNodeId,
		shipperId: input.shipperId,
		volumeGsvM3: toGsv(input.volumeM3, temperatureF),
		volume15CM3: toVolume15C(input.volumeM3, temperatureF),
		volume60FM3: toVolume60F(input.volumeM3, temperatureF),
		temperatureF,
		apiGravity: input.apiGravity ?? originTank?.apiGravity ?? 30,
		// Captured as an executed operation: visible to both the dispatch (salida)
		// and receipt (entrada) buckets of the hourly balance.
		startedAt: input.startedAt ?? input.at ?? captureMeta.enteredAt,
		endedAt: input.at ?? captureMeta.enteredAt,
		captureMeta,
	}
}

/** Build the domain ShiftLogEntry for a committed shift note. */
function buildShiftLogEntry(
	id: string,
	input: ShiftNoteInput,
	captureMeta: CaptureMeta
): ShiftLogEntry {
	return {
		id,
		timestamp: input.at ?? captureMeta.enteredAt,
		type: input.type,
		description: input.description,
		stationId: input.stationId,
		rosterId: captureMeta.rosterId,
		workstationId: captureMeta.workstationId,
	}
}

/** Timestamp stamped on captures made in the demo: the demo clock, never the real date. */
export function captureTimestamp(): string {
	return demoNowIso()
}

/** Push the next world + the touched live tank levels to the world stores. */
function propagate(nextWorld: PipelineWorld, touchedTankIds: string[]): void {
	useOpsStore.getState().loadWorld(nextWorld)
	if (touchedTankIds.length === 0) return
	const levels: Record<string, number> = {}
	for (const tankId of touchedTankIds) {
		const tank = nextWorld.tanks.find((t) => t.id === tankId)
		if (tank) levels[tankId] = tank.currentLevelM3
	}
	useSimulationStore.getState().applyCapturedLevels(levels)
}

function blockedIssue(code: CaptureIssueCode, message: string): CaptureIssue {
	return { severity: CaptureIssueSeverity.BLOCK, code, message }
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

/** Rows of the hourly control currently in force, oldest hour first. */
export function effectiveHourlyRows(records: CaptureRecord[]): HourlyControlRecord[] {
	return getEffectiveRecords(records)
		.filter(
			(record): record is HourlyControlRecord => record.kind === CaptureRecordKind.HOURLY_CONTROL
		)
		.sort((a, b) => Date.parse(a.values.hourIso) - Date.parse(b.values.hourIso))
}

export const useCaptureStore = create<CaptureStore>((set, get) => {
	/** "Guardando…" now, "Guardado hh:mm" a moment later. */
	function markSaving(): void {
		set({ saveState: SaveState.SAVING })
		setTimeout(() => {
			// A later reset (tests, a new session) must not be overwritten by a stale timer.
			if (get().saveState !== SaveState.SAVING) return
			set({ saveState: SaveState.SAVED, lastSavedAt: demoNowIso() })
		}, SAVE_FEEDBACK_MS)
	}

	/**
	 * Shared commit pipeline: session check → MV-6 validation → shift
	 * attribution → CaptureMeta stamp → ledger append → world application.
	 */
	function runCommit(
		kind: CaptureRecordKind,
		values: CaptureValues,
		opts: CommitOptions | undefined,
		supersedes?: { originalId: string; reason: string }
	): CommitResult {
		const world = useOpsStore.getState().world
		if (!world) {
			return {
				status: CommitStatus.REJECTED,
				code: CaptureRejectionCode.WORLD_NOT_LOADED,
				message: "Los datos del oleoducto aún no están disponibles.",
			}
		}

		const { workstationId } = get()
		if (!workstationId) {
			return {
				status: CommitStatus.REJECTED,
				code: CaptureRejectionCode.NO_ACTIVE_SESSION,
				message: "Declare la dotación del turno antes de registrar datos.",
			}
		}

		// For a movement or pump-run amendment, validate against the world WITHOUT
		// the original record's effect (it is being replaced, not stacked).
		const liveLevels = useSimulationStore.getState().tankLevels
		let baseWorld: PipelineWorld = {
			...world,
			tanks: world.tanks.map((tank) => {
				const liveLevelM3 = liveLevels[tank.id]
				return liveLevelM3 === undefined || liveLevelM3 === tank.currentLevelM3
					? tank
					: { ...tank, currentLevelM3: liveLevelM3 }
			}),
		}
		if (supersedes && kind === CaptureRecordKind.MOVEMENT) {
			const originalRecord = get().records.find((r) => r.id === supersedes.originalId)
			if (originalRecord?.kind === CaptureRecordKind.MOVEMENT) {
				baseWorld = {
					...world,
					tanks: withMovementDeltas(world.tanks, originalRecord.values, -1),
					movements: world.movements.filter((m) => m.id !== originalRecord.id),
				}
			}
		}
		if (supersedes && kind === CaptureRecordKind.PUMP_RUN) {
			const originalRecord = get().records.find((r) => r.id === supersedes.originalId)
			if (originalRecord?.kind === CaptureRecordKind.PUMP_RUN) {
				baseWorld = {
					...world,
					equipment: withEquipmentHours(
						world.equipment,
						originalRecord.values.equipmentId,
						originalRecord.values.hoursRun,
						-1
					),
				}
			}
		}

		// MV-6 — validation at entry
		let issues: CaptureIssue[]
		switch (kind) {
			case CaptureRecordKind.TANK_READING:
				issues = validateTankReading(
					baseWorld,
					values as TankReadingInput,
					liveLevels[(values as TankReadingInput).tankId]
				)
				break
			case CaptureRecordKind.MOVEMENT:
				issues = validateMovement(baseWorld, values as MovementInput, liveLevels)
				break
			case CaptureRecordKind.SHIFT_NOTE:
				issues = validateShiftNote(values as ShiftNoteInput)
				break
			case CaptureRecordKind.PUMP_RUN:
				issues = validatePumpRun(baseWorld, values as PumpRunInput)
				break
			case CaptureRecordKind.HOURLY_CONTROL: {
				const row = values as HourlyControlInput
				const hourMs = Date.parse(row.hourIso)
				const rows = effectiveHourlyRows(get().records).filter(
					(record) => record.id !== supersedes?.originalId
				)
				if (hourMs > Date.parse(hourStartIso(opts?.enteredAt ?? captureTimestamp()))) {
					issues = [
						blockedIssue(CaptureIssueCode.HOUR_NOT_STARTED, "Esa hora todavía no comienza."),
					]
					break
				}
				if (rows.some((record) => record.values.hourIso === row.hourIso)) {
					issues = [
						blockedIssue(
							CaptureIssueCode.HOUR_ALREADY_SAVED,
							"Esa hora ya está guardada. Para cambiarla, corríjala indicando el motivo."
						),
					]
					break
				}
				const previous = rows.filter((record) => Date.parse(record.values.hourIso) < hourMs).at(-1)
				issues = validateHourlyControl(baseWorld, row, previous?.values)
				break
			}
		}
		if (hasBlockingIssue(issues)) {
			return { status: CommitStatus.BLOCKED, issues }
		}
		const warnings = issues.filter((i) => i.severity === CaptureIssueSeverity.WARN)

		// The record belongs to the shift in course: workstation + declared roster.
		const resolution = resolveShift(world, workstationId)
		if (!resolution.ok) {
			return { status: CommitStatus.REJECTED, code: resolution.code, message: resolution.message }
		}
		const rosterId = resolution.roster.id

		// CaptureMeta stamp: roster + workstation + timestamp
		const enteredAt = opts?.enteredAt ?? captureTimestamp()
		const recordId = `CAP-${padSeq(get()._recordSeq)}`

		let record: CaptureRecord
		if (supersedes) {
			// MV-8 — ledger amendment: NEW record pointing at the superseded one
			const original = get().records.find((r) => r.id === supersedes.originalId)
			if (!original) {
				return {
					status: CommitStatus.BLOCKED,
					issues: [
						blockedIssue(
							CaptureIssueCode.RECORD_NOT_FOUND,
							`El registro "${supersedes.originalId}" no existe en el libro de capturas.`
						),
					],
				}
			}
			record = {
				...ledgerAmend(original, { values } as Partial<CaptureRecord>, {
					newRecordId: recordId,
					rosterId,
					workstationId,
					enteredAt,
					reason: supersedes.reason,
				}),
				warnings,
			} as CaptureRecord
		} else {
			record = {
				id: recordId,
				kind,
				values,
				warnings,
				captureMeta: { rosterId, enteredAt, workstationId },
			} as CaptureRecord
		}

		// Apply the effect to the in-memory world (immutably), then propagate.
		let nextWorld: PipelineWorld
		const touchedTankIds: string[] = []
		switch (record.kind) {
			case CaptureRecordKind.TANK_READING: {
				const reading = record.values
				const original = supersedes
					? get().records.find((candidate) => candidate.id === supersedes.originalId)
					: undefined
				const currentLevel = baseWorld.tanks.find(
					(tank) => tank.id === reading.tankId
				)?.currentLevelM3
				const levelM3 =
					original?.kind === CaptureRecordKind.TANK_READING &&
					original.values.tankId === reading.tankId &&
					currentLevel !== undefined
						? currentLevel + reading.levelM3 - original.values.levelM3
						: reading.levelM3
				nextWorld = {
					...baseWorld,
					tanks: withTankLevel(baseWorld.tanks, reading.tankId, levelM3, reading.temperatureF),
				}
				touchedTankIds.push(reading.tankId)
				break
			}
			case CaptureRecordKind.MOVEMENT: {
				const movement = buildMovement(baseWorld, record.id, record.values, record.captureMeta)
				nextWorld = {
					...baseWorld,
					tanks: withMovementDeltas(baseWorld.tanks, record.values, 1),
					movements: [...baseWorld.movements, movement],
				}
				touchedTankIds.push(record.values.fromNodeId, record.values.toNodeId)
				// An amendment also reverted the ORIGINAL endpoints — their levels
				// must reach the live simulation too (propagate skips non-tank ids).
				if (supersedes) {
					const originalRecord = get().records.find((r) => r.id === supersedes.originalId)
					if (originalRecord?.kind === CaptureRecordKind.MOVEMENT) {
						touchedTankIds.push(originalRecord.values.fromNodeId, originalRecord.values.toNodeId)
					}
				}
				break
			}
			case CaptureRecordKind.SHIFT_NOTE: {
				const supersededEntryId = supersedes?.originalId
				const entries = supersededEntryId
					? baseWorld.shiftLogEntries.filter((e) => e.id !== supersededEntryId)
					: baseWorld.shiftLogEntries
				nextWorld = {
					...baseWorld,
					shiftLogEntries: [
						...entries,
						buildShiftLogEntry(record.id, record.values, record.captureMeta),
					],
				}
				break
			}
			case CaptureRecordKind.PUMP_RUN: {
				// MV-19 — the hour that advances the maintenance plan: accumulated
				// operating hours move, so the BY_HOURS selectors reflect the capture
				// immediately. No tank is touched.
				const run = record.values
				nextWorld = {
					...baseWorld,
					equipment: withEquipmentHours(baseWorld.equipment, run.equipmentId, run.hoursRun, 1),
				}
				break
			}
			case CaptureRecordKind.HOURLY_CONTROL: {
				// The gauged level becomes the tank's stock only when the row is the
				// latest hour on the sheet (correcting an earlier hour rewrites
				// history, not the present) and the correction actually moved it.
				const row = record.values
				const laterRowExists = effectiveHourlyRows(get().records).some(
					(other) =>
						other.id !== supersedes?.originalId &&
						Date.parse(other.values.hourIso) > Date.parse(row.hourIso)
				)
				const corrected = supersedes
					? get().records.find((candidate) => candidate.id === supersedes.originalId)
					: undefined
				const levelUntouched =
					corrected?.kind === CaptureRecordKind.HOURLY_CONTROL &&
					corrected.values.tankId === row.tankId &&
					corrected.values.levelMm === row.levelMm
				const tank = baseWorld.tanks.find((candidate) => candidate.id === row.tankId)
				if (laterRowExists || levelUntouched || !tank) {
					nextWorld = baseWorld
					break
				}
				const levelM3 = Math.min(levelMmToM3(tank, row.levelMm), tank.capacityM3)
				nextWorld = {
					...baseWorld,
					tanks: withTankLevel(baseWorld.tanks, row.tankId, levelM3, row.temperatureF),
				}
				touchedTankIds.push(row.tankId)
				break
			}
		}

		propagate(nextWorld, touchedTankIds)
		const tankIds = [...new Set(touchedTankIds)].filter((tankId) =>
			nextWorld.tanks.some((tank) => tank.id === tankId)
		)
		set((state) => ({
			records: [...state.records, record],
			lastPropagation: {
				sequence: state._propagationSeq,
				recordId: record.id,
				tankIds,
				highlightBalance: true,
				highlightCustody: true,
			},
			_recordSeq: state._recordSeq + 1,
			_propagationSeq: state._propagationSeq + 1,
		}))
		markSaving()

		return { status: CommitStatus.COMMITTED, record, warnings }
	}

	return {
		...INITIAL_CAPTURE_SLICE,
		...demoCaptureSlice(useOpsStore.getState().world),

		// -------------------------------------------------------------------
		// declareRoster — the crew every record of the shift is attributed to
		// -------------------------------------------------------------------
		declareRoster: (input) => {
			const world = useOpsStore.getState().world
			if (!world) {
				return { ok: false, message: "Los datos del oleoducto aún no están disponibles." }
			}

			const workstation = world.workstations.find((w) => w.id === input.workstationId)
			if (!workstation) {
				return { ok: false, message: `La estación "${input.workstationId}" no está registrada.` }
			}

			if (input.operatorIds.length === 0) {
				return { ok: false, message: "Declare al menos un operador para el turno." }
			}

			const unknown = input.operatorIds.filter((id) => !world.operators.some((o) => o.id === id))
			if (unknown.length > 0) {
				return {
					ok: false,
					message: `Los siguientes operadores no existen en el registro de personal: ${unknown.join(", ")}.`,
				}
			}

			const roster: ShiftRoster = {
				id: `ROS-CAP-${padSeq(get()._rosterSeq)}`,
				workstationId: input.workstationId,
				operatorIds: [...input.operatorIds],
				startedAt: input.startedAt ?? captureTimestamp(),
			}

			// Publish into the world so shift attribution sees this roster as the
			// ACTIVE one for the workstation.
			useOpsStore.getState().loadWorld({
				...world,
				shiftRosters: [...world.shiftRosters, roster],
			})

			set((state) => ({
				workstationId: input.workstationId,
				activeRoster: roster,
				_rosterSeq: state._rosterSeq + 1,
			}))
			markSaving()

			return { ok: true, roster }
		},

		// -------------------------------------------------------------------
		// Commits
		// -------------------------------------------------------------------
		commitTankReading: (input, opts) => runCommit(CaptureRecordKind.TANK_READING, input, opts),

		commitMovement: (input, opts) => runCommit(CaptureRecordKind.MOVEMENT, input, opts),

		commitShiftNote: (input, opts) => runCommit(CaptureRecordKind.SHIFT_NOTE, input, opts),

		commitPumpRun: (input, opts) => runCommit(CaptureRecordKind.PUMP_RUN, input, opts),

		commitHourlyControl: (input, opts) => runCommit(CaptureRecordKind.HOURLY_CONTROL, input, opts),

		// -------------------------------------------------------------------
		// amendRecord — ledger semantics (MV-8): never overwrite
		// -------------------------------------------------------------------
		amendRecord: (recordId, newValues, reason, opts) => {
			const { records } = get()
			if (reason.trim().length === 0) {
				return {
					status: CommitStatus.BLOCKED,
					issues: [
						blockedIssue(
							CaptureIssueCode.AMEND_REASON_REQUIRED,
							"Indique el motivo de la corrección."
						),
					],
				}
			}
			const original = records.find((r) => r.id === recordId)
			if (!original) {
				return {
					status: CommitStatus.BLOCKED,
					issues: [
						blockedIssue(
							CaptureIssueCode.RECORD_NOT_FOUND,
							`El registro "${recordId}" no existe en el libro de capturas.`
						),
					],
				}
			}
			if (isSuperseded(records, recordId)) {
				return {
					status: CommitStatus.BLOCKED,
					issues: [
						blockedIssue(
							CaptureIssueCode.RECORD_SUPERSEDED,
							`El registro "${recordId}" ya fue corregido. Enmiende la versión vigente de la traza.`
						),
					],
				}
			}

			// Merge per kind so the spread stays a single input type, not a
			// cross-product union.
			let mergedValues: CaptureValues
			switch (original.kind) {
				case CaptureRecordKind.TANK_READING:
					mergedValues = { ...original.values, ...(newValues as Partial<TankReadingInput>) }
					break
				case CaptureRecordKind.MOVEMENT:
					mergedValues = { ...original.values, ...(newValues as Partial<MovementInput>) }
					break
				case CaptureRecordKind.SHIFT_NOTE:
					mergedValues = { ...original.values, ...(newValues as Partial<ShiftNoteInput>) }
					break
				case CaptureRecordKind.PUMP_RUN:
					mergedValues = { ...original.values, ...(newValues as Partial<PumpRunInput>) }
					break
				case CaptureRecordKind.HOURLY_CONTROL:
					// The hour identifies the row: a correction never moves it.
					mergedValues = {
						...original.values,
						...(newValues as Partial<HourlyControlInput>),
						hourIso: original.values.hourIso,
					}
					break
			}
			return runCommit(original.kind, mergedValues, opts, {
				originalId: recordId,
				reason: reason.trim(),
			})
		},
	}
})

// ---------------------------------------------------------------------------
// Selectors — expose the ledger trail (MV-9 acceptance)
// ---------------------------------------------------------------------------

/** Rows of the hourly control in force, oldest hour first. */
export function selectHourlyRows(state: CaptureStore): HourlyControlRecord[] {
	return effectiveHourlyRows(state.records)
}

/** Records currently in force (superseded ones excluded). */
export function selectEffectiveRecords(state: CaptureStore): CaptureRecord[] {
	return getEffectiveRecords(state.records)
}

/**
 * Selector factory: full amendment trail (oldest → newest) of the chain
 * containing recordId.
 */
export function selectAmendmentTrail(recordId: string): (state: CaptureStore) => CaptureRecord[] {
	return (state) => getAmendmentTrail(state.records, recordId)
}
