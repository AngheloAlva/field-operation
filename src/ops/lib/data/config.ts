/**
 * Generator configuration and defaults for the data generator pipeline.
 * Implements DATA_GENERATOR_SPEC.md §2.
 */
import { CORRIDOR } from "@/lib/seed/corridor"

/** A numeric range expressed as inclusive min and max values. */
export interface RangeConfig {
	min: number
	max: number
}

/** Configuration for the world generator. All fields are required in the resolved config. */
export interface GeneratorConfig {
	/** Total pipeline length in km (the last milestone of the corridor). */
	pipelineLengthKm: number
	/** Pipeline nominal diameter in inches. */
	pipelineDiameterInches: number
	/** Range for number of tanks per generic storage area (pump stations and the tank yard). */
	tanksPerStation: RangeConfig
	/** Range for number of equipment items per station. */
	equipmentPerStation: RangeConfig
	/** Number of shippers. */
	shipperCount: number
	/** Number of history days for movements and telemetry. */
	historyDays: number
	/** Number of monthly periods emitted for report series (targets, custody, emissions...). */
	reportMonths: number
	/** Telemetry sampling interval in hours. */
	telemetryIntervalHours: number
	/** Optional seed for deterministic PRNG. If omitted, a random seed is used. */
	seed?: number
}

/**
 * Default generator configuration matching DATA_GENERATOR_SPEC.md §2 defaults.
 * The line length comes from the corridor, never from a literal.
 */
export const DEFAULT_CONFIG: GeneratorConfig = {
	pipelineLengthKm: CORRIDOR[CORRIDOR.length - 1].kp,
	pipelineDiameterInches: 16,
	tanksPerStation: { min: 2, max: 3 },
	equipmentPerStation: { min: 6, max: 10 },
	shipperCount: 4,
	historyDays: 30,
	reportMonths: 12,
	telemetryIntervalHours: 1,
}
