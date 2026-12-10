/**
 * Live-data types and constants.
 * SR-001, SR-003.
 * No side effects — pure type declarations and domain constants.
 */

import { TANK_HIGH_LEVEL_ALARM } from "@/ops/lib/domain"

export type {}

// Re-export domain constants so these modules have a single import point.
export { TANK_HIGH_LEVEL_ALARM }

// ============================================================================
// INTERFACES
// ============================================================================

/** A flow currently active in the simulation (one direction, one shipper). */
export interface ActiveFlow {
	/** Source station node ID — used by FlowDiagram for edge routing. */
	fromNodeId: string
	/** Destination station node ID — used by FlowDiagram for edge routing. */
	toNodeId: string
	/**
	 * Resolved source tank ID — the tank at the source station with the highest
	 * current level.
	 * Undefined if no tanks exist at the source station (edge/external nodes).
	 */
	fromTankId?: string
	/**
	 * Resolved destination tank ID — the tank at the destination station with
	 * the lowest current level.
	 * Undefined if no tanks exist at the destination station.
	 */
	toTankId?: string
	/** Volumetric flow rate in m³/h. */
	flowRateM3h: number
	/** Optional associated shipper. */
	shipperId?: string
}

/** A scheduled flow entry — part of the synthesized daily cycle. */
export interface FlowScheduleEntry extends ActiveFlow {
	/** Simulated hour of day (0–23) at which this flow is active. */
	hourOfDay: number
}

/** Snapshot of the live state shown by the control room. */
export interface SimulationState {
	/**
	 * Fixed reference instant of the dataset (Unix epoch ms): the end of the
	 * latest completed movement. It never advances.
	 */
	simulatedTime: number
	/** Current level per tank id in m³. */
	tankLevels: Record<string, number>
	/** Flows active at the reference instant. */
	activeFlows: ActiveFlow[]
}
