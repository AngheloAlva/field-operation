/**
 * Report catalog — the single ordered source of truth for the report pages.
 * The /reportes index and the ReportNav stepper both read this list so their
 * order and metadata never drift apart. Only built pages are listed.
 */

export interface ReportCard {
	href: string
	title: string
	description: string
	scope: string
}

/**
 * The daily report of the control room has its own place in the sidebar; the
 * index links to it next to the monthly reports. It is not part of
 * REPORT_CARDS, so the previous/next stepper stays inside /reportes.
 */
export const DAILY_REPORT_CARD: ReportCard = {
	href: "/informe-diario",
	title: "Informe diario",
	description:
		"Lo que pasó en la Sala de Control en las últimas 24 horas: resumen del día, lo que requiere atención, stock al cierre, novedades, trabajos y personal en planta. Incluye el documento formal para imprimir.",
	scope: "Diario · 07:00 a 07:00",
}

/** Where the period analysis lives; the custody chip of the line diagram links to it. */
export const OPERATION_REPORT_PATH = "/reportes/operacion"

export const REPORT_CARDS: ReportCard[] = [
	{
		href: "/reportes/asignacion",
		title: "Asignación",
		description:
			"Volúmenes recibidos en Recepción y entregados en Entrega por cargador, con participación sobre el total y diferencia en tránsito.",
		scope: "Mensual · por cargador",
	},
	{
		href: "/reportes/presupuesto",
		title: "Presupuesto vs real",
		description:
			"Serie mensual de presupuesto, programa y volumen real con cumplimiento y desviación por mes.",
		scope: "Serie 12 meses",
	},
	{
		href: "/reportes/diferencias",
		title: "Diferencias de custodia",
		description:
			"Diferencias entre Recepción y Entrega por cargador: volumen en origen y destino, diferencia en m³ y %, con vista mensual y acumulado del año.",
		scope: "Mensual · acumulado del año",
	},
	{
		href: "/reportes/detenciones",
		title: "Detenciones de línea",
		description:
			"Eventos de detención del ducto con horas detenidas por mes y desglose por responsable (operador, cargador o compartida).",
		scope: "Eventos · por mes",
	},
	{
		href: OPERATION_REPORT_PATH,
		title: "Balance y custodia del período",
		description:
			"Balance por hora de entradas, salidas y variación de stock, cumplimiento del programa por cargador y diferencia de custodia entre la recepción y la entrega.",
		scope: "Período en curso",
	},
]
