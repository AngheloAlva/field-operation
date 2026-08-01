/**
 * Deterministic seed generator.
 *
 * `generateSeed()` builds the entire demo dataset from a fixed PRNG seed and
 * the fixed DEMO_TODAY anchor: ~75 days of executions along the fictional
 * corridor, mostly clean, a minor share with anomalies, and EXACTLY the three
 * narratable fraud cases of PROJECT.md §8.3.
 *
 * Rule of this file: verdicts, distances, implied speeds, integrity flags and
 * integrity scores are always COMPUTED by the domain engine. The generator
 * only hand-crafts raw inputs — coordinates, timestamps and photo hashes.
 */
import { haversineMeters, impliedSpeedKmh } from "@/lib/domain/geo"
import { integrityScore } from "@/lib/domain/integrity"
import type {
	Asset,
	CheckIn,
	Checkpoint,
	Execution,
	Finding,
	FindingStatus,
	Form,
	FormItem,
	IntegrityFlag,
	Person,
	Response,
	Route,
	RouteStop,
	Schedule,
	SeedData,
	Severity,
	Site,
} from "@/lib/domain/types"
import { deriveVerdict, MAX_ACCEPTABLE_ACCURACY_M, PLAUSIBLE_SPEED_KMH } from "@/lib/domain/verdict"
import { draftWorkRequestFromFinding } from "@/lib/domain/work-requests"
import type { CorridorPoint } from "@/lib/seed/corridor"
import { CORRIDOR, isInNoSignalRange, kpToLatLng, OPERATOR } from "@/lib/seed/corridor"
import { photoUrl } from "@/lib/seed/photos"
import type { Rng } from "@/lib/seed/random"
import { createRng, DEMO_TODAY } from "@/lib/seed/random"

const GEN_SEED = 0x20260731
const HISTORY_DAYS = 75
const DAY_MS = 86_400_000
const BASE_MS = Date.parse(`${DEMO_TODAY}T00:00:00.000Z`)

/** Hand-crafted hash for the §8.3 duplicate-photo fraud pair. */
const DUPLICATE_PHOTO_HASH = "9f3ce8a1d4b56072"

const FRAUD = {
	impossibleSpeed: { day: -5, routeKey: "valle", toKp: 104 },
	duplicatePhoto: { originalDay: -25, copyDay: -4, routeKey: "valle", kp: 104 },
	missedCheckpoint: { day: -3, routeKey: "costa", kp: 131 },
} as const

const FORCED_FINDINGS = [
	{ day: -20, routeKey: "cordillera" },
	{ day: -13, routeKey: "costa" },
] as const

const iso = (dayOffset: number, minutes: number): string =>
	new Date(BASE_MS + dayOffset * DAY_MS + Math.round(minutes * 60_000)).toISOString()

const pad3 = (n: number): string => String(n).padStart(3, "0")
const round1 = (n: number): number => Math.round(n * 10) / 10
const round6 = (n: number): number => Math.round(n * 1_000_000) / 1_000_000

const slug = (name: string): string =>
	name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, "-")

type RouteKey = "cordillera" | "valle" | "costa" | "completa" | "terminal"

type ExecutionMode =
	| { kind: "clean"; forceFinding?: boolean }
	| { kind: "anomaly"; anomaly: "geofence" | "gps" | "order" | "manual" | "toofast" }
	| { kind: "fraud-speed" }
	| { kind: "fraud-dup" }
	| { kind: "fraud-missed" }
	| { kind: "abandoned" }
	| { kind: "expired" }
	| { kind: "in-progress"; stops: number }

interface StopSeed {
	stop: RouteStop
	checkpoint: Checkpoint
	kp: number
	formId: string | null
}

interface RouteSeed {
	key: RouteKey
	route: Route
	stops: StopSeed[]
}

interface CheckInMeta {
	checkIn: CheckIn
	stopSeed: StopSeed
	minutes: number
}

interface ExecBundle {
	execution: Execution
	metas: CheckInMeta[]
	routeSeed: RouteSeed
}

const TEXT_NOTES = [
	"Viento fuerte en el sector.",
	"Camino con barro tras lluvia reciente.",
	"Se observa ganado cerca de la faja.",
	"Acceso en buen estado.",
]

const FINDING_POOL: ReadonlyArray<{ title: string; description: string; severity: Severity }> = [
	{
		title: "Intervención de terceros junto a la faja",
		description: "Se observan excavaciones no autorizadas en el borde de la servidumbre.",
		severity: "HIGH",
	},
	{
		title: "Señalización caída o ilegible",
		description: "El hito de señalización del ducto está caído y su leyenda no es legible.",
		severity: "LOW",
	},
	{
		title: "Erosión del terreno sobre el trazado",
		description: "Cárcava en formación sobre el eje del ducto tras precipitaciones.",
		severity: "MEDIUM",
	},
	{
		title: "Acceso obstruido por derrumbe menor",
		description: "Material rodado bloquea parcialmente el camino de servicio.",
		severity: "MEDIUM",
	},
	{
		title: "Acopio no autorizado sobre la servidumbre",
		description: "Acopio de áridos de un tercero sobre la franja de seguridad.",
		severity: "HIGH",
	},
	{
		title: "Filtración visible en válvula",
		description: "Goteo menor en brida de la válvula; requiere inspección de mantenimiento.",
		severity: "CRITICAL",
	},
]

export function generateSeed(): SeedData {
	const rng = createRng(GEN_SEED)

	// ─── Sites ────────────────────────────────────────────────────────────────
	const rootSite: Site = {
		id: "site-root",
		name: OPERATOR.line,
		parentId: null,
		path: "/linea-troncal",
		latitude: null,
		longitude: null,
	}
	const milestoneSites: Array<{ site: Site; point: CorridorPoint }> = CORRIDOR.map((point) => {
		const { lat, lng } = kpToLatLng(point.kp)
		return {
			point,
			site: {
				id: `site-${slug(point.name)}`,
				name: point.name,
				parentId: rootSite.id,
				path: `/linea-troncal/${slug(point.name)}`,
				latitude: round6(lat),
				longitude: round6(lng),
			},
		}
	})
	const sites: Site[] = [rootSite, ...milestoneSites.map((m) => m.site)]

	const siteForKp = (kp: number): Site => {
		let match = milestoneSites[0]
		for (const m of milestoneSites) if (m.point.kp <= kp) match = m
		return match.site
	}
	const siteByName = (name: string): Site => milestoneSites.find((m) => m.point.name === name)!.site

	// ─── Checkpoints along the corridor ──────────────────────────────────────
	const kpPoints: Array<{ kp: number; milestone?: CorridorPoint }> = []
	for (let i = 0; i < CORRIDOR.length; i++) {
		const point = CORRIDOR[i]
		kpPoints.push({ kp: point.kp, milestone: point })
		const next = CORRIDOR[i + 1]
		if (!next) continue
		const gap = next.kp - point.kp
		const fills = Math.ceil(gap / 5) - 1
		for (let j = 1; j <= fills; j++) {
			kpPoints.push({ kp: Math.round(point.kp + (gap * j) / (fills + 1)) })
		}
	}

	const checkpoints: Checkpoint[] = []
	const kpByCheckpointId = new Map<string, number>()
	kpPoints.forEach((p, index) => {
		const { lat, lng } = kpToLatLng(p.kp)
		const checkpoint: Checkpoint = {
			id: `cp-${pad3(p.kp)}`,
			code: `CP-${pad3(p.kp)}`,
			label: `KP ${pad3(p.kp)} · ${p.milestone ? p.milestone.name : "Faja"}`,
			// The high segment is NFC-only (no signal favors physical contact);
			// some valley/coast points still use printed QR.
			tagType: index % 7 === 3 && p.kp > 52 ? "QR" : "NFC",
			latitude: round6(lat),
			longitude: round6(lng),
			radiusM: p.kp <= 52 && !p.milestone ? 80 : 50,
			siteId: siteForKp(p.kp).id,
			assetId: null,
			active: true,
		}
		checkpoints.push(checkpoint)
		kpByCheckpointId.set(checkpoint.id, p.kp)
	})
	const patrolCheckpoints = [...checkpoints]

	// ─── Assets and their scan points ────────────────────────────────────────
	const assets: Asset[] = [
		{
			id: "asset-ps101",
			code: "EQ-PS-101",
			name: "Camioneta de patrullaje PS-101",
			siteId: siteByName("Llano Grande").id,
		},
		{
			id: "asset-ps102",
			code: "EQ-PS-102",
			name: "Camioneta de patrullaje PS-102",
			siteId: siteByName("Terminal Costa").id,
		},
		{
			id: "asset-gt01",
			code: "EQ-GT-01",
			name: "Generador de respaldo GT-01",
			siteId: siteByName("Terminal Costa").id,
		},
	]
	const assetCheckpoints: Checkpoint[] = assets.map((asset, i) => {
		const kp = asset.siteId === siteByName("Llano Grande").id ? 104 : 204
		const { lat, lng } = kpToLatLng(kp)
		const checkpoint: Checkpoint = {
			id: `cp-${asset.id}`,
			code: `CP-${asset.code}`,
			label: `Equipo · ${asset.name}`,
			tagType: "QR",
			latitude: round6(lat + 0.0002 * (i + 1)),
			longitude: round6(lng + 0.0002 * (i + 1)),
			radiusM: 30,
			siteId: asset.siteId,
			assetId: asset.id,
			active: true,
		}
		kpByCheckpointId.set(checkpoint.id, kp)
		return checkpoint
	})
	checkpoints.push(...assetCheckpoints)

	// ─── Forms ────────────────────────────────────────────────────────────────
	const forms: Form[] = [
		{ id: "form-faja", name: "Checklist de faja", version: 2 },
		{ id: "form-preuso", name: "Preuso de equipo", version: 1 },
		{ id: "form-audit", name: "Auditoría de instalación", version: 1 },
	]
	const CRITICAL_FAJA_ITEM = "fi-faja-3"
	const formItems: FormItem[] = [
		// Checklist de faja
		{
			id: "fi-faja-1",
			formId: "form-faja",
			order: 1,
			label: "Estado general de la faja",
			type: "SELECT",
			required: true,
			options: ["Sin novedad", "Observaciones menores", "Requiere intervención"],
			criticality: "NORMAL",
		},
		{
			id: "fi-faja-2",
			formId: "form-faja",
			order: 2,
			label: "Señalización del ducto visible y legible",
			type: "BOOLEAN",
			required: true,
			options: [],
			criticality: "NORMAL",
		},
		{
			id: CRITICAL_FAJA_ITEM,
			formId: "form-faja",
			order: 3,
			label: "¿Se observa intervención de terceros?",
			type: "BOOLEAN",
			required: true,
			options: [],
			criticality: "CRITICAL",
		},
		{
			id: "fi-faja-4",
			formId: "form-faja",
			order: 4,
			label: "Acceso al punto",
			type: "SELECT",
			required: true,
			options: ["Despejado", "Parcialmente obstruido", "Intransitable"],
			criticality: "NORMAL",
		},
		{
			id: "fi-faja-5",
			formId: "form-faja",
			order: 5,
			label: "Fotografía del punto",
			type: "PHOTO",
			required: true,
			options: [],
			criticality: "NORMAL",
		},
		{
			id: "fi-faja-6",
			formId: "form-faja",
			order: 6,
			label: "Observaciones",
			type: "TEXT",
			required: false,
			options: [],
			criticality: "NORMAL",
		},
		// Preuso de equipo
		{
			id: "fi-preuso-1",
			formId: "form-preuso",
			order: 1,
			label: "Niveles de combustible y fluidos",
			type: "BOOLEAN",
			required: true,
			options: [],
			criticality: "NORMAL",
		},
		{
			id: "fi-preuso-2",
			formId: "form-preuso",
			order: 2,
			label: "Frenos operativos",
			type: "BOOLEAN",
			required: true,
			options: [],
			criticality: "CRITICAL",
		},
		{
			id: "fi-preuso-3",
			formId: "form-preuso",
			order: 3,
			label: "Luces y balizas",
			type: "BOOLEAN",
			required: true,
			options: [],
			criticality: "NORMAL",
		},
		{
			id: "fi-preuso-4",
			formId: "form-preuso",
			order: 4,
			label: "Horómetro / odómetro (km)",
			type: "NUMBER",
			required: true,
			options: [],
			criticality: "NORMAL",
		},
		{
			id: "fi-preuso-5",
			formId: "form-preuso",
			order: 5,
			label: "Fotografía del equipo",
			type: "PHOTO",
			required: true,
			options: [],
			criticality: "NORMAL",
		},
		// Auditoría de instalación
		{
			id: "fi-audit-1",
			formId: "form-audit",
			order: 1,
			label: "Perímetro y cierres en buen estado",
			type: "BOOLEAN",
			required: true,
			options: [],
			criticality: "CRITICAL",
		},
		{
			id: "fi-audit-2",
			formId: "form-audit",
			order: 2,
			label: "Estado de válvulas y accesorios",
			type: "SELECT",
			required: true,
			options: ["Operativo", "Con observaciones", "Fuera de servicio"],
			criticality: "CRITICAL",
		},
		{
			id: "fi-audit-3",
			formId: "form-audit",
			order: 3,
			label: "Iluminación operativa",
			type: "BOOLEAN",
			required: true,
			options: [],
			criticality: "NORMAL",
		},
		{
			id: "fi-audit-4",
			formId: "form-audit",
			order: 4,
			label: "Extintores vigentes",
			type: "BOOLEAN",
			required: true,
			options: [],
			criticality: "CRITICAL",
		},
		{
			id: "fi-audit-5",
			formId: "form-audit",
			order: 5,
			label: "Fotografía general de la instalación",
			type: "PHOTO",
			required: true,
			options: [],
			criticality: "NORMAL",
		},
		{
			id: "fi-audit-6",
			formId: "form-audit",
			order: 6,
			label: "Observaciones",
			type: "TEXT",
			required: false,
			options: [],
			criticality: "NORMAL",
		},
	]
	const itemsByForm = new Map<string, FormItem[]>()
	for (const item of formItems) {
		itemsByForm.set(item.formId, [...(itemsByForm.get(item.formId) ?? []), item])
	}

	// ─── Routes ───────────────────────────────────────────────────────────────
	const routeStops: RouteStop[] = []

	function patrolRoute(
		key: RouteKey,
		id: string,
		name: string,
		description: string,
		fromKp: number,
		toKp: number
	): RouteSeed {
		const cps = patrolCheckpoints.filter((c) => {
			const kp = kpByCheckpointId.get(c.id)!
			return kp >= fromKp && kp <= toKp
		})
		const lengthKm = toKp - fromKp
		const route: Route = {
			id,
			name,
			description,
			expectedMinutes: Math.round((lengthKm / 38) * 60 + cps.length * 6),
		}
		const stops: StopSeed[] = cps.map((checkpoint, i) => {
			const stop: RouteStop = {
				id: `rs-${id}-${i + 1}`,
				routeId: id,
				checkpointId: checkpoint.id,
				order: i + 1,
				formId: "form-faja",
			}
			routeStops.push(stop)
			return { stop, checkpoint, kp: kpByCheckpointId.get(checkpoint.id)!, formId: stop.formId }
		})
		return { key, route, stops }
	}

	const rCordillera = patrolRoute(
		"cordillera",
		"route-cordillera",
		"Ronda Cordillera",
		"Patrullaje del tramo alto, KP 000 a KP 052. Sin cobertura hasta el KP 034.",
		0,
		52
	)
	const rValle = patrolRoute(
		"valle",
		"route-valle",
		"Ronda Valle",
		"Patrullaje del valle intermedio, KP 052 a KP 131.",
		52,
		131
	)
	const rCosta = patrolRoute(
		"costa",
		"route-costa",
		"Ronda Costa",
		"Patrullaje del tramo costero, KP 131 a KP 204.",
		131,
		204
	)
	const rCompleta = patrolRoute(
		"completa",
		"route-completa",
		"Línea Completa",
		"Recorrido íntegro de la línea troncal, KP 000 a KP 204.",
		0,
		204
	)

	const terminalRoute: Route = {
		id: "route-terminal",
		name: "Preuso e inspección Terminal",
		description: "Preuso de equipos y auditoría de la instalación en Terminal Costa.",
		expectedMinutes: 30,
	}
	const terminalStopsDef: Array<{ checkpoint: Checkpoint; formId: string }> = [
		{ checkpoint: assetCheckpoints[1], formId: "form-preuso" },
		{ checkpoint: assetCheckpoints[2], formId: "form-preuso" },
		{ checkpoint: patrolCheckpoints[patrolCheckpoints.length - 1], formId: "form-audit" },
	]
	const rTerminal: RouteSeed = {
		key: "terminal",
		route: terminalRoute,
		stops: terminalStopsDef.map((def, i) => {
			const stop: RouteStop = {
				id: `rs-route-terminal-${i + 1}`,
				routeId: terminalRoute.id,
				checkpointId: def.checkpoint.id,
				order: i + 1,
				formId: def.formId,
			}
			routeStops.push(stop)
			return {
				stop,
				checkpoint: def.checkpoint,
				kp: kpByCheckpointId.get(def.checkpoint.id)!,
				formId: def.formId,
			}
		}),
	}

	const routeSeeds = [rCordillera, rValle, rCosta, rCompleta, rTerminal]
	const routes: Route[] = routeSeeds.map((r) => r.route)

	// ─── Personnel and schedules ──────────────────────────────────────────────
	const personnel: Person[] = [
		{ id: "person-mfuentes", name: "Marcelo Fuentes", role: "FIELD" },
		{ id: "person-creyes", name: "Carolina Reyes", role: "FIELD" },
		{ id: "person-jsalinas", name: "Jorge Salinas", role: "FIELD" },
		{ id: "person-vcampos", name: "Valeria Campos", role: "FIELD" },
		// Supervisor of the maintenance cycle — default assignee of work requests.
		{ id: "person-asoto", name: "Andrés Soto", role: "SUPERVISOR" },
	]
	const [p1, p2, p3, p4] = personnel
	const supervisor = personnel.find((p) => p.role === "SUPERVISOR")!

	const schedules: Schedule[] = [
		{
			id: "sch-1",
			routeId: rCordillera.route.id,
			assigneeId: p1.id,
			frequency: "DAILY",
			windowFrom: "06:30",
			windowTo: "13:00",
			active: true,
		},
		{
			id: "sch-2",
			routeId: rValle.route.id,
			assigneeId: p2.id,
			frequency: "DAILY",
			windowFrom: "08:00",
			windowTo: "16:00",
			active: true,
		},
		{
			id: "sch-3",
			routeId: rCosta.route.id,
			assigneeId: p3.id,
			frequency: "DAILY",
			windowFrom: "08:00",
			windowTo: "16:00",
			active: true,
		},
		{
			id: "sch-4",
			routeId: rCompleta.route.id,
			assigneeId: p4.id,
			frequency: "WEEKLY",
			windowFrom: "07:00",
			windowTo: "19:00",
			active: true,
		},
		{
			id: "sch-5",
			routeId: rTerminal.route.id,
			assigneeId: p4.id,
			frequency: "DAILY",
			windowFrom: "08:00",
			windowTo: "10:00",
			active: true,
		},
	]

	// ─── Executions ───────────────────────────────────────────────────────────
	const executions: Execution[] = []
	const checkIns: CheckIn[] = []
	const responses: Response[] = []
	const findings: Finding[] = []
	const integrityFlags: IntegrityFlag[] = []
	const bundles: ExecBundle[] = []
	const conversionTargets: Finding[] = []

	let execN = 0
	let chkN = 0
	let resN = 0
	let flagN = 0
	let fndN = 0

	function buildExecution(
		day: number,
		routeSeed: RouteSeed,
		assigneeId: string,
		startMinutes: number,
		mode: ExecutionMode
	): void {
		execN++
		const id = `exe-${String(execN).padStart(4, "0")}`
		const startedAt = iso(day, startMinutes)

		if (mode.kind === "expired") {
			executions.push({
				id,
				routeId: routeSeed.route.id,
				assigneeId,
				startedAt,
				finishedAt: null,
				status: "EXPIRED",
				integrityScore: null,
			})
			return
		}

		let visited = [...routeSeed.stops]
		if (mode.kind === "fraud-missed") {
			visited = visited.filter((s) => s.kp !== FRAUD.missedCheckpoint.kp)
		}
		if (mode.kind === "anomaly" && mode.anomaly === "order") {
			const i = rng.int(1, visited.length - 2)
			;[visited[i], visited[i + 1]] = [visited[i + 1], visited[i]]
		}
		if (mode.kind === "abandoned") {
			visited = visited.slice(0, rng.int(2, Math.max(2, visited.length - 2)))
		}
		if (mode.kind === "in-progress") {
			visited = visited.slice(0, mode.stops)
		}

		const crammedUntil =
			mode.kind === "fraud-speed"
				? visited.findIndex((s) => s.kp === FRAUD.impossibleSpeed.toKp)
				: -1
		const fast = mode.kind === "anomaly" && mode.anomaly === "toofast"
		const anomalyIdx =
			mode.kind === "anomaly" && ["geofence", "gps", "manual"].includes(mode.anomaly)
				? rng.int(1, visited.length - 2)
				: -1

		let minutes = startMinutes
		let prev: { lat: number; lng: number; at: string } | null = null
		let prevKp: number | null = null
		const metas: CheckInMeta[] = []

		visited.forEach((stopSeed, i) => {
			if (i > 0) {
				if (i <= crammedUntil) {
					// §8.3 fraud (a): the whole KP 052 → KP 104 stretch "happens"
					// in one minute per stop — 52 km in 12 minutes.
					minutes += 1
				} else {
					const gapKm = Math.abs(stopSeed.kp - prevKp!)
					const speedKmh = fast ? rng.float(58, 70) : rng.float(32, 46)
					const dwellMin = fast ? rng.float(1, 2) : rng.float(4, 8)
					// Zero-gap stops (equipment at the same site) still take real
					// inspection time; a rushed round shows up as TOO_FAST.
					const sameSiteMin = fast ? rng.float(2, 3) : rng.float(8, 14)
					minutes += gapKm === 0 ? sameSiteMin : (gapKm / speedKmh) * 60 + dwellMin
				}
			}
			const scannedAt = iso(day, minutes)
			const checkpoint = stopSeed.checkpoint

			const offsetM =
				mode.kind === "anomaly" && mode.anomaly === "geofence" && i === anomalyIdx
					? rng.float(130, 190)
					: rng.float(3, 25)
			const angle = rng.float(0, Math.PI * 2)
			const deviceLat = round6(checkpoint.latitude + (offsetM * Math.cos(angle)) / 111_320)
			const deviceLng = round6(
				checkpoint.longitude +
					(offsetM * Math.sin(angle)) / (111_320 * Math.cos((checkpoint.latitude * Math.PI) / 180))
			)
			const accuracyM = round1(
				mode.kind === "anomaly" && mode.anomaly === "gps" && i === anomalyIdx
					? rng.float(120, 240)
					: rng.float(4, 28)
			)
			const manual = mode.kind === "anomaly" && mode.anomaly === "manual" && i === anomalyIdx
			const method = manual ? "MANUAL" : checkpoint.tagType
			const distanceM = round1(
				haversineMeters(
					{ lat: deviceLat, lng: deviceLng },
					{ lat: checkpoint.latitude, lng: checkpoint.longitude }
				)
			)
			const speedSincePrev = prev
				? impliedSpeedKmh(prev, { lat: deviceLat, lng: deviceLng, at: scannedAt })
				: null

			// Raw inputs above; the verdict is derived by the engine, always.
			const verdict = deriveVerdict({
				method,
				deviceLat,
				deviceLng,
				accuracyM,
				distanceM,
				radiusM: checkpoint.radiusM,
				mockLocation: false,
				impliedSpeedKmh: speedSincePrev,
			})

			chkN++
			const checkIn: CheckIn = {
				id: `chk-${String(chkN).padStart(5, "0")}`,
				executionId: id,
				routeStopId: stopSeed.stop.id,
				scannedAt,
				syncedAt: null,
				method,
				deviceLat,
				deviceLng,
				accuracyM,
				distanceM,
				mockLocation: false,
				verdict,
				overrideReason: manual
					? "Etiqueta NFC ilegible por corrosión; registro autorizado por supervisión."
					: null,
			}
			checkIns.push(checkIn)
			metas.push({ checkIn, stopSeed, minutes })
			prev = { lat: deviceLat, lng: deviceLng, at: scannedAt }
			prevKp = stopSeed.kp
		})

		// Deferred sync (§8.4): captures inside the no-signal range upload only
		// once the patrol descends past KP 034.
		const exit = metas.find((m) => !isInNoSignalRange(m.stopSeed.kp))
		metas.forEach((m, i) => {
			if (isInNoSignalRange(m.stopSeed.kp)) {
				// Never before capture: an out-of-order visit can re-enter the
				// no-signal range after the first exit point was scanned.
				const syncMinutes = exit ? Math.max(exit.minutes, m.minutes) + 2 + i * 0.2 : minutes + 90
				m.checkIn.syncedAt = iso(day, syncMinutes)
			} else {
				m.checkIn.syncedAt = iso(day, m.minutes + rng.float(0.05, 0.4))
			}
		})

		const completed = mode.kind !== "abandoned" && mode.kind !== "in-progress"
		const execution: Execution = {
			id,
			routeId: routeSeed.route.id,
			assigneeId,
			startedAt,
			finishedAt: completed ? iso(day, minutes + rng.float(3, 7)) : null,
			status: completed ? "COMPLETED" : mode.kind === "abandoned" ? "ABANDONED" : "IN_PROGRESS",
			integrityScore: null,
		}
		executions.push(execution)
		bundles.push({ execution, metas, routeSeed })

		// Responses — raw hashes are hand-crafted only for the §8.3 photo fraud.
		const localResponses: Response[] = []
		for (const m of metas) {
			if (!m.stopSeed.formId) continue
			for (const item of itemsByForm.get(m.stopSeed.formId) ?? []) {
				resN++
				let value = ""
				let photoUrls: string[] = []
				let photoHash: string | null = null
				switch (item.type) {
					case "BOOLEAN":
						value = item.id === CRITICAL_FAJA_ITEM ? "false" : "true"
						break
					case "SELECT":
						value = rng.chance(0.85) ? item.options[0] : item.options[1]
						break
					case "NUMBER":
						value = String(rng.int(38_000, 92_000))
						break
					case "TEXT":
						value = rng.chance(0.8) ? "Sin observaciones." : rng.pick(TEXT_NOTES)
						break
					case "PHOTO": {
						photoHash =
							mode.kind === "fraud-dup" &&
							m.stopSeed.kp === FRAUD.duplicatePhoto.kp &&
							item.formId === "form-faja"
								? DUPLICATE_PHOTO_HASH
								: rng.hex(16)
						photoUrls = [photoUrl(photoHash)]
						break
					}
				}
				localResponses.push({
					id: `res-${String(resN).padStart(5, "0")}`,
					checkInId: m.checkIn.id,
					formItemId: item.id,
					value,
					photoUrls,
					photoHash,
				})
			}
		}

		// Findings — a critical item fails and a finding is raised.
		const forced = mode.kind === "clean" && mode.forceFinding === true
		const wantFinding =
			forced ||
			(completed &&
				day < 0 &&
				(mode.kind === "clean" || mode.kind === "anomaly") &&
				rng.chance(0.07))
		if (wantFinding) {
			const candidates = metas.filter((m) => m.stopSeed.formId === "form-faja")
			if (candidates.length > 0) {
				const m = rng.pick(candidates)
				const critical = localResponses.find(
					(r) => r.checkInId === m.checkIn.id && r.formItemId === CRITICAL_FAJA_ITEM
				)
				if (critical) critical.value = "true"
				const template = rng.pick(FINDING_POOL)
				const status: FindingStatus = forced
					? "CONVERTED"
					: day <= -7
						? rng.pick(["RESOLVED", "RESOLVED", "DISMISSED", "OPEN"] as const)
						: "OPEN"
				fndN++
				const finding: Finding = {
					id: `fnd-${String(fndN).padStart(3, "0")}`,
					executionId: id,
					checkInId: m.checkIn.id,
					severity: template.severity,
					title: template.title,
					description: `${template.description} Detectado durante patrullaje en «${m.stopSeed.checkpoint.label}».`,
					photoUrls: [photoUrl(rng.hex(16))],
					status,
					workRequestId: null,
					createdAt: m.checkIn.scannedAt,
				}
				findings.push(finding)
				if (forced) conversionTargets.push(finding)
			}
		}

		responses.push(...localResponses)
	}

	function modeFor(day: number, key: RouteKey): ExecutionMode {
		if (day === FRAUD.impossibleSpeed.day && key === FRAUD.impossibleSpeed.routeKey) {
			return { kind: "fraud-speed" }
		}
		if (
			(day === FRAUD.duplicatePhoto.originalDay || day === FRAUD.duplicatePhoto.copyDay) &&
			key === FRAUD.duplicatePhoto.routeKey
		) {
			return { kind: "fraud-dup" }
		}
		if (day === FRAUD.missedCheckpoint.day && key === FRAUD.missedCheckpoint.routeKey) {
			return { kind: "fraud-missed" }
		}
		if (FORCED_FINDINGS.some((f) => f.day === day && f.routeKey === key)) {
			return { kind: "clean", forceFinding: true }
		}
		const r = rng.next()
		if (r < 0.02) return { kind: "abandoned" }
		if (r < 0.035) return { kind: "expired" }
		if (r < 0.18) {
			return {
				kind: "anomaly",
				anomaly: rng.pick(["geofence", "gps", "order", "manual", "toofast"] as const),
			}
		}
		return { kind: "clean" }
	}

	for (let day = -(HISTORY_DAYS - 1); day <= 0; day++) {
		if (day === 0) {
			// Live content for the control tower: one clean completed patrol,
			// two rounds in progress; the rest of today stays pending per schedule.
			buildExecution(0, rCordillera, p1.id, 6 * 60 + 55, { kind: "clean" })
			buildExecution(0, rValle, p2.id, 8 * 60 + 5, { kind: "in-progress", stops: 11 })
			buildExecution(0, rTerminal, p4.id, 8 * 60 + 10, { kind: "in-progress", stops: 2 })
			continue
		}
		const weekday = ((day % 7) + 7) % 7
		buildExecution(day, rCordillera, p1.id, 425 + rng.int(-20, 30), modeFor(day, "cordillera"))
		buildExecution(day, rValle, p2.id, 485 + rng.int(-25, 30), modeFor(day, "valle"))
		buildExecution(day, rCosta, p3.id, 495 + rng.int(-25, 30), modeFor(day, "costa"))
		if (weekday === 3) {
			buildExecution(day, rCompleta, p4.id, 425 + rng.int(-15, 15), modeFor(day, "completa"))
		} else {
			buildExecution(day, rTerminal, p4.id, 490 + rng.int(-10, 15), modeFor(day, "terminal"))
		}
	}

	// ─── Integrity flags, derived from the generated evidence ────────────────
	function addFlag(executionId: string, type: IntegrityFlag["type"], detail: string, at: string) {
		flagN++
		integrityFlags.push({
			id: `flag-${String(flagN).padStart(3, "0")}`,
			executionId,
			type,
			detail,
			createdAt: at,
		})
	}

	for (const bundle of bundles) {
		const { execution, metas, routeSeed } = bundle
		const lastAt =
			execution.finishedAt ?? metas[metas.length - 1]?.checkIn.scannedAt ?? execution.startedAt

		for (const m of metas) {
			const { checkIn, stopSeed } = m
			if (checkIn.mockLocation) {
				addFlag(
					execution.id,
					"MOCK_LOCATION",
					`«${stopSeed.checkpoint.label}»: el dispositivo declaró ubicación simulada.`,
					lastAt
				)
			}
			if (checkIn.distanceM !== null && checkIn.distanceM > stopSeed.checkpoint.radiusM) {
				addFlag(
					execution.id,
					"OUT_OF_GEOFENCE",
					`«${stopSeed.checkpoint.label}»: registro a ${Math.round(checkIn.distanceM)} m del punto (tolerancia ${stopSeed.checkpoint.radiusM} m).`,
					lastAt
				)
			}
			if (checkIn.accuracyM !== null && checkIn.accuracyM > MAX_ACCEPTABLE_ACCURACY_M) {
				addFlag(
					execution.id,
					"POOR_GPS_ACCURACY",
					`«${stopSeed.checkpoint.label}»: precisión GPS de ±${Math.round(checkIn.accuracyM)} m, insuficiente como evidencia.`,
					lastAt
				)
			}
		}

		// Implausible implied speed, grouped into contiguous stretches so the
		// flag reads as one sentence: «KP 052 → KP 104: 52 km en 12 min».
		let segStart = -1
		for (let i = 1; i <= metas.length; i++) {
			let violating = false
			if (i < metas.length) {
				const a = metas[i - 1].checkIn
				const b = metas[i].checkIn
				if (a.deviceLat !== null && b.deviceLat !== null) {
					const speed = impliedSpeedKmh(
						{ lat: a.deviceLat, lng: a.deviceLng!, at: a.scannedAt },
						{ lat: b.deviceLat, lng: b.deviceLng!, at: b.scannedAt }
					)
					violating = speed > PLAUSIBLE_SPEED_KMH
				}
			}
			if (violating && segStart === -1) segStart = i - 1
			if (!violating && segStart !== -1) {
				const from = metas[segStart]
				const to = metas[i - 1]
				const km = Math.abs(to.stopSeed.kp - from.stopSeed.kp)
				const elapsedMin =
					(Date.parse(to.checkIn.scannedAt) - Date.parse(from.checkIn.scannedAt)) / 60_000
				const roadSpeed = Math.round(km / (elapsedMin / 60))
				addFlag(
					execution.id,
					"IMPOSSIBLE_SPEED",
					`«${from.stopSeed.checkpoint.label}» → «${to.stopSeed.checkpoint.label}»: ${km} km en ${Math.round(elapsedMin)} min (≈${roadSpeed} km/h) por camino de montaña.`,
					lastAt
				)
				segStart = -1
			}
		}

		for (let i = 1; i < metas.length; i++) {
			if (metas[i].stopSeed.stop.order < metas[i - 1].stopSeed.stop.order) {
				addFlag(
					execution.id,
					"OUT_OF_ORDER",
					`Recorrido fuera del orden esperado: «${metas[i].stopSeed.checkpoint.label}» registrado antes que «${metas[i - 1].stopSeed.checkpoint.label}».`,
					lastAt
				)
				break
			}
		}

		if (execution.status === "COMPLETED") {
			const visitedStopIds = new Set(metas.map((m) => m.stopSeed.stop.id))
			for (const stopSeed of routeSeed.stops) {
				if (!visitedStopIds.has(stopSeed.stop.id)) {
					addFlag(
						execution.id,
						"MISSED_CHECKPOINT",
						`«${stopSeed.checkpoint.label}» sin registro; la ronda se cerró como completa.`,
						lastAt
					)
				}
			}

			const durationMin =
				(Date.parse(execution.finishedAt!) - Date.parse(execution.startedAt)) / 60_000
			if (durationMin < 0.5 * routeSeed.route.expectedMinutes) {
				addFlag(
					execution.id,
					"TOO_FAST",
					`Ronda completada en ${Math.round(durationMin)} min frente a ${routeSeed.route.expectedMinutes} min esperados.`,
					lastAt
				)
			}
		}
	}

	// Duplicate photo detection across executions (hash reuse, §8.3 b).
	const checkInInfo = new Map<string, { executionId: string; scannedAt: string; label: string }>()
	for (const bundle of bundles) {
		for (const m of bundle.metas) {
			checkInInfo.set(m.checkIn.id, {
				executionId: bundle.execution.id,
				scannedAt: m.checkIn.scannedAt,
				label: m.stopSeed.checkpoint.label,
			})
		}
	}
	const photoUses = new Map<
		string,
		Array<{ executionId: string; scannedAt: string; label: string }>
	>()
	for (const response of responses) {
		if (!response.photoHash) continue
		const info = checkInInfo.get(response.checkInId)
		if (!info) continue
		photoUses.set(response.photoHash, [...(photoUses.get(response.photoHash) ?? []), info])
	}
	for (const [hash, uses] of photoUses) {
		const byExecution = new Map<string, { executionId: string; scannedAt: string; label: string }>()
		for (const use of uses) {
			const existing = byExecution.get(use.executionId)
			if (!existing || use.scannedAt < existing.scannedAt) byExecution.set(use.executionId, use)
		}
		if (byExecution.size < 2) continue
		const ordered = [...byExecution.values()].sort((a, b) => a.scannedAt.localeCompare(b.scannedAt))
		const original = ordered[0]
		for (const later of ordered.slice(1)) {
			addFlag(
				later.executionId,
				"DUPLICATE_PHOTO",
				`Fotografía de «${later.label}» con hash idéntico (${hash.slice(0, 8)}…) a la registrada el ${original.scannedAt.slice(0, 10)}.`,
				later.scannedAt
			)
		}
	}

	// ─── Integrity scores, derived by the engine ─────────────────────────────
	const flagsByExecution = new Map<string, IntegrityFlag[]>()
	for (const flag of integrityFlags) {
		flagsByExecution.set(flag.executionId, [
			...(flagsByExecution.get(flag.executionId) ?? []),
			flag,
		])
	}
	for (const bundle of bundles) {
		const { execution, metas, routeSeed } = bundle
		if (execution.status !== "COMPLETED" && execution.status !== "ABANDONED") continue
		execution.integrityScore = integrityScore(
			{
				checkIns: metas.map((m) => m.checkIn),
				flags: flagsByExecution.get(execution.id) ?? [],
			},
			routeSeed.stops.length
		)
	}

	// ─── Work requests: the two converted findings close the cycle ───────────
	const workRequests = conversionTargets.slice(0, 2).map((finding, i) => {
		const id = `wr-${String(i + 1).padStart(3, "0")}`
		finding.status = "CONVERTED"
		finding.workRequestId = id
		const draft = draftWorkRequestFromFinding(finding)
		return {
			id,
			code: `SOL-2026-0${847 + i * 13}`,
			...draft,
			status: i === 0 ? ("IN_PROGRESS" as const) : ("NEW" as const),
			assigneeId: supervisor.id,
			createdAt: new Date(Date.parse(finding.createdAt) + DAY_MS).toISOString(),
			findingId: finding.id,
		}
	})

	return {
		sites,
		assets,
		checkpoints,
		routes,
		routeStops,
		schedules,
		forms,
		formItems,
		personnel,
		executions,
		checkIns,
		responses,
		findings,
		integrityFlags,
		workRequests,
	}
}

export type { Rng }
