"use client"

/**
 * HeroNodeGlyph — the figure drawn for each node of the crude-movement hero.
 *
 * Every glyph is monoline, drawn around a local origin at (0,0) so the caller
 * only has to translate it into place, and sized to fit inside the ring radius
 * published by HERO_GLYPH_RING_R (the status ring is drawn by the caller).
 *
 * Where a standard figure exists, it is used rather than invented: a pump is
 * the P&ID circle-and-impeller, a manifold is the gate-valve bowtie. The rest
 * (process plant, berth, vessel) are reduced silhouettes built from pieces of
 * different shape, so each one reads at a glance without becoming illustration.
 *
 * Presentational and pure: no store access, no data, no state.
 */

import { memo } from "react"
import { HeroGlyph } from "@/ops/lib/diagrams/heroLayout"

// ============================================================================
// CONSTANTS
// ============================================================================

/** Size facts a caller needs to place things around a figure it cannot measure. */
export interface HeroGlyphMetrics {
	/** Radius of the status ring — it must clear the figure's widest point. */
	ringR: number
	/**
	 * Half the figure's drawn height. Labels hang off THIS, not off ringR: the
	 * ring is sized by the figure's width, and using it for vertical spacing
	 * pushes labels of wide-but-short figures into their neighbours.
	 */
	halfH: number
}

export const HERO_GLYPH_METRICS: Record<HeroGlyph, HeroGlyphMetrics> = {
	[HeroGlyph.INLET]: { ringR: 17, halfH: 12 },
	[HeroGlyph.PUMP_STATION]: { ringR: 22, halfH: 16 },
	[HeroGlyph.MANIFOLD]: { ringR: 20, halfH: 18 },
	[HeroGlyph.REFINERY]: { ringR: 28, halfH: 20 },
	[HeroGlyph.JETTY]: { ringR: 28, halfH: 17 },
	[HeroGlyph.VESSEL]: { ringR: 26, halfH: 18 },
}

// ============================================================================
// COMPONENT
// ============================================================================

export interface HeroNodeGlyphProps {
	glyph: HeroGlyph
	isSelected: boolean
}

export const HeroNodeGlyph = memo(function HeroNodeGlyph({
	glyph,
	isSelected,
}: HeroNodeGlyphProps) {
	// Figures are drawn in ink, not in the border tokens: borders are meant to
	// separate panels, and at that contrast a silhouette reads as a smudge.
	const stroke = isSelected ? "var(--ops-warning)" : "var(--ops-ink-secondary)"
	const fill = isSelected ? "var(--ops-warning)" : "var(--ops-surface-raised)"
	/** Solid accents (impeller, arrowheads, hull) read as mass, not outline. */
	const solid = isSelected ? "var(--ops-warning)" : "var(--ops-ink-tertiary)"

	const line = {
		stroke,
		strokeWidth: 2,
		strokeLinecap: "round",
		strokeLinejoin: "round",
		fill: "none",
	} as const

	switch (glyph) {
		// ── Shipper entry: crude leaves a header into the line ──────────────
		case HeroGlyph.INLET:
			return (
				<g>
					{/* Header the branch tees off */}
					<line x1={-11} y1={-12} x2={-11} y2={12} {...line} />
					{/* Branch stub */}
					<line x1={-11} y1={0} x2={4} y2={0} {...line} />
					{/* Arrowhead — direction of custody transfer, into the system */}
					<polygon points="4,-6 14,0 4,6" fill={solid} />
				</g>
			)

		// ── Station, drawn as its transfer pump (ISA: circle + impeller)
		case HeroGlyph.PUMP_STATION:
			return (
				<g>
					<circle cx={0} cy={0} r={16} fill={fill} stroke={stroke} strokeWidth={2} />
					{/* Impeller, discharging right */}
					<polygon points="-6,-7 8,0 -6,7" fill={solid} />
				</g>
			)

		// ── Custody valve: two seats meeting at the stem (gate-valve bowtie) ────
		case HeroGlyph.MANIFOLD:
			return (
				<g>
					<polygon points="-14,-10 0,0 -14,10" fill={fill} stroke={stroke} strokeWidth={2} />
					<polygon points="14,-10 0,0 14,10" fill={fill} stroke={stroke} strokeWidth={2} />
					{/* Stem + handwheel */}
					<line x1={0} y1={0} x2={0} y2={-16} {...line} />
					<line x1={-7} y1={-16} x2={7} y2={-16} {...line} />
				</g>
			)

		// ── Process plant: a fractionating column, a storage sphere and a flare ──
		// Three different silhouettes on one grade line. Two columns side by side
		// read as letters or as a bar chart, so each piece has its own shape.
		case HeroGlyph.REFINERY:
			return (
				<g>
					{/* Fractionating column — domed head, tray rings */}
					<path
						d="M -21 16 L -21 -13 A 5.5 5.5 0 0 1 -10 -13 L -10 16 Z"
						fill={fill}
						stroke={stroke}
						strokeWidth={2}
						strokeLinejoin="round"
					/>
					<line x1={-21} y1={-6} x2={-10} y2={-6} {...line} strokeWidth={1.25} />
					<line x1={-21} y1={2} x2={-10} y2={2} {...line} strokeWidth={1.25} />
					<line x1={-21} y1={10} x2={-10} y2={10} {...line} strokeWidth={1.25} />
					{/* Run-down line from the column into the sphere */}
					<path d="M -10 -10 H 3 V -2" {...line} strokeWidth={1.5} />
					{/* Storage sphere on its legs */}
					<line x1={-2} y1={12} x2={-3} y2={16} {...line} strokeWidth={1.5} />
					<line x1={8} y1={12} x2={9} y2={16} {...line} strokeWidth={1.5} />
					<circle cx={3} cy={6} r={8} fill={fill} stroke={stroke} strokeWidth={2} />
					<path d="M -5 6 q 8 3.5 16 0" {...line} strokeWidth={1.25} />
					{/* Flare stack with its flame */}
					<line x1={19} y1={16} x2={19} y2={-7} {...line} />
					<path d="M 19 -20 q 5.5 5.5 3.5 9.5 q -3.5 4.5 -7 0 q -2 -4 3.5 -9.5 Z" fill={solid} />
					{/* Grade */}
					<line x1={-24} y1={16} x2={24} y2={16} {...line} />
				</g>
			)

		// ── Loading berth: a tanker moored at the pier, loading arm over its deck ──
		// The ship carries the meaning: a pier alone is a table on three legs.
		case HeroGlyph.JETTY:
			return (
				<g>
					{/* Pier — deck on two piles, where the line arrives */}
					<line x1={-21} y1={2} x2={-21} y2={13} {...line} />
					<line x1={-15} y1={2} x2={-15} y2={13} {...line} />
					<rect x={-24} y={-1} width={12} height={3.5} rx={1} fill={solid} />
					{/* Loading arm reaching over the tanker */}
					<path d="M -17 -1 V -12 L -6 -5" {...line} strokeWidth={1.75} />
					{/* Tanker — bridge and funnel aft, cargo deck forward */}
					<rect x={15.5} y={-13} width={3} height={6} fill={solid} />
					<rect
						x={12}
						y={-7}
						width={9}
						height={9}
						fill={fill}
						stroke={stroke}
						strokeWidth={1.75}
						strokeLinejoin="round"
					/>
					<path
						d="M -9 2 L 24 2 L 20 11 L -5 11 Z"
						fill={solid}
						stroke={stroke}
						strokeWidth={1.5}
						strokeLinejoin="round"
					/>
					{/* Water */}
					<path
						d="M -24 15.5 q 4 -3 8 0 q 4 3 8 0 q 4 -3 8 0 q 4 3 8 0 q 4 -3 8 0 q 4 3 8 0"
						{...line}
						strokeWidth={1.5}
					/>
				</g>
			)

		// ── Tanker: hull, deckhouse, mast, waterline ───────────────────────────
		case HeroGlyph.VESSEL:
			return (
				<g>
					{/* Hull — flared bow to the right, transom to the left */}
					<path
						d="M -18 -2 L 18 -2 L 12 9 L -12 9 Z"
						fill={solid}
						stroke={stroke}
						strokeWidth={1.5}
					/>
					{/* Deckhouse */}
					<rect
						x={-15}
						y={-11}
						width={9}
						height={9}
						fill={fill}
						stroke={stroke}
						strokeWidth={1.75}
					/>
					{/* Mast */}
					<line x1={-10.5} y1={-11} x2={-10.5} y2={-18} {...line} strokeWidth={1.5} />
					{/* Manifold crane amidships */}
					<line x1={4} y1={-2} x2={4} y2={-10} {...line} strokeWidth={1.5} />
					{/* Water */}
					<path d="M -20 13 q 5 -4 10 0 q 5 4 10 0 q 5 -4 10 0" {...line} strokeWidth={1.5} />
				</g>
			)
	}
})
