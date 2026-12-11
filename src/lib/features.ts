/**
 * features.ts — the one switch that shows or hides the patrol half of the demo.
 *
 * With the switch off the patrol code stays in the repository, but nothing of
 * it is reachable: the sidebar drops its entries, the routes redirect to the
 * line view (see `next.config.ts`), and the operations pages hide their links
 * to rounds and findings. Flip it back to `true` to bring everything back.
 *
 * This module has no imports on purpose: `next.config.ts` reads it too.
 */

export const PATRULLAJE_HABILITADO = false

/** Where a hidden route sends the visitor. */
export const PATROL_FALLBACK_ROUTE = "/linea"

/**
 * Routes that only serve patrol. Formularios and Puntos y rutas edit patrol
 * checklists, checkpoints and routes, so they hide with the rest.
 */
export const PATROL_ROUTES = [
	"/torre-de-control",
	"/ejecuciones",
	"/integridad",
	"/solicitudes",
	"/terreno",
	"/formularios",
	"/admin",
] as const

/** True when the path is a patrol route or sits under one. */
export function isPatrolPath(pathname: string): boolean {
	return PATROL_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`))
}

export interface RouteRedirect {
	source: string
	destination: string
	permanent: boolean
}

/**
 * Redirects for `next.config.ts`. Temporary on purpose: the routes come back
 * when the switch does, so browsers must not remember the redirect.
 */
export function patrolRedirects(enabled: boolean = PATRULLAJE_HABILITADO): RouteRedirect[] {
	if (enabled) return []
	return PATROL_ROUTES.flatMap((route) => [
		{ source: route, destination: PATROL_FALLBACK_ROUTE, permanent: false },
		{ source: `${route}/:path*`, destination: PATROL_FALLBACK_ROUTE, permanent: false },
	])
}
