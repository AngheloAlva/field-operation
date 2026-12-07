/**
 * Short display name for a station on diagrams and compact lists: the place
 * name without the generic facility prefix ("Estación Cabecera Paso Alto" →
 * "Paso Alto"). Full names stay in titles and aria-labels.
 */
const STATION_PREFIX = /^(Estación Cabecera|Estación de Bombeo|Estación)\s+/i

export function shortStationName(name: string): string {
	return name.replace(STATION_PREFIX, "")
}
