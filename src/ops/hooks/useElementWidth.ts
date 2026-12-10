"use client"

import { useEffect, useRef, useState, type RefObject } from "react"

/**
 * Measure an element's content width with a ResizeObserver.
 *
 * Diagrams use it to draw 1:1 (1 viewBox unit = 1 CSS px) instead of stretching
 * a fixed viewBox, so their text keeps the app's type scale at any panel width.
 * Before the first measurement, and wherever `ResizeObserver` does not exist
 * (server render, jsdom), the caller's `fallback` is returned, so markup and
 * tests are deterministic.
 */
export function useElementWidth<T extends HTMLElement>(
	fallback: number
): [RefObject<T | null>, number] {
	const ref = useRef<T | null>(null)
	const [measured, setMeasured] = useState<number | null>(null)

	useEffect(() => {
		const element = ref.current
		if (!element || typeof ResizeObserver === "undefined") return
		const observer = new ResizeObserver((entries) => {
			const width = entries[entries.length - 1]?.contentRect.width
			if (width !== undefined && width > 0) setMeasured(Math.round(width))
		})
		observer.observe(element)
		return () => observer.disconnect()
	}, [])

	return [ref, measured ?? fallback]
}
