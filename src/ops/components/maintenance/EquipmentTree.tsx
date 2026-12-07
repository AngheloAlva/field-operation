"use client"

/**
 * EquipmentTree — ARIA tree with 3 fixed levels.
 *
 * Level 1: stations. Level 2: equipment-type categories (Spanish labels).
 * Level 3: individual equipment.
 *
 * Keyboard model:
 *   Down/Up — next/previous visible node
 *   Right   — expand a collapsed node / descend to its first child
 *   Left    — collapse an expanded node / ascend to the parent
 *   Enter/Space — select (level 3) or toggle + select (levels 1-2)
 *   Home/End — first/last visible node
 *
 * Selection: level 3 → selectEntity(EQUIPMENT) + board filter; levels 1-2 →
 * clearSelection + board filter. Task status is computed against the demo date.
 */

import { useMemo, useRef, useState } from "react"
import type { KeyboardEvent, MouseEvent, ReactNode } from "react"
import { useWorldData } from "@/ops/hooks/useWorldData"
import {
	deriveEquipmentTree,
	deriveMaintenanceBoardRows,
	TaskStatus,
} from "@/ops/lib/maintenance/selectors"
import type { EquipmentTreeNode } from "@/ops/lib/maintenance/selectors"
import { useMaintenanceStore } from "@/ops/store/maintenanceStore"
import { useSelectionStore, EntityType } from "@/ops/store/selectionStore"
import type { EquipmentType } from "@/ops/lib/domain"
import { StatusBadge } from "@/ops/components/ui/StatusBadge"
import type { StatusBadgeVariant } from "@/ops/components/ui/StatusBadge"
import { shortStationName } from "@/ops/components/shared/stationName"
import { cn } from "@/ops/lib/cn"
import { DEMO_TODAY } from "@/lib/seed/random"
import { EQUIPMENT_TYPE_LABELS, TASK_STATUS_LABELS, labelOf } from "./labels"

type NodeStatus = "OVERDUE" | "UPCOMING" | "OK"

/** Worst status order: OVERDUE > UPCOMING > OK. */
const STATUS_ORDER: Record<string, number> = { OVERDUE: 2, UPCOMING: 1, OK: 0 }

function worstStatus(statuses: string[]): NodeStatus {
	let best = 0
	for (const s of statuses) {
		const rank = STATUS_ORDER[s] ?? 0
		if (rank > best) best = rank
	}
	if (best === 2) return "OVERDUE"
	if (best === 1) return "UPCOMING"
	return "OK"
}

function taskStatusToVariant(status: NodeStatus): StatusBadgeVariant {
	if (status === "OVERDUE") return "overdue"
	if (status === "UPCOMING") return "upcoming"
	return "ok"
}

interface FlatNode {
	node: EquipmentTreeNode
	depth: number
	parentId: string | null
}

function flattenVisible(
	nodes: EquipmentTreeNode[],
	expandedSet: Set<string>,
	depth = 0,
	parentId: string | null = null
): FlatNode[] {
	const result: FlatNode[] = []
	for (const node of nodes) {
		result.push({ node, depth, parentId })
		if (expandedSet.has(node.id) && node.children.length > 0) {
			result.push(...flattenVisible(node.children, expandedSet, depth + 1, node.id))
		}
	}
	return result
}

interface TreeNodeProps {
	node: EquipmentTreeNode
	depth: number
	isExpanded: boolean
	isSelected: boolean
	tabIndex: number
	statusVariant: StatusBadgeVariant
	status: NodeStatus
	onToggle: (id: string) => void
	onSelect: (node: EquipmentTreeNode) => void
	onKeyDown: (e: KeyboardEvent<HTMLElement>, node: EquipmentTreeNode) => void
	nodeRef: (el: HTMLElement | null, id: string) => void
	children?: ReactNode
}

function TreeNode({
	node,
	depth,
	isExpanded,
	isSelected,
	tabIndex,
	statusVariant,
	status,
	onToggle,
	onSelect,
	onKeyDown,
	nodeRef,
	children,
}: TreeNodeProps) {
	const isLeaf = node.level === 3
	const hasChildren = node.children.length > 0
	const paddingLeft = 8 + depth * 14

	function handleClick(e: MouseEvent<HTMLDivElement>) {
		e.stopPropagation()
		if (!isLeaf) onToggle(node.id)
		onSelect(node)
	}

	const label =
		node.level === 1
			? shortStationName(node.label)
			: node.level === 2
				? labelOf(EQUIPMENT_TYPE_LABELS, node.equipmentType ?? "") || node.label
				: node.label

	return (
		<div
			ref={(el) => nodeRef(el, node.id)}
			role="treeitem"
			aria-expanded={node.level < 3 ? isExpanded : undefined}
			aria-selected={isSelected}
			aria-level={node.level}
			tabIndex={tabIndex}
			data-treeid={node.id}
			onClick={handleClick}
			onKeyDown={(e) => onKeyDown(e, node)}
			className="flex flex-col border-b last:border-b-0 focus:outline-none"
		>
			<div
				title={node.level === 1 ? node.label : undefined}
				style={{ paddingLeft }}
				className={cn(
					"focus-within:bg-muted flex min-h-11 cursor-pointer items-center gap-2 py-1.5 pr-3 text-sm select-none md:min-h-9",
					"hover:bg-muted",
					isSelected
						? "border-l-primary bg-primary/10 text-primary border-l-2"
						: "text-muted-foreground hover:text-foreground border-l-2 border-transparent"
				)}
			>
				<span
					aria-hidden="true"
					className={cn(
						"inline-block w-3 shrink-0 text-[9px] motion-safe:transition-transform",
						hasChildren && isExpanded && "rotate-90"
					)}
				>
					{hasChildren ? "▶" : ""}
				</span>
				<span
					className={cn(
						"min-w-0 flex-1 truncate text-[12px] font-medium",
						isLeaf ? "font-mono tabular-nums" : "tracking-wide uppercase"
					)}
				>
					{label}
				</span>
				<StatusBadge
					variant={statusVariant}
					label={labelOf(TASK_STATUS_LABELS, status)}
					className="ml-auto shrink-0"
				/>
			</div>
			{children}
		</div>
	)
}

export function EquipmentTree() {
	const { world } = useWorldData()
	const setBoardFilter = useMaintenanceStore((s) => s.setBoardFilter)
	const activeBoardFilter = useMaintenanceStore((s) => s.activeBoardFilter)
	const overrides = useMaintenanceStore((s) => s.overrides)

	const selectEntity = useSelectionStore((s) => s.selectEntity)
	const clearSelection = useSelectionStore((s) => s.clearSelection)
	const selectedEntityId = useSelectionStore((s) => s.selectedEntityId)
	const selectedEntityType = useSelectionStore((s) => s.selectedEntityType)

	// Level-1 nodes are expanded by default.
	const [expanded, setExpanded] = useState<Set<string>>(() => {
		if (!world) return new Set()
		return new Set(world.stations.map((s) => s.id))
	})

	// Active (focused) node id for roving tabindex.
	const [activeId, setActiveId] = useState<string | null>(null)

	const nodeRefs = useRef<Map<string, HTMLElement>>(new Map())

	function nodeRef(el: HTMLElement | null, id: string) {
		if (el) nodeRefs.current.set(id, el)
		else nodeRefs.current.delete(id)
	}

	const treeNodes = useMemo(() => (world ? deriveEquipmentTree(world) : []), [world])

	const boardRows = useMemo(
		() => (world ? deriveMaintenanceBoardRows(world, DEMO_TODAY, overrides) : []),
		[world, overrides]
	)

	const equipmentStatus = useMemo(() => {
		const map = new Map<string, string>()
		for (const row of boardRows) {
			const current = map.get(row.equipmentId)
			const rank = STATUS_ORDER[row.taskStatus] ?? 0
			const currentRank = current ? (STATUS_ORDER[current] ?? 0) : -1
			if (rank > currentRank) map.set(row.equipmentId, row.taskStatus)
		}
		return map
	}, [boardRows])

	/** Worst status for a node, aggregated recursively over its children. */
	function getNodeStatus(node: EquipmentTreeNode): NodeStatus {
		if (node.level === 3 && node.equipmentId) {
			const s = equipmentStatus.get(node.equipmentId)
			if (s === TaskStatus.OVERDUE) return "OVERDUE"
			if (s === TaskStatus.UPCOMING) return "UPCOMING"
			return "OK"
		}
		return worstStatus(node.children.map((c) => getNodeStatus(c)))
	}

	const flatVisible = useMemo(() => flattenVisible(treeNodes, expanded), [treeNodes, expanded])

	function toggleExpand(id: string) {
		setExpanded((prev) => {
			const next = new Set(prev)
			if (next.has(id)) next.delete(id)
			else next.add(id)
			return next
		})
	}

	function focusNode(id: string) {
		setActiveId(id)
		nodeRefs.current.get(id)?.focus()
	}

	function handleSelect(node: EquipmentTreeNode) {
		if (node.level === 3 && node.equipmentId) {
			selectEntity(node.equipmentId, EntityType.EQUIPMENT)
			setBoardFilter({
				selectionId: node.equipmentId,
				selectionLevel: "equipment",
				stationId: node.stationId,
				selectionEquipmentType: node.equipmentType,
			})
		} else if (node.level === 1) {
			// Clear the equipment selection so the board filter takes effect.
			clearSelection()
			setBoardFilter({
				selectionId: node.id,
				selectionLevel: "station",
				stationId: node.id,
				selectionEquipmentType: undefined,
			})
		} else if (node.level === 2) {
			clearSelection()
			setBoardFilter({
				selectionId: node.id,
				selectionLevel: "category",
				stationId: node.stationId,
				selectionEquipmentType: node.equipmentType as EquipmentType,
			})
		}
	}

	function handleKeyDown(e: KeyboardEvent<HTMLElement>, node: EquipmentTreeNode) {
		// Child groups are nested inside parent treeitems (correct ARIA), so child
		// keydown events bubble to ancestors: stop them once handled.
		const handledKeys = [
			"ArrowDown",
			"ArrowUp",
			"ArrowRight",
			"ArrowLeft",
			"Home",
			"End",
			"Enter",
			" ",
		]
		if (handledKeys.includes(e.key)) e.stopPropagation()

		const currentIndex = flatVisible.findIndex((fn) => fn.node.id === node.id)

		switch (e.key) {
			case "ArrowDown": {
				e.preventDefault()
				if (currentIndex < flatVisible.length - 1) focusNode(flatVisible[currentIndex + 1].node.id)
				break
			}
			case "ArrowUp": {
				e.preventDefault()
				if (currentIndex > 0) focusNode(flatVisible[currentIndex - 1].node.id)
				break
			}
			case "ArrowRight": {
				e.preventDefault()
				if (node.children.length > 0) {
					if (!expanded.has(node.id)) {
						setExpanded((prev) => new Set([...prev, node.id]))
					} else {
						const firstChild = flatVisible.find(
							(fn, idx) => idx > currentIndex && fn.parentId === node.id
						)
						if (firstChild) focusNode(firstChild.node.id)
					}
				}
				break
			}
			case "ArrowLeft": {
				e.preventDefault()
				if (node.children.length > 0 && expanded.has(node.id)) {
					setExpanded((prev) => {
						const next = new Set(prev)
						next.delete(node.id)
						return next
					})
				} else {
					const current = flatVisible[currentIndex]
					if (current.parentId) focusNode(current.parentId)
				}
				break
			}
			case "Home": {
				e.preventDefault()
				if (flatVisible.length > 0) focusNode(flatVisible[0].node.id)
				break
			}
			case "End": {
				e.preventDefault()
				if (flatVisible.length > 0) focusNode(flatVisible[flatVisible.length - 1].node.id)
				break
			}
			case "Enter":
			case " ": {
				e.preventDefault()
				if (node.level !== 3) toggleExpand(node.id)
				handleSelect(node)
				break
			}
		}
	}

	if (!world) return null

	const select = (node: EquipmentTreeNode) => {
		focusNode(node.id)
		handleSelect(node)
	}

	return (
		<div role="tree" aria-label="Árbol de equipos" className="flex flex-col">
			{treeNodes.map((station) => {
				const stationStatus = getNodeStatus(station)
				const stationExpanded = expanded.has(station.id)
				const stationSelected =
					selectedEntityType !== EntityType.EQUIPMENT &&
					activeBoardFilter.selectionId === station.id &&
					activeBoardFilter.selectionLevel === "station"

				return (
					<TreeNode
						key={station.id}
						node={station}
						depth={0}
						isExpanded={stationExpanded}
						isSelected={stationSelected}
						tabIndex={
							activeId === station.id || (activeId === null && station === treeNodes[0]) ? 0 : -1
						}
						statusVariant={taskStatusToVariant(stationStatus)}
						status={stationStatus}
						onToggle={toggleExpand}
						onSelect={select}
						onKeyDown={handleKeyDown}
						nodeRef={nodeRef}
					>
						{stationExpanded && (
							<div role="group">
								{station.children.map((category) => {
									const catStatus = getNodeStatus(category)
									const catExpanded = expanded.has(category.id)
									const catSelected =
										selectedEntityType !== EntityType.EQUIPMENT &&
										activeBoardFilter.selectionId === category.id &&
										activeBoardFilter.selectionLevel === "category"

									return (
										<TreeNode
											key={category.id}
											node={category}
											depth={1}
											isExpanded={catExpanded}
											isSelected={catSelected}
											tabIndex={activeId === category.id ? 0 : -1}
											statusVariant={taskStatusToVariant(catStatus)}
											status={catStatus}
											onToggle={toggleExpand}
											onSelect={select}
											onKeyDown={handleKeyDown}
											nodeRef={nodeRef}
										>
											{catExpanded && (
												<div role="group">
													{category.children.map((eqNode) => {
														const eqStatus = getNodeStatus(eqNode)
														const isEqSelected =
															selectedEntityType === EntityType.EQUIPMENT &&
															selectedEntityId === eqNode.equipmentId

														return (
															<TreeNode
																key={eqNode.id}
																node={eqNode}
																depth={2}
																isExpanded={false}
																isSelected={isEqSelected}
																tabIndex={activeId === eqNode.id ? 0 : -1}
																statusVariant={taskStatusToVariant(eqStatus)}
																status={eqStatus}
																onToggle={toggleExpand}
																onSelect={select}
																onKeyDown={handleKeyDown}
																nodeRef={nodeRef}
															/>
														)
													})}
												</div>
											)}
										</TreeNode>
									)
								})}
							</div>
						)}
					</TreeNode>
				)
			})}
		</div>
	)
}
