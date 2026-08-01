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

/** SVG data URI showing a gray frame with the photo hash. Render-time only. */
export function photoPlaceholder(hash: string): string {
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240">` +
		`<rect width="320" height="240" fill="#9ca3af"/>` +
		`<circle cx="160" cy="100" r="26" fill="#6b7280"/>` +
		`<text x="160" y="200" font-family="monospace" font-size="13" fill="#1f2937" text-anchor="middle">${hash}</text>` +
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
