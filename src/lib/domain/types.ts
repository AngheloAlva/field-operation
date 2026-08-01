/**
 * Domain types mirroring the Prisma schema in PROJECT.md §5 one-to-one.
 * There is no database in this demo: these types are the single source of
 * truth and all data comes from the deterministic seed generator.
 *
 * Conventions:
 * - Dates are ISO 8601 strings (UTC).
 * - Relations are expressed through foreign-key ids only (flat dataset).
 */

// ─── Enums (string-literal unions, values identical to §5) ───────────────────

export type TagType = "NFC" | "QR"

export type Frequency = "DAILY" | "WEEKLY" | "BIWEEKLY" | "MONTHLY"

export type FormItemType = "BOOLEAN" | "SELECT" | "NUMBER" | "TEXT" | "PHOTO"

export type Criticality = "NORMAL" | "CRITICAL"

export type ExecutionStatus = "IN_PROGRESS" | "COMPLETED" | "ABANDONED" | "EXPIRED"

export type ScanMethod = "NFC" | "QR" | "MANUAL"

export type Verdict = "VERIFIED" | "WEAK" | "SUSPECT" | "MANUAL"

export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"

export type FindingStatus = "OPEN" | "CONVERTED" | "DISMISSED" | "RESOLVED"

export type FlagType =
	| "OUT_OF_GEOFENCE"
	| "POOR_GPS_ACCURACY"
	| "IMPOSSIBLE_SPEED"
	| "OUT_OF_ORDER"
	| "MOCK_LOCATION"
	| "DUPLICATE_PHOTO"
	| "TOO_FAST"
	| "MISSED_CHECKPOINT"

/** Lifecycle of the operational work request findings convert into (§6.7). */
export type WorkRequestStatus = "NEW" | "SCHEDULED" | "IN_PROGRESS" | "DONE"

export type WorkRequestPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT"

// ─── Physical topology ───────────────────────────────────────────────────────

export interface Site {
	id: string
	name: string
	parentId: string | null
	path: string
	latitude: number | null
	longitude: number | null
}

/** Inspectable equipment. */
export interface Asset {
	id: string
	code: string
	name: string
	siteId: string | null
}

/** Physical control point. */
export interface Checkpoint {
	id: string
	code: string
	label: string
	tagType: TagType
	latitude: number
	longitude: number
	/** Geofence tolerance in meters. */
	radiusM: number
	siteId: string | null
	assetId: string | null
	active: boolean
}

// ─── Work definition ─────────────────────────────────────────────────────────

export interface Route {
	id: string
	name: string
	description: string | null
	expectedMinutes: number
}

export interface RouteStop {
	id: string
	routeId: string
	checkpointId: string
	order: number
	formId: string | null
}

export interface Schedule {
	id: string
	routeId: string
	assigneeId: string
	frequency: Frequency
	/** "08:00" */
	windowFrom: string
	/** "18:00" */
	windowTo: string
	active: boolean
}

// ─── Forms ───────────────────────────────────────────────────────────────────

export interface Form {
	id: string
	name: string
	version: number
}

export interface FormItem {
	id: string
	formId: string
	order: number
	label: string
	type: FormItemType
	required: boolean
	/** For SELECT items. */
	options: string[]
	/** CRITICAL requires a finding when it fails. */
	criticality: Criticality
}

// ─── Execution ───────────────────────────────────────────────────────────────

export interface Execution {
	id: string
	routeId: string
	assigneeId: string
	startedAt: string
	finishedAt: string | null
	status: ExecutionStatus
	/** 0-100, derived by the domain engine — never hand-assigned. */
	integrityScore: number | null
}

export interface CheckIn {
	id: string
	executionId: string
	routeStopId: string
	/** Capture time on the device. */
	scannedAt: string
	/**
	 * Upload time. In the no-signal range (§8.4) this is later than
	 * `scannedAt`, which is the visible proof of the deferred sync queue.
	 * Addition over §5, required by the corridor geometry.
	 */
	syncedAt: string | null
	method: ScanMethod
	deviceLat: number | null
	deviceLng: number | null
	accuracyM: number | null
	/** Computed against the checkpoint coordinate. */
	distanceM: number | null
	mockLocation: boolean
	verdict: Verdict
	/** Mandatory when verdict = MANUAL. */
	overrideReason: string | null
}

export interface Response {
	id: string
	checkInId: string
	formItemId: string
	/** Serialized according to the form item type. */
	value: string
	photoUrls: string[]
	/** Reuse detection. */
	photoHash: string | null
}

// ─── Results ─────────────────────────────────────────────────────────────────

export interface Finding {
	id: string
	executionId: string
	checkInId: string | null
	severity: Severity
	title: string
	description: string
	photoUrls: string[]
	status: FindingStatus
	/** Link into the operational cycle. */
	workRequestId: string | null
	createdAt: string
}

export interface IntegrityFlag {
	id: string
	executionId: string
	type: FlagType
	detail: string
	createdAt: string
}

/**
 * The existing operational object findings convert into (§2, §6.7). PROJECT.md
 * leaves its schema to the target system; these are the demo-relevant fields.
 */
export interface WorkRequest {
	id: string
	code: string
	title: string
	description: string
	priority: WorkRequestPriority
	status: WorkRequestStatus
	/** Null while unassigned. */
	assigneeId: string | null
	createdAt: string
	findingId: string
}

// ─── Seed-only support types ─────────────────────────────────────────────────

/**
 * Field personnel. Not part of §5 (the schema only references `assigneeId`),
 * added so the seed can name assignees.
 */
export interface Person {
	id: string
	name: string
	role: "FIELD" | "SUPERVISOR"
}

/** Full flat dataset returned by the deterministic seed generator. */
export interface SeedData {
	sites: Site[]
	assets: Asset[]
	checkpoints: Checkpoint[]
	routes: Route[]
	routeStops: RouteStop[]
	schedules: Schedule[]
	forms: Form[]
	formItems: FormItem[]
	personnel: Person[]
	executions: Execution[]
	checkIns: CheckIn[]
	responses: Response[]
	findings: Finding[]
	integrityFlags: IntegrityFlag[]
	workRequests: WorkRequest[]
}
