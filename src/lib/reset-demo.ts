/**
 * «Reiniciar demo»: nothing is kept between visits, so reloading the page
 * rebuilds every store from the deterministic seed. The tour's "already seen"
 * flag survives, so the tour does not reopen by itself.
 */
export function resetDemo() {
	window.location.reload()
}
