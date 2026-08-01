/**
 * Deterministic randomness for the seed generator.
 *
 * Seed code NEVER uses Math.random or Date.now: the dataset must be
 * byte-identical on server and client, and across invocations. "Today" is a
 * fixed anchor date, not the wall clock.
 */

/** Fixed demo anchor date. Every seeded timeline ends at this day. */
export const DEMO_TODAY = "2026-07-31"

/** mulberry32 — tiny, fast, deterministic 32-bit PRNG. Returns [0, 1). */
export function mulberry32(seed: number): () => number {
	let a = seed >>> 0
	return () => {
		a = (a + 0x6d2b79f5) | 0
		let t = Math.imul(a ^ (a >>> 15), 1 | a)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

export interface Rng {
	/** Uniform float in [0, 1). */
	next(): number
	/** Uniform float in [min, max). */
	float(min: number, max: number): number
	/** Uniform integer in [min, max], inclusive. */
	int(min: number, max: number): number
	/** Uniform pick from a non-empty array. */
	pick<T>(items: readonly T[]): T
	/** True with probability p. */
	chance(p: number): boolean
	/** Lowercase hex string of the given length. */
	hex(length: number): string
}

export function createRng(seed: number): Rng {
	const next = mulberry32(seed)
	const rng: Rng = {
		next,
		float: (min, max) => min + next() * (max - min),
		int: (min, max) => Math.floor(min + next() * (max - min + 1)),
		pick: (items) => items[Math.floor(next() * items.length)],
		chance: (p) => next() < p,
		hex: (length) => {
			let out = ""
			for (let i = 0; i < length; i++) out += Math.floor(next() * 16).toString(16)
			return out
		},
	}
	return rng
}
