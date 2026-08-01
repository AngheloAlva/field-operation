/**
 * Plain-language explanations of integrity flags (§6.2): what the evidence is
 * and why it is suspicious, written for a non-technical supervisor. Pure
 * mapping — no I/O, no formatting of dates or numbers.
 */
import type { FlagType, IntegrityFlag } from "@/lib/domain/types"

export interface FlagExplanation {
	/** Plain-Spanish headline a supervisor understands at a glance. */
	title: string
	/** Why this evidence is suspicious, in plain Spanish. */
	explanation: string
	/** The concrete observed evidence, verbatim from the flag detail. */
	evidence: string
}

/** Supervisor-facing prose per flag type. Exported for exhaustiveness checks. */
export const FLAG_EXPLANATIONS: Record<FlagType, Omit<FlagExplanation, "evidence">> = {
	OUT_OF_GEOFENCE: {
		title: "Registro lejos del punto de control",
		explanation:
			"El teléfono estaba más lejos del punto de lo que permite la tolerancia definida. " +
			"La visita pudo registrarse sin llegar realmente al lugar.",
	},
	POOR_GPS_ACCURACY: {
		title: "Señal de ubicación demasiado imprecisa",
		explanation:
			"La lectura de ubicación tiene un margen de error tan amplio que no sirve como " +
			"prueba de presencia en el punto. El registro existe, pero no demuestra dónde se hizo.",
	},
	IMPOSSIBLE_SPEED: {
		title: "Desplazamiento físicamente imposible",
		explanation:
			"Entre dos registros consecutivos el tiempo transcurrido no alcanza para recorrer " +
			"esa distancia por camino. Al menos uno de los dos registros no se hizo donde se declaró.",
	},
	OUT_OF_ORDER: {
		title: "Recorrido en un orden distinto al planificado",
		explanation:
			"Los puntos se registraron en una secuencia que no corresponde a la ruta definida. " +
			"Puede indicar un desvío real o registros hechos a conveniencia y no durante el recorrido.",
	},
	MOCK_LOCATION: {
		title: "Ubicación falsificada por el dispositivo",
		explanation:
			"El teléfono informó que su posición provenía de una aplicación de ubicación simulada " +
			"y no del sensor real. Es un intento directo de engañar el registro de presencia.",
	},
	DUPLICATE_PHOTO: {
		title: "Fotografía reutilizada de otra ronda",
		explanation:
			"La imagen adjunta es exactamente el mismo archivo ya presentado en una ronda anterior. " +
			"No se tomó una fotografía nueva en esta visita, así que la evidencia no corresponde al momento declarado.",
	},
	TOO_FAST: {
		title: "Ronda completada en un tiempo improbable",
		explanation:
			"La ronda se cerró en mucho menos tiempo del que toma recorrerla e inspeccionar cada punto. " +
			"Sugiere pasadas por los puntos sin realizar la inspección.",
	},
	MISSED_CHECKPOINT: {
		title: "Punto de control sin visita",
		explanation:
			"La ronda se declaró completa, pero este punto no tiene ningún registro. " +
			"El tramo correspondiente quedó sin patrullar y sin evidencia.",
	},
}

/** Converts an engine flag into supervisor-facing prose plus its evidence. */
export function explainFlag(flag: Pick<IntegrityFlag, "type" | "detail">): FlagExplanation {
	return { ...FLAG_EXPLANATIONS[flag.type], evidence: flag.detail }
}
