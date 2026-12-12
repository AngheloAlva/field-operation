/**
 * The daily report as the formal document the control room files today:
 * title, period, sections A to E in their usual order and the signature
 * block. It is the version that gets printed (letter or A4) and archived.
 */

import { formatLongDate } from "@/lib/labels"
import { OPERATOR } from "@/lib/seed/corridor"
import { MAINTENANCE_TYPE_LABELS, labelOf } from "@/ops/components/maintenance/labels"
import { miscLines, operationalLines, type DocumentLine } from "@/ops/lib/daily-report/document"
import { formatDay, formatNumber, formatStamp, formatTime } from "@/ops/lib/daily-report/format"
import {
	REPORT_STATUS_LABEL,
	type DailyReport,
	type ReportSignature,
} from "@/ops/lib/daily-report/types"

const SECTION =
	"mt-5 break-after-avoid border-b border-black/70 pb-0.5 text-[13px] font-bold tracking-wide uppercase"
const TH = "border border-black/40 bg-black/5 px-1.5 py-1 text-left font-semibold print:py-0.5"
const TD = "border border-black/40 px-1.5 py-1 align-top print:py-0.5"

function Lines({ lines, empty }: { lines: DocumentLine[]; empty: string }) {
	if (lines.length === 0) return <p className="mt-1.5">{empty}</p>
	return (
		<table className="mt-1.5 w-full border-collapse">
			<thead>
				<tr>
					<th scope="col" className={`${TH} w-14`}>
						Hora
					</th>
					<th scope="col" className={TH}>
						Novedad
					</th>
				</tr>
			</thead>
			<tbody>
				{lines.map((line, index) => (
					<tr key={index} className="break-inside-avoid">
						<td className={`${TD} tabular-nums`}>{formatTime(line.at)}</td>
						<td className={TD}>{line.text}</td>
					</tr>
				))}
			</tbody>
		</table>
	)
}

function Signature({
	title,
	signature,
	pending,
}: {
	title: string
	signature: ReportSignature | null
	pending: string
}) {
	return (
		<div className="flex flex-col">
			<div className="h-10 border-b border-black/70" />
			<p className="mt-1 font-semibold">{signature?.name ?? pending}</p>
			{signature && <p>{signature.role}</p>}
			<p className="text-black/60">
				{title}
				{signature ? ` · ${formatStamp(signature.at)}` : ""}
			</p>
		</div>
	)
}

export function DocumentView({ report }: { report: DailyReport }) {
	const half = Math.ceil(report.tanks.length / 2)
	const tankColumns = [report.tanks.slice(0, half), report.tanks.slice(half)]
	const materialHalf = Math.ceil(report.materials.length / 2)
	const materialColumns = [
		report.materials.slice(0, materialHalf),
		report.materials.slice(materialHalf),
	]

	return (
		<article
			aria-label="Informe diario en formato documento"
			className="daily-report-document mx-auto w-full max-w-[216mm] overflow-x-auto rounded-xl border bg-white px-4 py-6 text-[13px] leading-snug text-black sm:px-[14mm] sm:py-[12mm]"
		>
			<header className="border-b-2 border-black pb-2">
				<div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1">
					<div>
						<p className="text-[13px] font-bold">{OPERATOR.name}</p>
						<p>Sala de Control · {OPERATOR.line}</p>
					</div>
					<div className="sm:text-right">
						<p>
							Informe N.º <span className="font-semibold tabular-nums">{report.date}</span>
						</p>
						<p>Estado: {REPORT_STATUS_LABEL[report.status]}</p>
					</div>
				</div>
				<h1 className="mt-3 text-center text-[15px] font-bold tracking-wide uppercase">
					Informe diario de operaciones
				</h1>
				<p className="mt-0.5 text-center tabular-nums">
					Período: del {formatLongDate(report.periodStart)}, {formatTime(report.periodStart)} h, al{" "}
					{formatLongDate(report.periodEnd)}, {formatTime(report.periodEnd)} h
				</p>
			</header>

			<h2 className={SECTION}>A. Novedades</h2>
			<h3 className="mt-2 font-bold">A.1 Novedades operacionales</h3>
			<Lines lines={operationalLines(report)} empty="Sin novedades operacionales." />

			<h3 className="mt-3 break-after-avoid font-bold">
				Cierre operacional {formatTime(report.periodEnd)} h: nivel y volumen por estanque
			</h3>
			<div className="mt-1.5 grid gap-x-3 gap-y-0 sm:grid-cols-2">
				{tankColumns.map((column, columnIndex) => (
					<table
						key={columnIndex}
						className="w-full table-fixed border-collapse max-sm:not-first:-mt-px"
					>
						<colgroup>
							<col className="w-[40%]" />
							<col className="w-[20%]" />
							<col className="w-[16%]" />
							<col className="w-[24%]" />
						</colgroup>
						<thead className={columnIndex === 1 ? "max-sm:hidden" : undefined}>
							<tr>
								<th scope="col" className={TH}>
									Estanque
								</th>
								<th scope="col" className={`${TH} text-right`}>
									Nivel (mm)
								</th>
								<th scope="col" className={`${TH} text-right`}>
									T° (°F)
								</th>
								<th scope="col" className={`${TH} text-right`}>
									Volumen (m³)
								</th>
							</tr>
						</thead>
						<tbody>
							{column.map((tank) => (
								<tr key={tank.tankId} className="break-inside-avoid">
									<td className={TD}>{tank.tag}</td>
									<td className={`${TD} text-right tabular-nums`}>{formatNumber(tank.levelMm)}</td>
									<td className={`${TD} text-right tabular-nums`}>
										{formatNumber(tank.temperatureF, 1)}
									</td>
									<td className={`${TD} text-right tabular-nums`}>
										{formatNumber(tank.closingM3)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				))}
			</div>
			<p className="mt-1.5 tabular-nums">
				Stock total al cierre: <strong>{formatNumber(report.summary.stockM3)} m³</strong> (
				{formatNumber(report.summary.stockPct, 1)} % de la capacidad). Volumen recibido:{" "}
				{formatNumber(report.summary.receivedM3)} m³ de {formatNumber(report.summary.programM3)} m³
				programados.
			</p>

			<h2 className={SECTION}>B. Trabajos ejecutados</h2>
			{report.works.length === 0 ? (
				<p className="mt-1.5">Sin trabajos ejecutados.</p>
			) : (
				<table className="mt-1.5 w-full border-collapse">
					<thead>
						<tr>
							<th scope="col" className={TH}>
								Área
							</th>
							<th scope="col" className={TH}>
								Tipo
							</th>
							<th scope="col" className={TH}>
								N.º de OT
							</th>
							<th scope="col" className={TH}>
								Empresa
							</th>
							<th scope="col" className={TH}>
								Descripción
							</th>
						</tr>
					</thead>
					<tbody>
						{report.works.map((work) => (
							<tr key={work.workOrderId} className="break-inside-avoid">
								<td className={TD}>{work.area}</td>
								<td className={TD}>{labelOf(MAINTENANCE_TYPE_LABELS, work.type)}</td>
								<td className={`${TD} tabular-nums sm:whitespace-nowrap`}>{work.otNumber}</td>
								<td className={TD}>{work.company}</td>
								<td className={TD}>
									{work.description}
									{work.note ? `. ${work.note}` : ""}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}

			<h2 className={SECTION}>C. Varios</h2>
			<Lines lines={miscLines(report)} empty="Sin ingresos de personal externo." />

			<h2 className={SECTION}>D. Materiales de consumo para operaciones</h2>
			<div className="mt-1.5 grid gap-x-3 sm:grid-cols-2">
				{materialColumns.map((column, columnIndex) => (
					<table
						key={columnIndex}
						className="w-full table-fixed border-collapse max-sm:not-first:-mt-px"
					>
						<colgroup>
							<col className="w-[50%]" />
							<col className="w-[22%]" />
							<col className="w-[28%]" />
						</colgroup>
						<thead className={columnIndex === 1 ? "max-sm:hidden" : undefined}>
							<tr>
								<th scope="col" className={TH}>
									Ítem
								</th>
								<th scope="col" className={`${TH} text-right`}>
									Consumo
								</th>
								<th scope="col" className={`${TH} text-right`}>
									Stock restante
								</th>
							</tr>
						</thead>
						<tbody>
							{column.map((material) => (
								<tr key={material.item} className="break-inside-avoid">
									<td className={TD}>{material.item}</td>
									<td className={`${TD} text-right tabular-nums`}>
										{formatNumber(material.consumed)} {material.unit}
									</td>
									<td className={`${TD} text-right tabular-nums`}>
										{formatNumber(material.remaining)} {material.unit}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				))}
			</div>

			<h2 className={SECTION}>E. Observaciones</h2>
			{report.remarks.length === 0 && report.observations.length === 0 ? (
				<p className="mt-1.5">Sin observaciones.</p>
			) : (
				<ul className="mt-1.5 list-disc space-y-1 pl-4">
					{report.remarks.map((remark) => (
						<li key={remark}>{remark}</li>
					))}
					{report.observations.map((observation) => (
						<li key={observation.id} className="break-inside-avoid">
							<span className="font-semibold">
								{observation.id} ({observation.open ? "abierta" : "cerrada"}, levantada el{" "}
								{formatDay(observation.raisedOn)}):
							</span>{" "}
							{observation.text}
						</li>
					))}
				</ul>
			)}

			<footer className="mt-6 grid break-inside-avoid grid-cols-2 gap-x-10">
				<Signature
					title="Operador que cierra"
					signature={report.closed}
					pending="Informe en curso"
				/>
				<Signature
					title="Revisado por"
					signature={report.reviewed}
					pending="Pendiente de revisión"
				/>
			</footer>
		</article>
	)
}
