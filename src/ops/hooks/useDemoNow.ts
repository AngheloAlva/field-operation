"use client"

/**
 * useDemoNow — the demo clock for components, truncated to the minute.
 *
 * Server render and hydration see the instant the demo opens at
 * (DEMO_START_ISO); after that the value follows the running clock and only
 * changes once a minute, so subscribers re-render at most that often.
 */

import { useSyncExternalStore } from "react"
import { DEMO_START_ISO, demoNowIso } from "@/ops/lib/clock"

const TICK_MS = 1000

function subscribe(onChange: () => void): () => void {
	const timer = setInterval(onChange, TICK_MS)
	return () => clearInterval(timer)
}

/** "2026-07-31T18:02:41.512Z" → "2026-07-31T18:02:00.000Z" (a stable snapshot per minute). */
function minuteSnapshot(): string {
	return `${demoNowIso().slice(0, 16)}:00.000Z`
}

function serverSnapshot(): string {
	return DEMO_START_ISO
}

export function useDemoNow(): string {
	return useSyncExternalStore(subscribe, minuteSnapshot, serverSnapshot)
}
