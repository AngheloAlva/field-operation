import { describe, expect, it } from "vitest"

import { DEMO_TODAY } from "@/lib/seed/random"
import seedData from "@/ops/lib/data/seed.json"
import { BALANCE_TOLERANCE_OK, type PipelineWorld } from "@/ops/lib/domain"
import {
	buildDailyReports,
	dailyReportStoppages,
	nextDate,
	reportForDate,
	weekTrend,
} from "./build"
import { ReportCategory, ReportStatus, type DailyReport } from "./types"

const world = seedData as unknown as PipelineWorld
const reports = buildDailyReports(world)
const demoDay = reports[reports.length - 1]

/** Net change of each tank according to the movements of the log, by tank id. */
function deltasFromTimeline(report: DailyReport): Map<string, number> {
	const deltas = new Map<string, number>()
	const add = (tankId: string, volume: number) =>
		deltas.set(tankId, (deltas.get(tankId) ?? 0) + volume)
	for (const entry of report.timeline) {
		if (entry.netM3 === undefined) continue
		if (entry.category === ReportCategory.RECEPTION) add(entry.levels[0].tankId, entry.netM3)
		if (entry.category === ReportCategory.LOADING) add(entry.levels[0].tankId, -entry.netM3)
		if (entry.category === ReportCategory.TRANSFER) {
			add(entry.levels[0].tankId, -entry.netM3)
			add(entry.levels[1].tankId, entry.netM3)
		}
	}
	return deltas
}

describe("daily reports — the week", () => {
	it("has seven consecutive days ending on the demo day", () => {
		expect(reports).toHaveLength(7)
		expect(demoDay.date).toBe(DEMO_TODAY)
		for (let i = 1; i < reports.length; i++) {
			expect(reports[i].date).toBe(nextDate(reports[i - 1].date))
		}
	})

	it("covers 07:00 of the previous day to 07:00 of its date", () => {
		expect(demoDay.periodStart).toBe("2026-07-30T07:00:00.000Z")
		expect(demoDay.periodEnd).toBe("2026-07-31T07:00:00.000Z")
		for (const report of reports) {
			for (const entry of report.timeline) {
				expect(entry.startedAt >= report.periodStart).toBe(true)
				expect((entry.endedAt ?? report.periodEnd) <= report.periodEnd).toBe(true)
			}
		}
	})

	it("leaves the demo day closed by the operator and every earlier day reviewed", () => {
		expect(demoDay.status).toBe(ReportStatus.CLOSED)
		expect(demoDay.closed?.name).toBeTruthy()
		expect(demoDay.reviewed).toBeNull()
		for (const report of reports.slice(0, -1)) {
			expect(report.status).toBe(ReportStatus.REVIEWED)
			expect(report.reviewed!.at > report.closed!.at).toBe(true)
		}
	})

	it("returns the demo day for an unknown or missing date", () => {
		expect(reportForDate(reports, null)).toBe(demoDay)
		expect(reportForDate(reports, "1999-01-01")).toBe(demoDay)
		expect(reportForDate(reports, reports[2].date)).toBe(reports[2])
	})
})

describe("daily reports — stock", () => {
	it("closes the demo day on the levels the rest of the demo shows", () => {
		for (const tank of world.tanks) {
			const close = demoDay.tanks.find((t) => t.tankId === tank.id)!
			expect(close.closingM3).toBe(tank.currentLevelM3)
			expect(close.levelMm).toBe(tank.heightMm)
			expect(close.temperatureF).toBeCloseTo(tank.temperatureF, 1)
		}
		expect(demoDay.tanks).toHaveLength(world.tanks.length)
		expect(demoDay.summary.stockM3).toBe(world.tanks.reduce((sum, t) => sum + t.currentLevelM3, 0))
	})

	it("opens every day on the close of the day before", () => {
		for (let i = 1; i < reports.length; i++) {
			for (const tank of reports[i].tanks) {
				const before = reports[i - 1].tanks.find((t) => t.tankId === tank.tankId)!
				expect(tank.openingM3).toBe(before.closingM3)
			}
		}
	})

	it("explains every tank variation with the movements of the day", () => {
		for (const report of reports) {
			const deltas = deltasFromTimeline(report)
			for (const tank of report.tanks) {
				expect(tank.closingM3 - tank.openingM3).toBe(deltas.get(tank.tankId) ?? 0)
				expect(tank.deltaM3).toBe(tank.closingM3 - tank.openingM3)
			}
		}
	})

	it("keeps every tank between empty and full, during the day too", () => {
		for (const report of reports) {
			for (const tank of report.tanks) {
				expect(tank.openingM3).toBeGreaterThan(0)
				expect(tank.closingM3).toBeGreaterThan(0)
				expect(tank.closingM3).toBeLessThan(tank.capacityM3)
			}
			for (const entry of report.timeline) {
				for (const level of entry.levels) {
					const seedTank = world.tanks.find((t) => t.id === level.tankId)!
					const fullMm = (seedTank.capacityM3 * seedTank.heightMm) / seedTank.currentLevelM3
					for (const mm of [level.startMm, level.endMm]) {
						expect(mm).toBeGreaterThan(0)
						expect(mm).toBeLessThan(fullMm)
					}
				}
			}
		}
	})
})

describe("daily reports — figures", () => {
	it("ends the month's custody difference on the total of the «Diferencias» report", () => {
		const july = world.custodyDifferences.filter((c) => c.period === "2026-07")
		const total = july.reduce((sum, c) => sum + c.diffM3, 0)
		expect(demoDay.summary.monthDiffM3).toBeCloseTo(total, 2)
		for (let i = 1; i < reports.length; i++) {
			expect(reports[i].summary.monthDiffM3).toBeCloseTo(
				reports[i - 1].summary.monthDiffM3 + reports[i].summary.diffM3,
				2
			)
		}
	})

	it("programs each day with the month's programme spread over its days", () => {
		const july = world.volumeTargets.find((t) => t.period === "2026-07" && !t.shipperId)!
		expect(demoDay.summary.programM3).toBe(Math.round(july.programM3 / 31))
	})

	it("compares each day against the one before", () => {
		for (let i = 1; i < reports.length; i++) {
			expect(reports[i].previous).toEqual(reports[i - 1].summary)
		}
		expect(reports[0].previous.receivedM3).toBeGreaterThan(0)
	})

	it("feeds the trend with the seven days", () => {
		const trend = weekTrend(reports)
		expect(trend.map((p) => p.date)).toEqual(reports.map((r) => r.date))
		expect(trend.at(-1)).toMatchObject({
			receivedM3: demoDay.summary.receivedM3,
			programM3: demoDay.summary.programM3,
		})
	})
})

describe("daily reports — the days the brief asks for", () => {
	it("has a normal day with nothing to call out", () => {
		const normal = reports.filter((r) => r.attention.length === 0)
		expect(normal.length).toBeGreaterThan(0)
		expect(normal[0].summary.stoppageHours).toBe(0)
		expect(Math.abs(normal[0].summary.diffPct)).toBeLessThan(BALANCE_TOLERANCE_OK)
	})

	it("has a day with an unplanned stoppage and a custody difference over tolerance", () => {
		const bad = reports.find((r) => r.summary.unplannedStoppageHours > 0)!
		expect(bad).toBeDefined()
		const ids = bad.attention.map((item) => item.id)
		expect(ids.some((id) => id.startsWith("detencion-"))).toBe(true)
		expect(ids.some((id) => id.startsWith("diferencia-"))).toBe(true)
		const reception = bad.timeline.find(
			(e) => e.category === ReportCategory.RECEPTION && e.flagged
		)!
		expect(Math.abs(reception.diffPct!)).toBeGreaterThan(BALANCE_TOLERANCE_OK)
	})

	it("does not call out a planned stoppage", () => {
		const planned = reports.find((r) => r.stoppages.some((s) => s.planned))!
		expect(planned.summary.stoppageHours).toBeGreaterThan(0)
		expect(planned.attention.some((item) => item.id.startsWith("detencion-"))).toBe(false)
	})

	it("points every attention item at an entry or block of the same report", () => {
		for (const report of reports) {
			for (const item of report.attention) {
				const entryId = item.anchor.replace(/^entrada-/, "")
				const known =
					item.anchor.startsWith("bloque-") || report.timeline.some((e) => e.id === entryId)
				expect(known).toBe(true)
			}
		}
	})

	it("marks the loading still running at the close of the demo day", () => {
		const running = demoDay.timeline.filter((e) => e.inProgress)
		expect(running).toHaveLength(1)
		expect(running[0].endedAt).toBeNull()
		expect(running[0].programmedM3).toBeGreaterThan(running[0].netM3!)
	})

	it("keeps an open observation on every later report, counting its days", () => {
		const carried = demoDay.observations.find((o) => o.open && o.daysOpen > 3)!
		expect(carried).toBeDefined()
		expect(demoDay.attention.some((item) => item.id === `observacion-${carried.id}`)).toBe(true)
		for (const report of reports.filter((r) => r.date >= carried.raisedOn)) {
			expect(report.observations.some((o) => o.id === carried.id && o.open)).toBe(true)
		}
		const closed = reports.flatMap((r) => r.observations).find((o) => o.closedToday)!
		expect(closed.open).toBe(false)
	})
})

describe("daily reports — ties to the rest of the demo", () => {
	it("lists only work orders that exist in Mantenimiento", () => {
		for (const report of reports) {
			expect(report.works.length).toBeGreaterThan(0)
			for (const work of report.works) {
				const order = world.workOrders.find((wo) => wo.id === work.workOrderId)!
				expect(order.otNumber).toBe(work.otNumber)
				expect(work.description).toBe(order.description)
				if (order.startedAt) expect(order.startedAt < report.date).toBe(true)
			}
		}
	})

	it("counts today's open work orders like Mantenimiento does", () => {
		const open = world.workOrders.filter(
			(wo) => wo.status !== "COMPLETED" && wo.status !== "CANCELLED"
		)
		expect(demoDay.summary.openWorkOrders).toBe(open.length)
	})

	it("receives only from the shippers of the demo, into existing tanks", () => {
		const shippers = new Set(world.shippers.map((s) => s.name))
		const tanks = new Set(world.tanks.map((t) => t.id))
		for (const report of reports) {
			for (const entry of report.timeline) {
				if (entry.category === ReportCategory.RECEPTION)
					expect(shippers.has(entry.origin!)).toBe(true)
				for (const level of entry.levels) expect(tanks.has(level.tankId)).toBe(true)
			}
		}
	})

	it("takes out of service only equipment the demo already shows as not operational", () => {
		for (const report of reports) {
			for (const entry of report.timeline.filter(
				(e) => e.category === ReportCategory.EQUIPMENT && e.flagged
			)) {
				const tag = entry.fields.find((f) => f.label === "Equipo")!.value.split(" · ")[0]
				expect(world.equipment.find((e) => e.tag === tag)!.isOperational).toBe(false)
			}
		}
	})

	it("never runs out of a consumable and mentions no patrol", () => {
		for (const report of reports) {
			for (const material of report.materials) expect(material.remaining).toBeGreaterThan(0)
		}
		expect(JSON.stringify(reports)).not.toMatch(/patrull|ronda|hallazgo/i)
	})
})

describe("daily reports — other worlds and other reports", () => {
	it("hands its stoppages to the «Detenciones» report, in its month", () => {
		const stoppages = dailyReportStoppages(world)
		expect(stoppages.map((s) => [s.period, s.durationHours])).toEqual([
			["2026-07", 3.7],
			["2026-07", 2],
		])
		const reported = reports.reduce((sum, r) => sum + r.summary.stoppageHours, 0)
		expect(stoppages.reduce((sum, s) => sum + s.durationHours, 0)).toBeCloseTo(reported, 5)
	})

	it("builds nothing for a world that lacks the tanks the week was scripted for", () => {
		const other = { ...world, tanks: world.tanks.slice(0, 3) }
		expect(buildDailyReports(other)).toEqual([])
		expect(dailyReportStoppages(other)).toEqual([])
		expect(buildDailyReports({ pipelineStoppages: [] } as unknown as PipelineWorld)).toEqual([])
	})
})
