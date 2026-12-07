import { describe, it, expect } from "vitest"
import {
	CRITICALITY_LABELS,
	EQUIPMENT_TYPE_LABELS,
	FREQUENCY_LABELS,
	MAINTENANCE_TYPE_LABELS,
	PRIORITY_LABELS,
	WORK_ORDER_STATUS_LABELS,
	labelOf,
	monthLabel,
} from "./labels"
import {
	Criticality,
	EquipmentType,
	MaintenanceFrequency,
	MaintenanceType,
	WorkOrderPriority,
	WorkOrderStatus,
} from "@/ops/lib/domain"

describe("maintenance labels", () => {
	it("maps every domain enum value to a Spanish label", () => {
		const cases: Array<[Record<string, string>, Record<string, string>]> = [
			[WorkOrderStatus, WORK_ORDER_STATUS_LABELS],
			[WorkOrderPriority, PRIORITY_LABELS],
			[Criticality, CRITICALITY_LABELS],
			[MaintenanceType, MAINTENANCE_TYPE_LABELS],
			[MaintenanceFrequency, FREQUENCY_LABELS],
			[EquipmentType, EQUIPMENT_TYPE_LABELS],
		]
		for (const [enumObject, labels] of cases) {
			for (const value of Object.values(enumObject)) {
				expect(labels[value], value).toBeTruthy()
				expect(labels[value]).not.toBe(value)
			}
		}
	})

	it("uses the expected Spanish text for the common values", () => {
		expect(labelOf(MAINTENANCE_TYPE_LABELS, "CORRECTIVE")).toBe("Correctiva")
		expect(labelOf(PRIORITY_LABELS, "HIGH")).toBe("Alta")
		expect(labelOf(WORK_ORDER_STATUS_LABELS, "IN_PROGRESS")).toBe("En progreso")
	})

	it("falls back to the raw value for an unmapped enum", () => {
		expect(labelOf(PRIORITY_LABELS, "UNKNOWN")).toBe("UNKNOWN")
	})

	it("formats the month label in Spanish", () => {
		expect(monthLabel(2026, 7)).toBe("julio 2026")
		expect(monthLabel(2027, 1)).toBe("enero 2027")
	})
})
