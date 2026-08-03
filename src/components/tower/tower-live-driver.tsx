"use client"

import { useEffect } from "react"

import { TOWER_LIVE_EVENTS, useTowerLiveStore } from "@/lib/store/tower-live"

/**
 * Drives the tower live feed while the page is mounted: applies the next
 * scripted event after its own delay, one at a time, then idles when the
 * script is exhausted. Unmounting resets the feed so every visit to the
 * tower replays the same deterministic sequence.
 */
export function TowerLiveDriver() {
	useEffect(() => {
		let timer: number | undefined

		const schedule = () => {
			const { applied } = useTowerLiveStore.getState()
			const next = TOWER_LIVE_EVENTS[applied]
			if (!next) return
			timer = window.setTimeout(() => {
				useTowerLiveStore.getState().advance()
				schedule()
			}, next.delayMs)
		}
		schedule()

		return () => {
			window.clearTimeout(timer)
			useTowerLiveStore.getState().reset()
		}
	}, [])

	return null
}
