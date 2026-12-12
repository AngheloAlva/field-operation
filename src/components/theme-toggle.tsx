"use client"

/**
 * ThemeToggle — the light / dark switch of the top bar. It remembers the
 * choice, and steps back to light while a page prints so paper never comes
 * out dark.
 */

import { HugeiconsIcon } from "@hugeicons/react"
import { Moon02Icon, Sun03Icon } from "@hugeicons/core-free-icons"
import { useEffect, useSyncExternalStore } from "react"
import { THEME_CHANGE_EVENT, Theme, applyTheme, currentTheme } from "@/lib/theme"

function subscribe(onChange: () => void): () => void {
	window.addEventListener(THEME_CHANGE_EVENT, onChange)
	return () => window.removeEventListener(THEME_CHANGE_EVENT, onChange)
}

function serverTheme(): Theme {
	return Theme.LIGHT
}

export function ThemeToggle() {
	const theme = useSyncExternalStore(subscribe, currentTheme, serverTheme)
	const dark = theme === Theme.DARK

	// Print in light whatever the screen shows, then put the screen back.
	useEffect(() => {
		let wasDark = false
		const beforePrint = () => {
			wasDark = document.documentElement.classList.contains(Theme.DARK)
			document.documentElement.classList.remove(Theme.DARK)
		}
		const afterPrint = () => {
			if (wasDark) document.documentElement.classList.add(Theme.DARK)
		}
		window.addEventListener("beforeprint", beforePrint)
		window.addEventListener("afterprint", afterPrint)
		return () => {
			window.removeEventListener("beforeprint", beforePrint)
			window.removeEventListener("afterprint", afterPrint)
		}
	}, [])

	return (
		<button
			type="button"
			role="switch"
			aria-checked={dark}
			aria-label="Modo oscuro"
			title={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
			onClick={() => applyTheme(dark ? Theme.LIGHT : Theme.DARK)}
			className="hover:bg-muted focus-visible:ring-primary/40 inline-flex size-9 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:ring-2 focus-visible:outline-none"
		>
			<HugeiconsIcon icon={dark ? Sun03Icon : Moon02Icon} size={18} strokeWidth={1.8} aria-hidden />
		</button>
	)
}
