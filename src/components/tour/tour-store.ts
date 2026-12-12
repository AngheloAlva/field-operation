"use client"

/**
 * Guided tour: the presenter script as in-app steps. With patrol enabled it
 * follows one story across both halves of the demo: the corridor, the patrol
 * evidence, and a field finding that becomes a maintenance work order. With
 * patrol hidden (see `@/lib/features`) it walks the pipeline operation only.
 *
 * The execution ids are stable because the dataset comes from a fixed seed.
 * Only the "already seen" flag is kept in localStorage; the step lives in memory.
 */

import { create } from "zustand"

import { PATRULLAJE_HABILITADO } from "@/lib/features"

/** The impossible-speed round the tour starts from (planted case, day -5). */
export const TOUR_START_EXECUTION_ID = "exe-0278"

export const TOUR_SEEN_KEY = "field-operation:tour-seen"

export interface TourStep {
	title: string
	body: string
	href: string
}

export const PATROL_TOUR_STEPS: readonly TourStep[] = [
	{
		title: "La línea completa",
		body: "Ducto Andino opera 204 km entre la cordillera y la costa. Aquí ve las estaciones, el stock y las órdenes de trabajo de un vistazo.",
		href: "/linea",
	},
	{
		title: "Torre de control",
		body: "Las rondas de Patrullaje Sur del día y la bandeja de anomalías. Empiece por «Velocidad imposible», marcada con «Empieza aquí».",
		href: "/torre-de-control",
	},
	{
		title: "Velocidad imposible",
		body: "52 km en 12 minutos por camino de montaña. El mapa y el perfil de elevación muestran por qué esa ronda no pudo hacerse así.",
		href: `/ejecuciones/${TOUR_START_EXECUTION_ID}`,
	},
	{
		title: "Fotografía reutilizada",
		body: "En «Casos para investigar», abra la foto de exe-0282 y compárela lado a lado con la original de 21 días antes.",
		href: "/integridad",
	},
	{
		title: "Del hallazgo a la solicitud",
		body: "Esta ronda registró un hallazgo crítico. Use «Crear solicitud de trabajo» para enviarlo a mantenimiento.",
		href: "/ejecuciones/exe-0293",
	},
	{
		title: "De la solicitud a la orden de trabajo",
		body: "Cada solicitud de una estación puede pasar a Mantenimiento con «Crear OT». La solicitud queda enlazada a su orden.",
		href: "/solicitudes",
	},
	{
		title: "La orden en Mantenimiento",
		body: "Si creó la OT en el paso anterior, aquí aparece con su origen: la ronda y la solicitud de terreno. Así se sigue un hallazgo desde el campo hasta el equipo.",
		href: "/mantenimiento?tab=ordenes",
	},
]

/** The tour while patrol is hidden: the pipeline operation, start to finish. */
export const OPERATION_TOUR_STEPS: readonly TourStep[] = [
	PATROL_TOUR_STEPS[0],
	{
		title: "Sala de control",
		body: "La pantalla del turno: qué registro toca en esta hora y el control horario en una grilla que se completa con el teclado y se guarda sola. En Panorama, el movimiento de crudo en curso y el nivel de cada estanque.",
		href: "/sala-de-control",
	},
	{
		title: "Informe diario",
		body: "Lo que pasó en las últimas 24 horas: resumen del día, lo que requiere atención y el stock al cierre. «Ver como documento» muestra el formato formal que se imprime y se archiva.",
		href: "/informe-diario",
	},
	{
		title: "Mantenimiento",
		body: "Las órdenes de trabajo por estado y prioridad, con el equipo y la estación a los que pertenece cada una.",
		href: "/mantenimiento?tab=ordenes",
	},
	{
		title: "Reportes",
		body: "Presupuesto contra real, diferencias de medición, detenciones y asignación por cargador, listos para revisar el mes.",
		href: "/reportes",
	},
]

export const TOUR_STEPS: readonly TourStep[] = PATRULLAJE_HABILITADO
	? PATROL_TOUR_STEPS
	: OPERATION_TOUR_STEPS

interface TourState {
	open: boolean
	step: number
	start: () => void
	close: () => void
	goTo: (step: number) => void
}

function rememberSeen() {
	try {
		window.localStorage.setItem(TOUR_SEEN_KEY, "1")
	} catch {
		// Private mode or blocked storage: the tour simply opens again next visit.
	}
}

export function hasSeenTour(): boolean {
	try {
		return window.localStorage.getItem(TOUR_SEEN_KEY) === "1"
	} catch {
		return false
	}
}

export const useTourStore = create<TourState>((set) => ({
	open: false,
	step: 0,
	start: () => set({ open: true, step: 0 }),
	close: () => {
		rememberSeen()
		set({ open: false })
	},
	goTo: (step) => set({ step: Math.max(0, Math.min(TOUR_STEPS.length - 1, step)) }),
}))
