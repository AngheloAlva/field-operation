/**
 * Canonical topology of the line, read from the corridor.
 *
 * The five stations sit at corridor places (KP and name come from
 * `@/lib/seed/corridor`, never from literals here). Custody is measured at
 * two points: Recepción (head station, 15 °C regime) and Entrega (coastal
 * terminal, 60 °F regime). The coastal facilities (tank yard, process plant,
 * loading berth) are child nodes INSIDE Terminal Costa, not extra stations on
 * the KP axis. Consumed by the generator (to seed them) and by the validator
 * (to assert they exist).
 */

import { NodeKind, VolumeBasis } from "@/ops/lib/domain"
import { CORRIDOR } from "@/lib/seed/corridor"

/** Stable tags for the canonical stations and Terminal Costa facilities. */
export const CANONICAL_STATION_TAGS = {
	RECEPCION: "REC-PASOALTO",
	EB_PORTEZUELO: "EB-PORTEZUELO",
	EB_VEGA_CENTRAL: "EB-VEGACENTRAL",
	EB_RIO_CLARO: "EB-RIOCLARO",
	ENTREGA: "ENT-TERMCOSTA",
	PATIO_TANQUES: "PAT-TERMCOSTA",
	PLANTA_PROCESO: "PLA-TERMCOSTA",
	MUELLE: "MUE-TERMCOSTA",
} as const

/** KP of a corridor place, looked up by its name. Fails loudly if it is missing. */
export function corridorKp(name: string): number {
	const point = CORRIDOR.find((p) => p.name === name)
	if (!point) throw new Error(`Corridor place "${name}" not found`)
	return point.kp
}

/** Declarative spec for one canonical station on the KP axis. */
export interface CanonicalStationSpec {
	tag: string
	/** Display name of the station. */
	name: string
	kind: NodeKind
	/** Name of the corridor place that fixes its KP. */
	corridorName: string
	/** Short code used to derive equipment tags and work-order numbers (e.g. "PASOALTO"). */
	code: string
}

/** The five stations, in KP order. */
export const CANONICAL_STATIONS: readonly CanonicalStationSpec[] = [
	{
		tag: CANONICAL_STATION_TAGS.RECEPCION,
		name: "Estación Cabecera Paso Alto",
		kind: NodeKind.SOURCE,
		corridorName: "Paso Alto",
		code: "PASOALTO",
	},
	{
		tag: CANONICAL_STATION_TAGS.EB_PORTEZUELO,
		name: "Estación de Bombeo Portezuelo",
		kind: NodeKind.PUMP_STATION,
		corridorName: "Portezuelo",
		code: "PORTEZUELO",
	},
	{
		tag: CANONICAL_STATION_TAGS.EB_VEGA_CENTRAL,
		name: "Estación de Bombeo Vega Central",
		kind: NodeKind.PUMP_STATION,
		corridorName: "Vega Central",
		code: "VEGACENTRAL",
	},
	{
		tag: CANONICAL_STATION_TAGS.EB_RIO_CLARO,
		name: "Estación de Bombeo Río Claro",
		kind: NodeKind.PUMP_STATION,
		corridorName: "Río Claro",
		code: "RIOCLARO",
	},
	{
		tag: CANONICAL_STATION_TAGS.ENTREGA,
		name: "Terminal Costa",
		kind: NodeKind.TERMINAL,
		corridorName: "Terminal Costa",
		code: "TERMCOSTA",
	},
] as const

/** Declarative spec for a facility inside a station (shares the station's KP). */
export interface CanonicalFacilitySpec {
	tag: string
	name: string
	kind: NodeKind
	/** Tag of the station that contains the facility. */
	parentTag: string
}

/** Facilities inside Terminal Costa. They replace the crowded coastal stations. */
export const CANONICAL_FACILITIES: readonly CanonicalFacilitySpec[] = [
	{
		tag: CANONICAL_STATION_TAGS.PATIO_TANQUES,
		name: "Patio de tanques",
		kind: NodeKind.TANK,
		parentTag: CANONICAL_STATION_TAGS.ENTREGA,
	},
	{
		tag: CANONICAL_STATION_TAGS.PLANTA_PROCESO,
		name: "Planta de proceso Costa",
		kind: NodeKind.REFINERY,
		parentTag: CANONICAL_STATION_TAGS.ENTREGA,
	},
	{
		tag: CANONICAL_STATION_TAGS.MUELLE,
		name: "Muelle de embarque",
		kind: NodeKind.VESSEL,
		parentTag: CANONICAL_STATION_TAGS.ENTREGA,
	},
] as const

/** Declarative spec for one canonical custody tank. */
export interface CanonicalTankSpec {
	tag: string
	/** Tag of the canonical station that hosts the tank. */
	stationTag: string
	volumeBasis: VolumeBasis
	capacityM3: number
	/** Initial fill level as a fraction of capacity (kept within [0.2, 0.9]). */
	levelFraction: number
}

/** Canonical custody tanks: TK-R10x on the 15 °C regime, TK-E20x on the 60 °F regime. */
export const CANONICAL_TANKS: readonly CanonicalTankSpec[] = [
	{
		tag: "TK-R101",
		stationTag: CANONICAL_STATION_TAGS.RECEPCION,
		volumeBasis: VolumeBasis.C15,
		capacityM3: 30000,
		levelFraction: 0.6,
	},
	{
		tag: "TK-R102",
		stationTag: CANONICAL_STATION_TAGS.RECEPCION,
		volumeBasis: VolumeBasis.C15,
		capacityM3: 30000,
		levelFraction: 0.42,
	},
	{
		tag: "TK-E201",
		stationTag: CANONICAL_STATION_TAGS.ENTREGA,
		volumeBasis: VolumeBasis.F60,
		capacityM3: 50000,
		levelFraction: 0.55,
	},
	{
		tag: "TK-E202",
		stationTag: CANONICAL_STATION_TAGS.ENTREGA,
		volumeBasis: VolumeBasis.F60,
		capacityM3: 50000,
		levelFraction: 0.45,
	},
	{
		tag: "TK-E203",
		stationTag: CANONICAL_STATION_TAGS.ENTREGA,
		volumeBasis: VolumeBasis.F60,
		capacityM3: 50000,
		levelFraction: 0.3,
	},
] as const

/** Tag of the custody manifold valve between the 15 °C and 60 °F regimes (at Recepción). */
export const CUSTODY_MANIFOLD_TAG = "MOV-CUSTODIA"

/** Tag of the deliberately locked-out pump at Terminal Costa (seeds a LOTO node, MV-5). */
export const CANONICAL_LOCKED_PUMP_TAG = "J-TERMCOSTA-00"
