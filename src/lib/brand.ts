/**
 * brand.ts — product name and the standard showcase copy.
 *
 * Every user-facing mention of the product reads from here, so renaming it is
 * a one-line change. The operator itself (Ducto Andino S.A.) lives in
 * `seed/corridor.ts` with the rest of the fictional geography.
 */
import { PATRULLAJE_HABILITADO } from "@/lib/features"
import { OPERATOR } from "@/lib/seed/corridor"

export const PRODUCT_NAME = "Operación en terreno"

/** Monogram of the fictional operator, used in the sidebar mark and favicon. */
export const OPERATOR_MONOGRAM = "DA"

const PATROL_DESCRIPTION = `${OPERATOR.name} opera la ${OPERATOR.line} y verifica las rondas de patrullaje de ${OPERATOR.contractor}: presencia comprobada, evidencia en terreno y hallazgos que llegan a mantenimiento como órdenes de trabajo.`

const OPERATION_DESCRIPTION = `${OPERATOR.name} opera la ${OPERATOR.line}: estado de la línea y de los estanques, sala de control con su informe diario, mantenimiento, protección catódica y reportes de la operación.`

export const PRODUCT_DESCRIPTION = PATRULLAJE_HABILITADO
	? PATROL_DESCRIPTION
	: OPERATION_DESCRIPTION

/** Public address of the demo; link previews resolve their image against it. */
export const SITE_URL = "https://field-operation.vercel.app"

/** `<title>` pattern for every page; `%s` is the page name. */
export const TITLE_TEMPLATE = `%s — ${PRODUCT_NAME} · ${OPERATOR.name}`

/**
 * Full title for a page. Next applies `title.template` only to child
 * segments, so the root page (same segment as the layout) needs this.
 */
export function pageTitle(page: string): string {
	return TITLE_TEMPLATE.replace("%s", page)
}

/** Standard copy from the demo universe (use verbatim). */
export const DEMO_NOTICE = "Demo · Empresa ficticia · Datos simulados"
export const STUDIO_CREDIT = "Prototipo desarrollado por Ingeniería Simple"
export const STUDIO_URL = "https://ingsimple.com"
