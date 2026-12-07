import { describe, expect, it, vi } from "vitest"

vi.mock("next/font/google", () => ({
	Geist: () => ({ variable: "--font-geist-sans" }),
	Geist_Mono: () => ({ variable: "--font-geist-mono" }),
}))
vi.mock("@/components/app-shell", () => ({ AppShell: () => null }))

import { metadata } from "./layout"
import { PRODUCT_DESCRIPTION, SITE_URL } from "@/lib/brand"

describe("root metadata for link previews", () => {
	it("resolves shared-image URLs against the public site", () => {
		expect(String(metadata.metadataBase)).toBe(`${SITE_URL}/`)
	})

	it("describes the demo in Spanish for Open Graph", () => {
		expect(metadata.openGraph).toMatchObject({
			type: "website",
			locale: "es_CL",
			description: PRODUCT_DESCRIPTION,
		})
	})

	it("asks for a large image card on X/Twitter", () => {
		expect(metadata.twitter).toMatchObject({ card: "summary_large_image" })
	})

	it("keeps the demo out of search indexes", () => {
		expect(metadata.robots).toMatchObject({ index: false, follow: false })
	})
})
