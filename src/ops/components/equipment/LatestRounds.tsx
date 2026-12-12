/**
 * LatestRounds — patrol rounds that most recently passed a station.
 *
 * Presentational: the page computes the rounds (src/integration/rounds.ts) and
 * the person-name lookup. Each row links to the execution detail.
 */

import Link from "next/link"
import type { StationRound } from "@/integration/rounds"
import { EXECUTION_STATUS_LABEL, formatDayTime } from "@/lib/labels"
import { InstrumentBezel } from "@/ops/components/shared/InstrumentBezel"

interface LatestRoundsProps {
	/** Short station name, e.g. "Río Claro". */
	stationName: string
	rounds: readonly StationRound[]
	/** Person id → display name. */
	people: ReadonlyMap<string, string>
}

export function LatestRounds({ stationName, rounds, people }: LatestRoundsProps) {
	return (
		<InstrumentBezel
			label={`Últimas rondas en ${stationName}`}
			sublabel={rounds.length > 0 ? `${rounds.length} registradas` : undefined}
		>
			{rounds.length === 0 ? (
				<p className="text-muted-foreground px-4 py-6 text-center text-[13px]">
					Sin rondas registradas en esta estación
				</p>
			) : (
				<ul className="divide-y">
					{rounds.map((round) => (
						<li key={round.executionId}>
							<Link
								href={`/ejecuciones/${round.executionId}`}
								className="hover:bg-muted/40 flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 transition-colors"
							>
								<span className="flex min-w-0 flex-col gap-0.5">
									<span className="font-mono text-[13px] font-medium tabular-nums">
										{round.executionId}
										<span className="text-muted-foreground font-normal">
											{" · "}
											{formatDayTime(round.scannedAt)}
										</span>
									</span>
									<span className="text-muted-foreground text-[13px]">
										{round.checkpointLabel} · {people.get(round.assigneeId) ?? round.assigneeId}
									</span>
								</span>
								<span className="text-[13px] font-medium">
									{EXECUTION_STATUS_LABEL[round.status]}
								</span>
							</Link>
						</li>
					))}
				</ul>
			)}
		</InstrumentBezel>
	)
}
