/**
 * Shared presentation constants of the shift screen. Plain text, readable at
 * a distance: nothing under 13 px, monospace only for numbers and codes.
 */

/** Body of a panel: the frame and its title strip come from InstrumentBezel. */
export const PANEL_BODY_CLASS = "flex flex-col gap-3 p-4"

export const PANEL_NOTE_CLASS = "text-muted-foreground text-[13px] leading-snug"

/** Compact input for the inline rows of the shift screen (40 px tall). */
export const INLINE_INPUT_CLASS =
	"bg-background focus-visible:border-primary focus-visible:ring-primary/30 h-10 min-w-0 rounded-md border px-2.5 text-[14px] focus-visible:ring-2 focus-visible:outline-none"

/** CaptureSelect trigger that sits in a row next to INLINE_INPUT_CLASS inputs. */
export const INLINE_SELECT_TRIGGER_CLASS =
	"bg-background border-border focus-visible:border-primary focus-visible:ring-primary/30 w-full rounded-md px-2.5 text-[14px] focus-visible:ring-2 data-[size=default]:h-10"

export const INLINE_LABEL_CLASS = "text-foreground/80 text-[13px] font-medium"

/** The one main action of a form or panel: filled, so it never reads as content. */
export const SOLID_BUTTON_CLASS =
	"bg-primary text-primary-foreground hover:bg-primary/85 focus-visible:ring-primary/40 inline-flex min-h-10 items-center justify-center rounded-lg px-4 text-[14px] font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"

/** An action on a row: a tinted pill, clearly a button without competing with the main one. */
export const TONAL_BUTTON_CLASS =
	"bg-primary/12 text-primary hover:bg-primary/20 focus-visible:ring-primary/40 inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-[14px] font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:outline-none"

/** Secondary action inside a dialog (cancel, back). */
export const QUIET_BUTTON_CLASS =
	"bg-muted text-foreground hover:bg-muted/70 focus-visible:ring-primary/40 inline-flex min-h-10 items-center justify-center rounded-lg px-4 text-[14px] font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"

/** Navigation to another screen: a link that looks like a link. */
export const LINK_CLASS =
	"text-primary focus-visible:ring-primary/40 inline-flex min-h-9 items-center gap-1 rounded-md text-[14px] font-medium underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"

/**
 * A time field is plain text in hh:mm. The native time input follows the
 * browser's locale and shows a 12-hour clock on many machines; the control
 * room works in 24 hours.
 */
export const TIME_INPUT_PROPS = {
	type: "text",
	inputMode: "numeric",
	placeholder: "hh:mm",
	maxLength: 5,
	autoComplete: "off",
} as const

/** "18:05" from an ISO instant: the value of a time field. */
export function timeInputValue(iso: string): string {
	return iso.slice(11, 16)
}

/**
 * A time typed by the operator ("17:40") as an instant of the operational day
 * in course: today when it is not ahead of the clock, yesterday otherwise.
 * Returns null for anything that is not hh:mm.
 */
export function instantFromTime(time: string, nowIso: string): string | null {
	if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null
	const today = `${nowIso.slice(0, 10)}T${time}:00.000Z`
	// A minute of slack: the clock shown to the operator is truncated to the minute.
	if (Date.parse(today) <= Date.parse(nowIso) + 60_000) return today
	return new Date(Date.parse(today) - 86_400_000).toISOString()
}
