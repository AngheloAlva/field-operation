"use client"

import { formatDayTime } from "@/lib/labels"
import { resolvePhotoUrl } from "@/lib/seed/photos"
import type { DuplicatePhotoEvidencePair } from "@/lib/store/selectors"

/**
 * «Es la misma fotografía» (§8.3 b): the reused photo and its original side by
 * side, each with its round and capture time, and the identical hash under
 * both frames — same bytes, three weeks apart.
 */
export function DuplicatePhotoEvidence({ pair }: { pair: DuplicatePhotoEvidencePair }) {
	const frames = [
		{ key: "original", title: "Registro original", use: pair.original },
		{ key: "current", title: "Reutilizada en esta ronda", use: pair.current },
	]
	return (
		<figure className="mt-3">
			<div className="grid grid-cols-2 gap-3">
				{frames.map(({ key, title, use }) => (
					<div key={key} className="min-w-0">
						{/* eslint-disable-next-line @next/next/no-img-element */}
						<img
							src={resolvePhotoUrl(use.url)}
							alt={`Fotografía de ${use.checkpointLabel} · ${title}`}
							className="aspect-[4/3] w-full rounded-lg border object-cover"
						/>
						<p className="mt-1.5 text-xs font-medium">{title}</p>
						<p className="text-muted-foreground text-[11px] leading-snug">
							{use.routeName} · {formatDayTime(use.scannedAt)}
						</p>
						<p className="mt-1">
							<code className="rounded bg-red-600/10 px-1.5 py-0.5 font-mono text-[11px] text-red-700 dark:text-red-400">
								{pair.hash.slice(0, 8)}…
							</code>
						</p>
					</div>
				))}
			</div>
			<figcaption className="text-muted-foreground mt-2 text-xs">
				Hash de imagen idéntico en ambas rondas: no es una foto parecida, es el mismo archivo.
			</figcaption>
		</figure>
	)
}
