import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import "./globals.css"

import { AppShell } from "@/components/app-shell"
import { PRODUCT_DESCRIPTION, PRODUCT_NAME, SITE_URL, TITLE_TEMPLATE } from "@/lib/brand"
import { OPERATOR } from "@/lib/seed/corridor"
import { THEME_INIT_SCRIPT } from "@/lib/theme"

const geistSans = Geist({
	variable: "--font-geist-sans",
	subsets: ["latin"],
})

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
})

const SHARE_TITLE = `${PRODUCT_NAME} — ${OPERATOR.name}`

export const metadata: Metadata = {
	metadataBase: new URL(SITE_URL),
	// Showcase demos stay out of search results; the studio site is what gets indexed.
	robots: { index: false, follow: false },
	title: {
		default: SHARE_TITLE,
		template: TITLE_TEMPLATE,
	},
	description: PRODUCT_DESCRIPTION,
	// The shared image is the daily report of the control room: app/opengraph-image.png and
	// app/twitter-image.png (file conventions, inherited by every route).
	openGraph: {
		type: "website",
		locale: "es_CL",
		siteName: PRODUCT_NAME,
		title: SHARE_TITLE,
		description: PRODUCT_DESCRIPTION,
	},
	twitter: {
		card: "summary_large_image",
		title: SHARE_TITLE,
		description: PRODUCT_DESCRIPTION,
	},
}

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	return (
		// The theme class is set on <html> before hydration, so React must not flag the difference.
		<html
			lang="es-CL"
			className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
			suppressHydrationWarning
		>
			<head>
				<script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
			</head>
			<body className="min-h-full">
				<AppShell>{children}</AppShell>
			</body>
		</html>
	)
}
