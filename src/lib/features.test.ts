import { describe, expect, it } from "vitest"

import {
	isPatrolPath,
	PATROL_FALLBACK_ROUTE,
	PATROL_ROUTES,
	PATRULLAJE_HABILITADO,
	patrolRedirects,
} from "./features"

describe("patrol switch", () => {
	it("ships turned off", () => {
		expect(PATRULLAJE_HABILITADO).toBe(false)
	})

	it("redirects every patrol route and its children to the line view while off", () => {
		const redirects = patrolRedirects(false)
		for (const route of PATROL_ROUTES) {
			expect(redirects).toContainEqual({
				source: route,
				destination: PATROL_FALLBACK_ROUTE,
				permanent: false,
			})
			expect(redirects).toContainEqual({
				source: `${route}/:path*`,
				destination: PATROL_FALLBACK_ROUTE,
				permanent: false,
			})
		}
		expect(PATROL_FALLBACK_ROUTE).toBe("/linea")
	})

	it("covers the routes named in the brief plus the two patrol-only settings pages", () => {
		expect([...PATROL_ROUTES].sort()).toEqual(
			[
				"/admin",
				"/ejecuciones",
				"/formularios",
				"/integridad",
				"/solicitudes",
				"/terreno",
				"/torre-de-control",
			].sort()
		)
	})

	it("adds no redirect when patrol is on", () => {
		expect(patrolRedirects(true)).toEqual([])
	})

	it("recognises patrol paths, nested ones included, and nothing else", () => {
		expect(isPatrolPath("/ejecuciones/exe-0278")).toBe(true)
		expect(isPatrolPath("/admin")).toBe(true)
		expect(isPatrolPath("/linea")).toBe(false)
		expect(isPatrolPath("/administracion")).toBe(false)
	})
})
