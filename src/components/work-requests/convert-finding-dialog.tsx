"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { draftWorkRequestFromFinding } from "@/lib/domain/work-requests"
import type { Finding, WorkRequestPriority } from "@/lib/domain/types"
import { SEVERITY_LABEL, WORK_REQUEST_PRIORITY_LABEL } from "@/lib/labels"
import { useAppStore } from "@/lib/store"

const PRIORITIES = Object.keys(WORK_REQUEST_PRIORITY_LABEL) as WorkRequestPriority[]

/**
 * The §6.7 conversion beat: from an open finding, a prefilled work request —
 * title, priority suggested from the severity, assignee — that enters the
 * operational cycle as NEW. The person adjusts; the system suggests.
 */
export function ConvertFindingDialog({ finding }: { finding: Finding }) {
	const personnel = useAppStore((s) => s.personnel)
	const convert = useAppStore((s) => s.convertFindingToWorkRequest)

	const draft = draftWorkRequestFromFinding(finding)
	const supervisor = personnel.find((p) => p.role === "SUPERVISOR")

	const [open, setOpen] = useState(false)
	const [title, setTitle] = useState(draft.title)
	const [description, setDescription] = useState(draft.description)
	const [priority, setPriority] = useState<WorkRequestPriority>(draft.priority)
	const [assigneeId, setAssigneeId] = useState(supervisor?.id ?? "")

	const submit = () => {
		convert(finding.id, {
			title,
			description,
			priority,
			assigneeId: assigneeId || null,
		})
		setOpen(false)
	}

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger render={<Button size="sm" variant="outline" />}>
				Crear solicitud de trabajo
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Convertir hallazgo en solicitud de trabajo</DialogTitle>
					<DialogDescription>
						Severidad {SEVERITY_LABEL[finding.severity].toLowerCase()} · el hallazgo quedará
						vinculado a la solicitud y no terminará en un reporte.
					</DialogDescription>
				</DialogHeader>

				<div className="grid gap-4">
					<div className="grid gap-1.5">
						<Label htmlFor="wr-title">Título</Label>
						<Input id="wr-title" value={title} onChange={(e) => setTitle(e.target.value)} />
					</div>
					<div className="grid gap-1.5">
						<Label htmlFor="wr-description">Descripción</Label>
						<Textarea
							id="wr-description"
							rows={3}
							value={description}
							onChange={(e) => setDescription(e.target.value)}
						/>
					</div>
					<div className="grid grid-cols-2 gap-4">
						<div className="grid gap-1.5">
							<Label htmlFor="wr-priority">Prioridad</Label>
							<NativeSelect
								id="wr-priority"
								className="w-full"
								value={priority}
								onChange={(e) => setPriority(e.target.value as WorkRequestPriority)}
							>
								{PRIORITIES.map((p) => (
									<NativeSelectOption key={p} value={p}>
										{WORK_REQUEST_PRIORITY_LABEL[p]}
									</NativeSelectOption>
								))}
							</NativeSelect>
						</div>
						<div className="grid gap-1.5">
							<Label htmlFor="wr-assignee">Responsable</Label>
							<NativeSelect
								id="wr-assignee"
								className="w-full"
								value={assigneeId}
								onChange={(e) => setAssigneeId(e.target.value)}
							>
								<NativeSelectOption value="">Sin asignar</NativeSelectOption>
								{personnel.map((person) => (
									<NativeSelectOption key={person.id} value={person.id}>
										{person.name}
									</NativeSelectOption>
								))}
							</NativeSelect>
						</div>
					</div>
				</div>

				<DialogFooter>
					<Button variant="outline" onClick={() => setOpen(false)}>
						Cancelar
					</Button>
					<Button onClick={submit} disabled={title.trim() === ""}>
						Crear solicitud
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
