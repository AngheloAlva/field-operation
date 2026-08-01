/**
 * Global app store. No database, no network: the deterministic seed is the
 * single source of truth, hydrated once at module load (safe: `generateSeed()`
 * is byte-identical on server and client).
 *
 * State holds the flat dataset plus mutation actions. All joins/derivations
 * live in `selectors.ts` as memoized functions — never duplicated as state.
 * Actions are thin wiring: every rule worth testing lives in `lib/domain`.
 */
import { create } from "zustand"

import {
	addFormItem,
	moveFormItem,
	removeFormItem,
	updateFormItem,
} from "@/lib/domain/forms"
import type {
	Checkpoint,
	FormItem,
	SeedData,
	WorkRequest,
	WorkRequestPriority,
} from "@/lib/domain/types"
import {
	draftWorkRequestFromFinding,
	nextWorkRequestCode,
	nextWorkRequestStatus,
} from "@/lib/domain/work-requests"
import { generateSeed } from "@/lib/seed/generate"
import { DEMO_TODAY } from "@/lib/seed/random"

/** Anchored timestamp for demo-session mutations (never the wall clock). */
const DEMO_NOW_ISO = `${DEMO_TODAY}T12:00:00.000Z`

export interface ConvertFindingInput {
	title?: string
	description?: string
	priority?: WorkRequestPriority
	assigneeId?: string | null
}

export interface AppState extends SeedData {
	/** Forms edited this session — their version was bumped once (§6.5). */
	editedFormIds: string[]

	// ── Checklist builder (§6.5) ──────────────────────────────────────────────
	updateFormItem: (itemId: string, patch: Partial<Omit<FormItem, "id" | "formId">>) => void
	addFormItem: (formId: string) => void
	removeFormItem: (itemId: string) => void
	moveFormItem: (itemId: string, direction: "up" | "down") => void

	// ── Points & routes admin (§6.6) ──────────────────────────────────────────
	updateCheckpoint: (
		checkpointId: string,
		patch: Partial<Pick<Checkpoint, "label" | "tagType" | "radiusM" | "active">>
	) => void
	/** Creates a checkpoint at a map-clicked coordinate; returns its id. */
	addCheckpoint: (coordinate: { latitude: number; longitude: number }) => string
	/** Swaps a stop's order with its neighbor within the route. */
	moveRouteStop: (stopId: string, direction: "up" | "down") => void

	// ── Finding → work request (§6.7) ─────────────────────────────────────────
	/**
	 * Closes the operational cycle: creates a WorkRequest from an open finding
	 * (draft derived by the domain engine, overridable by the person), marks
	 * the finding CONVERTED and links both ways.
	 */
	convertFindingToWorkRequest: (findingId: string, input?: ConvertFindingInput) => void
	/** Moves a work request to the next status of the flow. */
	advanceWorkRequest: (workRequestId: string) => void
}

/** Module-level singleton; the seed is deterministic so this is hydration-safe. */
const seed: SeedData = generateSeed()

export const useAppStore = create<AppState>()((set, get) => {
	/** Applies a formItems edit, bumping the form's version once per session. */
	const setFormItems = (formId: string | null, next: FormItem[]) => {
		const { formItems, forms, editedFormIds } = get()
		if (next === formItems || formId === null) return
		const firstEdit = !editedFormIds.includes(formId)
		set({
			formItems: next,
			forms: firstEdit
				? forms.map((f) => (f.id === formId ? { ...f, version: f.version + 1 } : f))
				: forms,
			editedFormIds: firstEdit ? [...editedFormIds, formId] : editedFormIds,
		})
	}

	return {
		...seed,
		editedFormIds: [],

		// ── Checklist builder ───────────────────────────────────────────────────
		updateFormItem: (itemId, patch) => {
			const { formItems } = get()
			const item = formItems.find((i) => i.id === itemId)
			if (!item) return
			setFormItems(item.formId, updateFormItem(formItems, itemId, patch))
		},

		addFormItem: (formId) => {
			setFormItems(formId, addFormItem(get().formItems, formId))
		},

		removeFormItem: (itemId) => {
			const { formItems } = get()
			const item = formItems.find((i) => i.id === itemId)
			if (!item) return
			setFormItems(item.formId, removeFormItem(formItems, itemId))
		},

		moveFormItem: (itemId, direction) => {
			const { formItems } = get()
			const item = formItems.find((i) => i.id === itemId)
			if (!item) return
			setFormItems(item.formId, moveFormItem(formItems, itemId, direction))
		},

		// ── Points & routes admin ───────────────────────────────────────────────
		updateCheckpoint: (checkpointId, patch) => {
			set({
				checkpoints: get().checkpoints.map((c) =>
					c.id === checkpointId ? { ...c, ...patch } : c
				),
			})
		},

		addCheckpoint: ({ latitude, longitude }) => {
			const { checkpoints } = get()
			// CP-N## codes never match the KP pattern, so new points render as
			// plain FAJA markers without disturbing the corridor polyline.
			let max = 0
			for (const c of checkpoints) {
				const match = /^CP-N(\d+)$/.exec(c.code)
				if (match) max = Math.max(max, Number(match[1]))
			}
			const n = max + 1
			const checkpoint: Checkpoint = {
				id: `cp-new-${n}`,
				code: `CP-N${String(n).padStart(2, "0")}`,
				label: `Punto nuevo ${n}`,
				tagType: "QR",
				latitude: Math.round(latitude * 1_000_000) / 1_000_000,
				longitude: Math.round(longitude * 1_000_000) / 1_000_000,
				radiusM: 50,
				siteId: null,
				assetId: null,
				active: true,
			}
			set({ checkpoints: [...checkpoints, checkpoint] })
			return checkpoint.id
		},

		moveRouteStop: (stopId, direction) => {
			const { routeStops } = get()
			const stop = routeStops.find((s) => s.id === stopId)
			if (!stop) return
			const siblings = routeStops
				.filter((s) => s.routeId === stop.routeId)
				.sort((a, b) => a.order - b.order)
			const index = siblings.findIndex((s) => s.id === stopId)
			const neighbor = siblings[direction === "up" ? index - 1 : index + 1]
			if (!neighbor) return
			set({
				routeStops: routeStops.map((s) => {
					if (s.id === stop.id) return { ...s, order: neighbor.order }
					if (s.id === neighbor.id) return { ...s, order: stop.order }
					return s
				}),
			})
		},

		// ── Finding → work request ──────────────────────────────────────────────
		convertFindingToWorkRequest: (findingId, input) => {
			const { findings, workRequests } = get()
			const finding = findings.find((f) => f.id === findingId)
			if (!finding || finding.status === "CONVERTED") return

			const draft = draftWorkRequestFromFinding(finding)
			const workRequest: WorkRequest = {
				id: `wr-${String(workRequests.length + 1).padStart(3, "0")}`,
				code: nextWorkRequestCode(workRequests),
				title: input?.title?.trim() || draft.title,
				description: input?.description?.trim() || draft.description,
				priority: input?.priority ?? draft.priority,
				status: "NEW",
				assigneeId: input?.assigneeId !== undefined ? input.assigneeId : null,
				// The demo clock is anchored, not the wall clock (see seed/random.ts).
				createdAt: DEMO_NOW_ISO,
				findingId,
			}

			set({
				workRequests: [...workRequests, workRequest],
				findings: findings.map((f) =>
					f.id === findingId ? { ...f, status: "CONVERTED", workRequestId: workRequest.id } : f
				),
			})
		},

		advanceWorkRequest: (workRequestId) => {
			set({
				workRequests: get().workRequests.map((wr) => {
					if (wr.id !== workRequestId) return wr
					const next = nextWorkRequestStatus(wr.status)
					return next === null ? wr : { ...wr, status: next }
				}),
			})
		},
	}
})
