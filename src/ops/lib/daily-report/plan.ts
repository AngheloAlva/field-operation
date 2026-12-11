/**
 * The scripted week behind the daily reports.
 *
 * Eight consecutive days: the first one (24 July) only gives the first visible
 * report something to compare against. Every entity named here already exists
 * in the pipeline world: tanks by tag, shippers, equipment, work orders and
 * operators by id. Companies, vessels and people are fictional.
 *
 * Clock times are "HH:MM" inside the report's 07:00 to 07:00 window: 07:00 or
 * later belongs to the previous calendar day, earlier belongs to the report's
 * own date.
 */

import { ReportCategory } from "./types"

export type PlanMove =
	| {
			kind: "REC"
			shipperId: string
			to: string
			start: string
			end: string
			/** Volume by the shipper's meter (m³). */
			origin: number
			/** Volume gauged in the receiving tank (m³). */
			dest: number
	  }
	| { kind: "TRF"; from: string; to: string; start: string; end: string; vol: number; via?: string }
	| {
			kind: "OUT"
			target: "PLANT" | "VESSEL"
			from: string
			start: string
			/** Null when the loading is still running at the close. */
			end: string | null
			vol: number
			programmed?: number
			vessel?: string
	  }

export interface PlanEvent {
	category: ReportCategory
	start: string
	end?: string
	title: string
	fields?: Array<[label: string, value: string]>
	/** Equipment the event is about; its tag is appended to the title. */
	equipmentId?: string
	/** The equipment went out of service with this event. */
	outOfService?: boolean
	workOrderId?: string
}

export interface PlanStoppage {
	start: string
	end: string
	planned: boolean
	cause: string
	workOrderId?: string
}

export interface PlanWork {
	workOrderId: string
	company: string
	note?: string
}

export interface PlanVisit {
	who: string
	reason: string
	people: number
	in: string
	out: string | null
}

export interface DayPlan {
	date: string
	closedBy: string
	closedAt: string
	/** Missing on the demo day: closed by the operator, waiting for review. */
	reviewedAt?: string
	moves: PlanMove[]
	events: PlanEvent[]
	stoppages: PlanStoppage[]
	works: PlanWork[]
	visits: PlanVisit[]
	/** Units consumed per item of MATERIALS, in the same order. */
	consumed: number[]
	remarks: string[]
}

export const OWN_CREW = "Personal propio"
const MECHANICAL = "Mantención Litoral SpA"
const ELECTRICAL = "Electromontajes del Valle Ltda."
const INSTRUMENTS = "Instrumentación Cordón Sur SpA"
const SURVEYOR = "Inspección de Cargas Bahía Azul SpA"

/** Head of the control room, who reviews the report every morning (fictional). */
export const REPORT_REVIEWER = { name: "Patricia Lagos", role: "Jefa de Sala de Control" } as const
export const OPERATOR_ROLE = "Operador de Sala de Control"

export interface MaterialSpec {
	item: string
	unit: string
	/** Stock at the 07:00 close of the first scripted day's opening. */
	initial: number
	lowBelow: number
}

export const MATERIALS: readonly MaterialSpec[] = [
	{ item: "Aditivo reductor de fricción", unit: "L", initial: 1500, lowBelow: 600 },
	{ item: "Diésel para generadores", unit: "L", initial: 4900, lowBelow: 1500 },
	{ item: "Nitrógeno en cilindros", unit: "un", initial: 15, lowBelow: 4 },
	{ item: "Frascos de muestreo", unit: "un", initial: 140, lowBelow: 30 },
	{ item: "Grasa de litio", unit: "kg", initial: 40, lowBelow: 10 },
	{ item: "Paños absorbentes", unit: "un", initial: 300, lowBelow: 60 },
]

/** Deliveries to the warehouse: [report date, index in MATERIALS, units]. */
export const MATERIAL_DELIVERIES: ReadonlyArray<[date: string, index: number, units: number]> = [
	["2026-07-29", 0, 2000],
]

export interface PlanObservation {
	id: string
	raisedOn: string
	closedOn: string | null
	area: string
	text: string
}

/** `raisedOn` and `closedOn` are report dates. */
export const OBSERVATIONS: readonly PlanObservation[] = [
	{
		id: "OBS-0718",
		raisedOn: "2026-07-22",
		closedOn: "2026-07-25",
		area: "Portezuelo",
		text: "Manómetro de descarga de la Bomba Booster con lectura desviada. Se reemplaza y se contrasta con patrón.",
	},
	{
		id: "OBS-0721",
		raisedOn: "2026-07-24",
		closedOn: null,
		area: "Vega Central",
		text: "Transmisor de nivel de TK-VEGACENTRAL-02 con lectura intermitente. El cierre se mide con cinta hasta su reemplazo.",
	},
	{
		id: "OBS-0724",
		raisedOn: "2026-07-27",
		closedOn: "2026-07-29",
		area: "Terminal Costa",
		text: "Goteo en el sello de la válvula de succión de TK-E203. Se instala bandeja de contención y se programa cambio de sello.",
	},
	{
		id: "OBS-0727",
		raisedOn: "2026-07-30",
		closedOn: null,
		area: "Paso Alto",
		text: "Luminaria de la plataforma superior de TK-R102 apagada. Se solicita reposición a mantenimiento eléctrico.",
	},
]

const { CALIBRATION, EQUIPMENT, COMMS, OTHER } = ReportCategory

export const DAY_PLANS: readonly DayPlan[] = [
	{
		date: "2026-07-24",
		closedBy: "OPR-0652",
		closedAt: "07:10",
		reviewedAt: "08:35",
		moves: [
			{
				kind: "REC",
				shipperId: "SHP-0073",
				to: "TK-R101",
				start: "08:20",
				end: "13:10",
				origin: 6180,
				dest: 6174,
			},
			{
				kind: "REC",
				shipperId: "SHP-0075",
				to: "TK-R102",
				start: "14:00",
				end: "19:30",
				origin: 5920,
				dest: 5917,
			},
			{
				kind: "TRF",
				from: "TK-R101",
				to: "TK-E201",
				start: "09:00",
				end: "21:00",
				vol: 11800,
				via: "ducto",
			},
			{ kind: "OUT", target: "PLANT", from: "TK-E202", start: "10:00", end: "18:00", vol: 6900 },
			{
				kind: "TRF",
				from: "TK-E203",
				to: "TK-TERMCOSTA-02",
				start: "20:00",
				end: "01:30",
				vol: 5000,
			},
		],
		events: [],
		stoppages: [],
		works: [{ workOrderId: "WO-0331", company: MECHANICAL }],
		visits: [],
		consumed: [200, 100, 1, 14, 2, 20],
		remarks: [],
	},
	{
		date: "2026-07-25",
		closedBy: "OPR-0651",
		closedAt: "07:08",
		reviewedAt: "08:40",
		moves: [
			{
				kind: "REC",
				shipperId: "SHP-0076",
				to: "TK-R102",
				start: "08:05",
				end: "13:20",
				origin: 6420,
				dest: 6415,
			},
			{
				kind: "REC",
				shipperId: "SHP-0074",
				to: "TK-R101",
				start: "15:10",
				end: "20:00",
				origin: 5760,
				dest: 5758,
			},
			{
				kind: "TRF",
				from: "TK-R102",
				to: "TK-E202",
				start: "07:40",
				end: "19:10",
				vol: 12100,
				via: "ducto",
			},
			{ kind: "OUT", target: "PLANT", from: "TK-E201", start: "09:30", end: "17:30", vol: 7100 },
			{
				kind: "TRF",
				from: "TK-E201",
				to: "TK-TERMCOSTA-02",
				start: "21:00",
				end: "02:10",
				vol: 5000,
			},
		],
		events: [
			{
				category: CALIBRATION,
				start: "09:40",
				end: "10:25",
				title: "Calibración del medidor de recepción FT-101 contra probador",
				fields: [
					["Factor del medidor", "1,0003"],
					["Repetibilidad", "0,02 %"],
					["Resultado", "Dentro de tolerancia"],
				],
			},
			{
				category: EQUIPMENT,
				start: "13:30",
				end: "19:30",
				title: "Agitador en servicio para homogeneizar TK-R101",
				equipmentId: "EQP-0025",
			},
			{
				category: COMMS,
				start: "02:14",
				end: "02:39",
				title: "Pérdida del enlace SCADA con la Estación de Bombeo Río Claro",
				fields: [
					["Respaldo", "Radio VHF con el operador local"],
					["Causa", "Reinicio del enlace de fibra"],
				],
			},
			{
				category: OTHER,
				start: "05:30",
				title: "Toma de muestra de fondo en TK-E201",
				fields: [
					["Agua y sedimentos", "0,12 %"],
					["Laboratorio", "Muestra 0725-03"],
				],
			},
		],
		stoppages: [],
		works: [
			{
				workOrderId: "WO-0331",
				company: MECHANICAL,
				note: "Entrega del equipo y cierre de la orden.",
			},
			{ workOrderId: "WO-0333", company: OWN_CREW },
			{ workOrderId: "WO-0340", company: MECHANICAL },
		],
		visits: [
			{
				who: MECHANICAL,
				reason: "Mantenimiento de bombas en Portezuelo y Terminal Costa",
				people: 4,
				in: "08:30",
				out: "17:30",
			},
			{
				who: INSTRUMENTS,
				reason: "Calibración del medidor FT-101",
				people: 2,
				in: "09:10",
				out: "11:00",
			},
		],
		consumed: [210, 90, 1, 12, 3, 10],
		remarks: [
			"Turno sin novedades. Se cierra la observación OBS-0718 con el manómetro contrastado.",
		],
	},
	{
		date: "2026-07-26",
		closedBy: "OPR-0652",
		closedAt: "07:15",
		reviewedAt: "09:05",
		moves: [
			{
				kind: "REC",
				shipperId: "SHP-0073",
				to: "TK-R101",
				start: "08:30",
				end: "14:00",
				origin: 6610,
				dest: 6601,
			},
			{
				kind: "REC",
				shipperId: "SHP-0075",
				to: "TK-R102",
				start: "16:00",
				end: "21:15",
				origin: 5480,
				dest: 5478,
			},
			{
				kind: "TRF",
				from: "TK-R101",
				to: "TK-E203",
				start: "08:00",
				end: "20:30",
				vol: 12400,
				via: "ducto",
			},
			{
				kind: "OUT",
				target: "VESSEL",
				from: "TK-TERMCOSTA-03",
				start: "10:00",
				end: "23:40",
				vol: 18000,
				vessel: "B/T Caleta Serena",
			},
			{ kind: "OUT", target: "PLANT", from: "TK-E202", start: "09:00", end: "16:00", vol: 6800 },
			{
				kind: "TRF",
				from: "TK-E202",
				to: "TK-TERMCOSTA-02",
				start: "22:00",
				end: "03:00",
				vol: 5000,
			},
			{
				kind: "TRF",
				from: "TK-PORTEZUELO-02",
				to: "TK-PORTEZUELO-01",
				start: "11:00",
				end: "14:30",
				vol: 2400,
			},
		],
		events: [
			{
				category: CALIBRATION,
				start: "08:50",
				end: "09:35",
				title: "Verificación de la cinta de medición en TK-TERMCOSTA-03 antes del embarque",
				fields: [
					["Diferencia contra patrón", "1 mm"],
					["Resultado", "Conforme"],
				],
			},
			{
				category: OTHER,
				start: "12:20",
				title: "Lectura de balanza: retiro de residuos oleosos",
				fields: [
					["Peso neto", "18.640 kg"],
					["Guía", "GD-4471"],
				],
			},
			{
				category: COMMS,
				start: "22:55",
				title: "Coordinación con la agencia de la nave: término de carga y zarpe",
				fields: [["Zarpe informado", "00:30"]],
			},
			{
				category: EQUIPMENT,
				start: "04:10",
				end: "06:40",
				title: "Agitador en servicio en el estanque de despacho",
				equipmentId: "EQP-0059",
			},
		],
		stoppages: [],
		works: [
			{ workOrderId: "WO-0335", company: ELECTRICAL },
			{ workOrderId: "WO-0326", company: OWN_CREW },
		],
		visits: [
			{
				who: SURVEYOR,
				reason: "Inspección de la carga de B/T Caleta Serena",
				people: 2,
				in: "09:20",
				out: "00:10",
			},
			{
				who: ELECTRICAL,
				reason: "Mantenimiento del motor eléctrico en Vega Central",
				people: 3,
				in: "08:45",
				out: "16:20",
			},
			{
				who: "Transportes Quebrada Honda Ltda.",
				reason: "Retiro de residuos oleosos",
				people: 1,
				in: "11:40",
				out: "12:35",
			},
		],
		consumed: [220, 80, 2, 16, 1, 30],
		remarks: ["Embarque de B/T Caleta Serena terminado sin observaciones del inspector de carga."],
	},
	{
		date: "2026-07-27",
		closedBy: "OPR-0653",
		closedAt: "07:20",
		reviewedAt: "08:30",
		moves: [
			{
				kind: "REC",
				shipperId: "SHP-0073",
				to: "TK-R102",
				start: "08:15",
				end: "15:40",
				origin: 6640,
				dest: 6582,
			},
			{
				kind: "REC",
				shipperId: "SHP-0076",
				to: "TK-R101",
				start: "19:20",
				end: "23:10",
				origin: 3900,
				dest: 3897,
			},
			{
				kind: "TRF",
				from: "TK-R102",
				to: "TK-E201",
				start: "07:30",
				end: "15:10",
				vol: 5200,
				via: "ducto",
			},
			{
				kind: "TRF",
				from: "TK-R102",
				to: "TK-E201",
				start: "18:50",
				end: "23:30",
				vol: 3300,
				via: "ducto",
			},
			{ kind: "OUT", target: "PLANT", from: "TK-E203", start: "09:00", end: "15:00", vol: 5200 },
			{
				kind: "TRF",
				from: "TK-E203",
				to: "TK-TERMCOSTA-02",
				start: "23:00",
				end: "03:30",
				vol: 5000,
			},
		],
		events: [
			{
				category: EQUIPMENT,
				start: "15:10",
				title:
					"Disparo de la bomba de despacho por alta presión de llegada. Queda fuera de servicio",
				equipmentId: "EQP-0072",
				outOfService: true,
				workOrderId: "WO-0343",
				fields: [
					["Presión de llegada", "14,8 bar"],
					["Acción", "Se detiene el bombeo desde Paso Alto"],
				],
			},
			{
				category: COMMS,
				start: "15:18",
				title: "Aviso de detención a Paso Alto y a Cargador Norte S.A.",
				fields: [["Medio", "Teléfono operacional y correo"]],
			},
			{
				category: CALIBRATION,
				start: "16:30",
				end: "17:40",
				title: "Verificación extraordinaria del medidor FT-101 por diferencia de medición",
				fields: [
					["Factor del medidor", "1,0061"],
					["Resultado", "Fuera de tolerancia, se ajusta"],
				],
			},
			{
				category: OTHER,
				start: "18:50",
				title: "Se reanuda el bombeo con la bomba principal y caudal reducido",
				fields: [["Caudal", "710 m³/h"]],
			},
		],
		stoppages: [
			{
				start: "15:10",
				end: "18:50",
				planned: false,
				cause: "Disparo de la Bomba de despacho de Terminal Costa por alta presión de llegada",
				workOrderId: "WO-0343",
			},
		],
		works: [
			{ workOrderId: "WO-0343", company: MECHANICAL, note: "Diagnóstico: sello mecánico dañado." },
			{ workOrderId: "WO-0328", company: MECHANICAL, note: "Orden terminada." },
			{ workOrderId: "WO-0329", company: MECHANICAL, note: "Orden terminada." },
		],
		visits: [
			{
				who: MECHANICAL,
				reason: "Atención de la falla de la bomba de despacho",
				people: 5,
				in: "16:05",
				out: "22:40",
			},
			{
				who: INSTRUMENTS,
				reason: "Verificación del medidor FT-101",
				people: 2,
				in: "16:10",
				out: "18:15",
			},
		],
		consumed: [150, 310, 2, 18, 4, 60],
		remarks: [
			"La recepción de Cargador Norte S.A. cierra con una diferencia de medición sobre la tolerancia. Se ajusta el medidor FT-101 y se informa al cargador.",
			"Se levanta la observación OBS-0724 por goteo en TK-E203.",
		],
	},
	{
		date: "2026-07-28",
		closedBy: "OPR-0654",
		closedAt: "07:05",
		reviewedAt: "08:45",
		moves: [
			{
				kind: "REC",
				shipperId: "SHP-0074",
				to: "TK-R101",
				start: "08:00",
				end: "13:30",
				origin: 6350,
				dest: 6346,
			},
			{
				kind: "REC",
				shipperId: "SHP-0075",
				to: "TK-R102",
				start: "14:30",
				end: "20:10",
				origin: 6480,
				dest: 6476,
			},
			{
				kind: "TRF",
				from: "TK-R101",
				to: "TK-E202",
				start: "08:20",
				end: "21:00",
				vol: 13200,
				via: "ducto",
			},
			{ kind: "OUT", target: "PLANT", from: "TK-E201", start: "09:00", end: "17:00", vol: 7000 },
			{
				kind: "TRF",
				from: "TK-E201",
				to: "TK-TERMCOSTA-02",
				start: "21:30",
				end: "02:40",
				vol: 5000,
			},
			{
				kind: "TRF",
				from: "TK-VEGACENTRAL-02",
				to: "TK-VEGACENTRAL-01",
				start: "10:00",
				end: "12:00",
				vol: 1900,
			},
		],
		events: [
			{
				category: CALIBRATION,
				start: "09:15",
				end: "10:05",
				title: "Calibración de seguimiento del medidor FT-101 después del ajuste",
				fields: [
					["Factor del medidor", "1,0002"],
					["Resultado", "Dentro de tolerancia"],
				],
			},
			{
				category: EQUIPMENT,
				start: "12:40",
				end: "18:10",
				title: "Agitador en servicio para homogeneizar TK-R102",
				equipmentId: "EQP-0026",
			},
			{
				category: OTHER,
				start: "06:10",
				title: "Medición con cinta de TK-VEGACENTRAL-02 para el cierre",
				fields: [["Motivo", "Transmisor de nivel intermitente (OBS-0721)"]],
			},
		],
		stoppages: [],
		works: [
			{
				workOrderId: "WO-0343",
				company: MECHANICAL,
				note: "Desarme de la bomba. Se pide el sello al proveedor.",
			},
			{ workOrderId: "WO-0334", company: OWN_CREW },
		],
		visits: [
			{
				who: MECHANICAL,
				reason: "Reparación de la bomba de despacho",
				people: 4,
				in: "08:20",
				out: "17:45",
			},
			{
				who: INSTRUMENTS,
				reason: "Calibración de seguimiento del medidor FT-101",
				people: 2,
				in: "08:50",
				out: "10:30",
			},
		],
		consumed: [230, 110, 1, 13, 2, 20],
		remarks: ["El medidor FT-101 queda dentro de tolerancia después del ajuste."],
	},
	{
		date: "2026-07-29",
		closedBy: "OPR-0650",
		closedAt: "07:12",
		reviewedAt: "08:50",
		moves: [
			{
				kind: "REC",
				shipperId: "SHP-0076",
				to: "TK-R102",
				start: "08:10",
				end: "13:00",
				origin: 6200,
				dest: 6195,
			},
			{
				kind: "REC",
				shipperId: "SHP-0073",
				to: "TK-R101",
				start: "14:00",
				end: "19:40",
				origin: 6050,
				dest: 6043,
			},
			{
				kind: "TRF",
				from: "TK-R102",
				to: "TK-E203",
				start: "12:00",
				end: "23:00",
				vol: 11000,
				via: "ducto",
			},
			{ kind: "OUT", target: "PLANT", from: "TK-E202", start: "09:00", end: "17:00", vol: 7200 },
			{
				kind: "TRF",
				from: "TK-E202",
				to: "TK-TERMCOSTA-02",
				start: "22:00",
				end: "03:10",
				vol: 5000,
			},
		],
		events: [
			{
				category: EQUIPMENT,
				start: "13:25",
				title: "Bomba de reserva no parte en la prueba semanal. Queda fuera de servicio",
				equipmentId: "EQP-0056",
				outOfService: true,
				workOrderId: "WO-0341",
				fields: [["Falla", "Protección térmica del motor"]],
			},
			{
				category: COMMS,
				start: "09:45",
				title: "Aviso a los cargadores de la detención programada de 10:00 a 12:00",
				fields: [["Medio", "Correo y teléfono operacional"]],
			},
			{
				category: OTHER,
				start: "16:20",
				title: "Recepción en bodega de aditivo reductor de fricción",
				fields: [
					["Cantidad", "2.000 L"],
					["Guía", "GD-4502"],
				],
			},
		],
		stoppages: [
			{
				start: "10:00",
				end: "12:00",
				planned: true,
				cause: "Mantenimiento preventivo de la Bomba Principal de Vega Central",
				workOrderId: "WO-0333",
			},
		],
		works: [
			{
				workOrderId: "WO-0333",
				company: OWN_CREW,
				note: "Cambio de rodamientos con la línea detenida.",
			},
			{
				workOrderId: "WO-0341",
				company: ELECTRICAL,
				note: "Se abre la orden por la falla en la prueba.",
			},
			{ workOrderId: "WO-0343", company: MECHANICAL },
		],
		visits: [
			{
				who: ELECTRICAL,
				reason: "Revisión del motor de la bomba de reserva",
				people: 3,
				in: "14:30",
				out: "18:20",
			},
			{
				who: MECHANICAL,
				reason: "Reparación de la bomba de despacho",
				people: 3,
				in: "08:30",
				out: "17:00",
			},
			{
				who: "Distribuidora Química Llano Grande SpA",
				reason: "Entrega de aditivo en bodega",
				people: 2,
				in: "16:00",
				out: "16:50",
			},
		],
		consumed: [170, 120, 1, 12, 5, 20],
		remarks: ["Se cierra la observación OBS-0724 con el sello de la válvula reemplazado."],
	},
	{
		date: "2026-07-30",
		closedBy: "OPR-0651",
		closedAt: "07:09",
		reviewedAt: "08:38",
		moves: [
			{
				kind: "REC",
				shipperId: "SHP-0075",
				to: "TK-R101",
				start: "08:00",
				end: "13:10",
				origin: 6280,
				dest: 6277,
			},
			{
				kind: "REC",
				shipperId: "SHP-0074",
				to: "TK-R102",
				start: "15:00",
				end: "20:20",
				origin: 5990,
				dest: 5988,
			},
			{
				kind: "TRF",
				from: "TK-R101",
				to: "TK-E201",
				start: "08:30",
				end: "20:40",
				vol: 12300,
				via: "ducto",
			},
			{ kind: "OUT", target: "PLANT", from: "TK-E203", start: "09:00", end: "17:00", vol: 7100 },
			{
				kind: "TRF",
				from: "TK-E203",
				to: "TK-TERMCOSTA-02",
				start: "21:00",
				end: "02:00",
				vol: 5000,
			},
			{
				kind: "TRF",
				from: "TK-RIOCLARO-02",
				to: "TK-RIOCLARO-01",
				start: "13:00",
				end: "16:00",
				vol: 2100,
			},
		],
		events: [
			{
				category: CALIBRATION,
				start: "10:30",
				end: "11:10",
				title: "Contraste del termómetro de TK-R101 con patrón",
				fields: [
					["Diferencia", "0,2 °F"],
					["Resultado", "Conforme"],
				],
			},
			{
				category: EQUIPMENT,
				start: "14:00",
				end: "19:00",
				title: "Agitador en servicio para homogeneizar TK-R101",
				equipmentId: "EQP-0025",
			},
			{
				category: COMMS,
				start: "23:40",
				end: "23:52",
				title: "Corte breve del enlace SCADA con la Estación de Bombeo Portezuelo",
				fields: [["Respaldo", "Radio VHF con el operador local"]],
			},
		],
		stoppages: [],
		works: [
			{ workOrderId: "WO-0337", company: ELECTRICAL, note: "Queda en espera de repuesto." },
			{ workOrderId: "WO-0341", company: ELECTRICAL },
			{ workOrderId: "WO-0340", company: MECHANICAL },
		],
		visits: [
			{
				who: ELECTRICAL,
				reason: "Trabajos en Río Claro y en la bomba de reserva",
				people: 4,
				in: "08:15",
				out: "17:30",
			},
			{
				who: MECHANICAL,
				reason: "Mantenimiento de la bomba de despacho",
				people: 2,
				in: "08:40",
				out: "16:10",
			},
		],
		consumed: [225, 95, 1, 14, 2, 10],
		remarks: ["Se levanta la observación OBS-0727 por luminaria apagada en TK-R102."],
	},
	{
		date: "2026-07-31",
		closedBy: "OPR-0653",
		closedAt: "07:12",
		moves: [
			{
				kind: "REC",
				shipperId: "SHP-0073",
				to: "TK-R101",
				start: "08:10",
				end: "13:30",
				origin: 6340,
				dest: 6333,
			},
			{
				kind: "REC",
				shipperId: "SHP-0076",
				to: "TK-R102",
				start: "14:20",
				end: "19:50",
				origin: 6010,
				dest: 6006,
			},
			{
				kind: "TRF",
				from: "TK-R102",
				to: "TK-E202",
				start: "08:00",
				end: "20:10",
				vol: 12200,
				via: "ducto",
			},
			{ kind: "OUT", target: "PLANT", from: "TK-E201", start: "09:00", end: "17:00", vol: 7000 },
			{
				kind: "TRF",
				from: "TK-E201",
				to: "TK-TERMCOSTA-02",
				start: "20:30",
				end: "01:20",
				vol: 5000,
			},
			{
				kind: "OUT",
				target: "VESSEL",
				from: "TK-TERMCOSTA-02",
				start: "22:40",
				end: null,
				vol: 6200,
				programmed: 24000,
				vessel: "B/T Punta Brava",
			},
		],
		events: [
			{
				category: EQUIPMENT,
				start: "11:35",
				title: "Transformador de servicios con alarma de temperatura. Queda fuera de servicio",
				equipmentId: "EQP-0061",
				outOfService: true,
				workOrderId: "WO-0342",
				fields: [
					["Temperatura de aceite", "96 °C"],
					["Respaldo", "Generador de emergencia en servicio"],
				],
			},
			{
				category: CALIBRATION,
				start: "09:30",
				end: "10:15",
				title: "Calibración del medidor de recepción FT-101 contra probador",
				fields: [
					["Factor del medidor", "1,0004"],
					["Repetibilidad", "0,02 %"],
					["Resultado", "Dentro de tolerancia"],
				],
			},
			{
				category: COMMS,
				start: "21:50",
				title:
					"Coordinación con la agencia de la nave: atraque de B/T Punta Brava e inicio de carga",
				fields: [["Término estimado", "31 jul, 16:00"]],
			},
			{
				category: EQUIPMENT,
				start: "15:30",
				end: "21:30",
				title: "Agitador en servicio en el estanque de despacho",
				equipmentId: "EQP-0060",
			},
			{
				category: OTHER,
				start: "06:05",
				title: "Medición con cinta de TK-VEGACENTRAL-02 para el cierre",
				fields: [["Motivo", "Transmisor de nivel intermitente (OBS-0721)"]],
			},
		],
		stoppages: [],
		works: [
			{
				workOrderId: "WO-0342",
				company: ELECTRICAL,
				note: "Se abre la orden. Toma de muestra de aceite.",
			},
			{ workOrderId: "WO-0332", company: OWN_CREW, note: "Inicio del mantenimiento preventivo." },
			{ workOrderId: "WO-0343", company: MECHANICAL, note: "Montaje del sello nuevo." },
		],
		visits: [
			{
				who: ELECTRICAL,
				reason: "Revisión del transformador de servicios",
				people: 4,
				in: "12:20",
				out: "18:40",
			},
			{
				who: MECHANICAL,
				reason: "Reparación de la bomba de despacho",
				people: 3,
				in: "08:30",
				out: "17:10",
			},
			{
				who: SURVEYOR,
				reason: "Inspección de la carga de B/T Punta Brava",
				people: 2,
				in: "21:30",
				out: null,
			},
		],
		consumed: [215, 260, 1, 15, 2, 20],
		remarks: [
			"Carga de B/T Punta Brava en curso al cierre. El turno entrante continúa el embarque.",
			"El generador de emergencia alimenta los servicios de Terminal Costa mientras se revisa el transformador.",
		],
	},
]

/** The first scripted day only exists as the comparison base of the first report. */
export const FIRST_VISIBLE_INDEX = 1
