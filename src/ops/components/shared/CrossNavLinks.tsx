"use client"

/**
 * CrossNavLinks — shared presentational cross-module navigation component.
 *
 * F4-3-R1: renders next/link elements (NEVER useRouter) for cross-module navigation.
 * F4-3-R2: reused in ControlRoom ContextPanel, Maintenance board, Integrity ReadingDetail,
 *          and /equipos/[id] aggregate page.
 *
 * Link decision rules (ADR-4):
 * - Equipment hub link (/equipos/<id>): ONLY when entity.type === EQUIPMENT.
 * - Direct module links (control room/maintenance/integrity): rendered for non-excluded modules
 *   EXCEPT when buildFocusHref returns null (no bridge, e.g. CATHODIC_POINT with null stationId).
 * - Returns null for a null entity — no crash (F4-3-R8).
 *
 * Props:
 *   entity  — resolved entity (id, type, stationId)
 *   exclude — modules to omit from the rendered links (current module)
 */

import Link from "next/link"
import { EntityType } from "@/ops/store/selectionStore"
import type { ResolvedEntity } from "@/ops/lib/domain/resolveEntity"
import { buildFocusHref } from "@/ops/lib/focus/focusUrl"
import type { ModuleKey } from "@/ops/lib/focus/focusUrl"
import { cn } from "@/ops/lib/cn"

// ============================================================================
// Types
// ============================================================================

export type CrossNavModule = "controlRoom" | "maintenance" | "integrity" | "equipment"

export interface CrossNavLinksProps {
	entity: ResolvedEntity | null
	/** Modules to omit — typically the one the user is currently in. */
	exclude?: CrossNavModule[]
	/** Modules that can be linked to. Defaults to the modules ported so far. */
	available?: readonly CrossNavModule[]
}

// ============================================================================
// Link metadata
// ============================================================================

const MODULE_LABELS: Record<CrossNavModule, string> = {
	controlRoom: "Ver en Sala de control",
	maintenance: "Ver en Mantenimiento",
	integrity: "Ver en Protección catódica",
	equipment: "Ver detalle de equipo",
}

/**
 * Modules that exist in this app today. Links to the other modules are hidden
 * (not disabled) so they never lead to a 404; add each module here when it is
 * ported.
 */
export const AVAILABLE_MODULES: readonly CrossNavModule[] = [
	"controlRoom",
	"maintenance",
	"integrity",
	"equipment",
]

const DIRECT_MODULES: CrossNavModule[] = ["controlRoom", "maintenance", "integrity"]

// ============================================================================
// Component
// ============================================================================

/**
 * CrossNavLinks renders "View in X" next/link elements for the resolved entity.
 *
 * - Equipment hub link only when entity.type === EQUIPMENT.
 * - Module links omitted when their href is null (null stationId bridge case).
 * - Returns null (no DOM) when entity is null.
 */
export function CrossNavLinks({
	entity,
	exclude = [],
	available = AVAILABLE_MODULES,
}: CrossNavLinksProps) {
	if (!entity) return null

	const links: Array<{ module: CrossNavModule; href: string }> = []

	// Equipment hub link — ONLY for EQUIPMENT entities (ADR-4)
	if (
		entity.type === EntityType.EQUIPMENT &&
		!exclude.includes("equipment") &&
		available.includes("equipment")
	) {
		const href = buildFocusHref(entity, "equipment" as ModuleKey)
		if (href) {
			links.push({ module: "equipment", href })
		}
	}

	// Direct module links (control room, maintenance, integrity)
	for (const mod of DIRECT_MODULES) {
		if (exclude.includes(mod) || !available.includes(mod)) continue
		const href = buildFocusHref(entity, mod as ModuleKey)
		// CRITICAL: omit links where buildFocusHref returns null — never render ?focus=null
		if (!href) continue
		links.push({ module: mod, href })
	}

	if (links.length === 0) return null

	return (
		<nav
			aria-label="Navegación entre módulos"
			className="border-border mt-3 flex flex-wrap gap-2 border-t pt-3"
		>
			{links.map(({ module, href }) => (
				<Link
					key={module}
					href={href}
					className={cn(
						"inline-flex items-center gap-1.5",
						"bg-background min-h-11 rounded-md border px-3 py-1.5",
						"text-foreground/75 text-[12px] font-medium",
						"hover:border-primary hover:text-foreground transition-colors"
					)}
				>
					{MODULE_LABELS[module]}
				</Link>
			))}
		</nav>
	)
}
