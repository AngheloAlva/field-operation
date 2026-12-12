/**
 * Light / dark theme. The choice is a display preference of the person at the
 * screen, so it is the one thing kept between visits (and across «Reiniciar
 * demo»): everything else in the demo is rebuilt from the seed on reload.
 */

export const Theme = { LIGHT: "light", DARK: "dark" } as const
export type Theme = (typeof Theme)[keyof typeof Theme]

export const THEME_STORAGE_KEY = "field-operation:theme"

/** Fired on `window` after the theme class changes, so every toggle stays in step. */
export const THEME_CHANGE_EVENT = "field-operation:theme-change"

/**
 * Runs before the first paint (inlined in <head>) so a stored dark choice
 * never flashes light. Light is the default whatever the system prefers: the
 * class is always set explicitly, which also pins the maps to the same theme.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});var d=t==="dark";var c=document.documentElement.classList;c.toggle("dark",d);c.toggle("light",!d)}catch(e){document.documentElement.classList.add("light")}})()`

export function currentTheme(): Theme {
	return document.documentElement.classList.contains(Theme.DARK) ? Theme.DARK : Theme.LIGHT
}

export function applyTheme(theme: Theme): void {
	const classes = document.documentElement.classList
	classes.toggle(Theme.DARK, theme === Theme.DARK)
	classes.toggle(Theme.LIGHT, theme === Theme.LIGHT)
	try {
		localStorage.setItem(THEME_STORAGE_KEY, theme)
	} catch {
		// Storage can be unavailable (private mode): the theme still applies for this visit.
	}
	window.dispatchEvent(new Event(THEME_CHANGE_EVENT))
}
