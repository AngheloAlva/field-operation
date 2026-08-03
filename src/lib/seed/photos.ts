/**
 * Local photo placeholders. No external services and no stored image bytes:
 * the seed persists only hash-like tokens (`photo://<hash>`), and the UI
 * resolves them to a self-contained SVG data URI at display time.
 */

const PHOTO_URL_SCHEME = "photo://"

/** Compact hash-like token stored in `photoUrls`. */
export function photoUrl(hash: string): string {
	return `${PHOTO_URL_SCHEME}${hash}`
}

/** Extracts the hash from a `photo://<hash>` token, or null. */
export function photoHashFromUrl(url: string): string | null {
	return url.startsWith(PHOTO_URL_SCHEME) ? url.slice(PHOTO_URL_SCHEME.length) : null
}

/**
 * SVG data URI with a deterministic field scene derived from the hash: same
 * hash, same ridgelines — which is exactly what makes a reused photo VISIBLY
 * identical in the duplicate-evidence comparison. Render-time only.
 */
export function photoPlaceholder(hash: string): string {
	// Nibble reader over the hash characters; pure function of the hash.
	const nibble = (i: number): number => parseInt(hash[i % hash.length] ?? "8", 16)

	const ridge = (offset: number, base: number, amp: number): string => {
		const points: string[] = ["0,240"]
		for (let i = 0; i <= 8; i++) {
			points.push(`${i * 40},${base - nibble(offset + i) * amp}`)
		}
		points.push("320,240")
		return points.join(" ")
	}

	const sunX = 46 + nibble(0) * 15
	const sunY = 38 + nibble(1) * 2
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240">` +
		`<rect width="320" height="240" fill="#e4e7eb"/>` +
		`<circle cx="${sunX}" cy="${sunY}" r="14" fill="#fafaf9" stroke="#d6d3d1"/>` +
		`<polygon points="${ridge(2, 150, 4)}" fill="#b3aea6"/>` +
		`<polygon points="${ridge(7, 190, 3)}" fill="#8a847b"/>` +
		`<rect y="208" width="320" height="32" fill="#6d675f"/>` +
		`<text x="12" y="230" font-family="monospace" font-size="11" fill="#f5f5f4">${hash}</text>` +
		`</svg>`
	return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

/**
 * Resolves any seeded photo URL to something an `<img>` can render:
 * `photo://<hash>` tokens become placeholder data URIs; other URLs pass through.
 */
export function resolvePhotoUrl(url: string): string {
	const hash = photoHashFromUrl(url)
	return hash === null ? url : photoPlaceholder(hash)
}
