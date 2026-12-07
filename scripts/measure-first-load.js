/**
 * First-load measurement for the demo (guide 02 §2), run through the Playwright
 * MCP `browser_run_code` tool against a production server:
 *
 *   pnpm build && pnpm start -p 3123
 *
 * Profiles: "desktop" = Fast 4G-like network (9 Mbps down, 1.5 Mbps up,
 * 60 ms RTT), no CPU slowdown; "phone" = same network, 4× CPU slowdown.
 * Cache is disabled, so every run is a cold load. Each route runs 3 times and
 * the median is reported.
 *
 * Metrics, in ms from navigation start (median of the runs):
 * - fcp: first contentful paint
 * - hydrated: React has hydrated the page's key element (it carries a
 *   __reactFiber key) — the page answers clicks from here on
 * - map: the MapLibre canvas exists (torre de control only)
 * - tiles: the last basemap tile (Carto) has arrived (torre de control only)
 * - longTasks: total main-thread long-task time (≥50 ms tasks)
 * - jsKB: JavaScript transferred (compressed) before hydration; Next's prefetch
 *   of linked routes afterwards is excluded
 */
;// The Playwright MCP runner evaluates this file as one bare function expression.
// eslint-disable-next-line @typescript-eslint/no-unused-expressions
async (page) => {
	const BASE = "http://localhost:3123"
	const ROUTES = {
		"/torre-de-control": "a[href='/ejecuciones/exe-0278']",
		"/linea": "section[aria-label='Estado de la línea']",
	}
	const PROFILES = { desktop: 1, phone: 4 }
	const RUNS = 3

	const cdp = await page.context().newCDPSession(page)
	await cdp.send("Network.enable")
	await cdp.send("Network.setCacheDisabled", { cacheDisabled: true })
	await cdp.send("Network.emulateNetworkConditions", {
		offline: false,
		latency: 60,
		downloadThroughput: (9 * 1024 * 1024) / 8,
		uploadThroughput: (1.5 * 1024 * 1024) / 8,
	})
	await page.addInitScript((selectors) => {
		window.__m = { longTasks: 0, hydrated: 0, map: 0 }
		try {
			new PerformanceObserver((list) => {
				for (const e of list.getEntries()) window.__m.longTasks += e.duration
			}).observe({ type: "longtask", buffered: true })
		} catch {}
		const tick = () => {
			const m = window.__m
			if (!m.hydrated) {
				for (const sel of selectors) {
					const el = document.querySelector(sel)
					if (el && Object.keys(el).some((k) => k.startsWith("__reactFiber")))
						m.hydrated = performance.now()
				}
			}
			if (!m.map && document.querySelector("canvas.maplibregl-canvas")) m.map = performance.now()
			if (!m.hydrated || (location.pathname.includes("torre") && !m.map)) setTimeout(tick, 10)
		}
		tick()
	}, Object.values(ROUTES))

	const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
	const out = []
	for (const [profile, rate] of Object.entries(PROFILES)) {
		await cdp.send("Emulation.setCPUThrottlingRate", { rate })
		await page.setViewportSize(
			profile === "phone" ? { width: 393, height: 852 } : { width: 1440, height: 900 }
		)
		for (const route of Object.keys(ROUTES)) {
			const runs = []
			for (let i = 0; i < RUNS; i++) {
				await page.goto("about:blank")
				await page.goto(BASE + route, { waitUntil: "commit" })
				await page.waitForFunction(() => window.__m && window.__m.hydrated > 0, null, {
					timeout: 60000,
					polling: 50,
				})
				await page.waitForTimeout(3000)
				runs.push(
					await page.evaluate(() => {
						const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0
						const jsKB =
							performance
								.getEntriesByType("resource")
								.filter((r) => r.name.endsWith(".js") && r.responseEnd <= window.__m.hydrated)
								.reduce((sum, r) => sum + r.transferSize, 0) / 1024
						const tiles = performance
							.getEntriesByType("resource")
							.filter((r) => r.name.includes("cartocdn"))
							.reduce((last, r) => Math.max(last, r.responseEnd), 0)
						return {
							fcp,
							hydrated: window.__m.hydrated,
							map: window.__m.map,
							tiles,
							longTasks: window.__m.longTasks,
							jsKB,
						}
					})
				)
			}
			const m = (k) => Math.round(median(runs.map((r) => r[k])))
			out.push(
				`${profile.padEnd(7)} ${route.padEnd(18)} fcp=${m("fcp")} hydrated=${m("hydrated")} map=${m("map")} tiles=${m("tiles")} longTasks=${m("longTasks")}ms js=${m("jsKB")}KB`
			)
		}
	}
	await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 })
	await cdp.send("Network.emulateNetworkConditions", {
		offline: false,
		latency: 0,
		downloadThroughput: -1,
		uploadThroughput: -1,
	})
	await cdp.send("Network.setCacheDisabled", { cacheDisabled: false })
	return out.join("\n")
}
