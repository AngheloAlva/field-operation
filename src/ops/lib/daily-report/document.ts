/**
 * The formal document of the daily report: the same data written the way the
 * control room files it today, as time-stamped sentences under sections A to E.
 *
 * A movement gives two lines, one when it starts and one when it ends, with
 * its figures inside the sentence. That is the format the screen improves on;
 * the document keeps it because it is the one that gets printed and archived.
 */

import {
	formatDuration,
	formatM3,
	formatMm,
	formatNumber,
	formatSigned,
	formatTempF,
	formatTime,
} from "./format"
import { ReportCategory, type DailyReport, type TimelineEntry } from "./types"

export interface DocumentLine {
	at: string
	text: string
}

function lowerFirst(text: string): string {
	return text.charAt(0).toLowerCase() + text.slice(1)
}

function movementLines(entry: TimelineEntry): DocumentLine[] {
	const from = entry.levels[0]
	const to = entry.levels[entry.levels.length - 1]
	const conditions = `T°: ${formatTempF(entry.temperatureF ?? 0)}, API: ${formatNumber(entry.apiGravity ?? 0, 1)}`
	let start: string
	let end: string

	if (entry.category === ReportCategory.RECEPTION) {
		start = `Se inicia recepción desde ${entry.origin} hasta ${to.tag} por: ${formatM3(entry.originM3 ?? 0)}, HI: ${formatMm(to.startMm)}, ${conditions}.`
		end = `Termina recepción desde ${entry.origin} en ${to.tag}. Recibido: ${formatM3(entry.netM3 ?? 0)}, HF: ${formatMm(to.endMm)}. Diferencia origen-destino: ${formatSigned(entry.diffM3 ?? 0)} m³ (${formatSigned(entry.diffPct ?? 0, 2)} %).`
	} else if (entry.category === ReportCategory.TRANSFER) {
		const kind = lowerFirst(entry.title)
		start = `Se inicia ${kind} desde ${from.tag} hasta ${to.tag} por: ${formatM3(entry.netM3 ?? 0)}, HI ${from.tag}: ${formatMm(from.startMm)}, HI ${to.tag}: ${formatMm(to.startMm)}, ${conditions}.`
		end = `Termina ${kind} desde ${from.tag} hasta ${to.tag}. HF ${from.tag}: ${formatMm(from.endMm)}, HF ${to.tag}: ${formatMm(to.endMm)}.`
	} else {
		const kind = lowerFirst(entry.title)
		const planned = entry.programmedM3 ?? entry.netM3 ?? 0
		start = `Se inicia ${kind} desde ${from.tag} hacia ${entry.destination} por: ${formatM3(planned)}, HI: ${formatMm(from.startMm)}, ${conditions}.`
		end = `Termina ${kind} desde ${from.tag}. Entregado: ${formatM3(entry.netM3 ?? 0)}, HF: ${formatMm(from.endMm)}.`
	}

	const lines = [{ at: entry.startedAt, text: start }]
	if (entry.endedAt) lines.push({ at: entry.endedAt, text: end })
	return lines
}

function eventLines(entry: TimelineEntry): DocumentLine[] {
	const details = entry.fields.map((field) => `${field.label}: ${field.value}`).join(", ")
	// A title can end in an abbreviation ("S.A."); never double the period.
	const title = entry.title.replace(/\.$/, "")
	const start = { at: entry.startedAt, text: `${title}${details ? `. ${details}` : ""}.` }
	if (entry.durationMin === null || entry.endedAt === null) return [start]
	return [
		start,
		{
			at: entry.endedAt,
			text: `Término: ${lowerFirst(entry.title)} (${formatDuration(entry.durationMin)}).`,
		},
	]
}

/** Section A.1: every start and end of the day as its own time-stamped sentence. */
export function operationalLines(report: DailyReport): DocumentLine[] {
	const lines = report.timeline.flatMap((entry) =>
		entry.netM3 !== undefined ? movementLines(entry) : eventLines(entry)
	)
	for (const entry of report.timeline.filter((e) => e.inProgress)) {
		lines.push({
			at: report.periodEnd,
			text: `Continúa ${lowerFirst(entry.title)} al cierre. Entregado: ${formatM3(entry.netM3 ?? 0)}${entry.programmedM3 ? ` de ${formatM3(entry.programmedM3)}` : ""}.`,
		})
	}
	return lines.sort((a, b) => a.at.localeCompare(b.at))
}

/** Section C: entries and exits of contractors and visitors, as free text. */
export function miscLines(report: DailyReport): DocumentLine[] {
	const visits = report.visits.map((visit) => {
		const people = visit.people === 1 ? "1 persona" : `${visit.people} personas`
		const exit = visit.outAt
			? `${formatTime(visit.outAt)} se retiran.`
			: "Permanecen en planta al cierre."
		return {
			at: visit.inAt,
			text: `Ingresa personal de ${visit.who} (${people}): ${lowerFirst(visit.reason)}. // ${exit}`,
		}
	})
	return visits.sort((a, b) => a.at.localeCompare(b.at))
}
