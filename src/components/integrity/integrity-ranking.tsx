"use client"

import Link from "next/link"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { useAppStore } from "@/lib/store"
import {
	selectIntegrityByPerson,
	selectIntegrityByRoute,
	type GroupIntegrityRow,
} from "@/lib/store/selectors"

function scoreClassName(score: number | null): string {
	if (score === null) return "text-muted-foreground"
	if (score >= 90) return "text-emerald-600 dark:text-emerald-400"
	if (score >= 60) return "text-amber-600 dark:text-amber-400"
	return "text-red-600 dark:text-red-400"
}

function RankingCard({
	title,
	description,
	nameHeader,
	rows,
	hrefFor,
	className,
}: {
	title: string
	description: string
	nameHeader: string
	rows: GroupIntegrityRow[]
	hrefFor: (row: GroupIntegrityRow) => string
	className?: string
}) {
	return (
		<Card className={cn("gap-0 overflow-hidden py-0", className)}>
			<CardHeader className="border-b py-4 [.border-b]:pb-4">
				<CardTitle className="text-sm">{title}</CardTitle>
				<CardDescription className="text-xs">{description}</CardDescription>
			</CardHeader>
			<CardContent className="p-0">
				<Table>
					<TableHeader>
						<TableRow className="hover:bg-transparent">
							<TableHead className="pl-4">{nameHeader}</TableHead>
							<TableHead className="text-right">Rondas</TableHead>
							<TableHead className="text-right">Banderas</TableHead>
							<TableHead className="text-right">Graves</TableHead>
							<TableHead className="pr-4 text-right">Integridad</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{rows.map((row) => (
							<TableRow key={row.id} className="relative">
								<TableCell className="pl-4 font-medium">
									<Link href={hrefFor(row)} className="outline-none after:absolute after:inset-0">
										{row.name}
									</Link>
								</TableCell>
								<TableCell className="text-muted-foreground text-right tabular-nums">
									{row.executionCount}
								</TableCell>
								<TableCell
									className={cn(
										"text-right tabular-nums",
										row.flagCount > 0
											? "text-amber-600 dark:text-amber-400"
											: "text-muted-foreground"
									)}
								>
									{row.flagCount > 0 ? row.flagCount : "—"}
								</TableCell>
								<TableCell
									className={cn(
										"text-right tabular-nums",
										row.severeFlagCount > 0
											? "font-medium text-red-600 dark:text-red-400"
											: "text-muted-foreground"
									)}
								>
									{row.severeFlagCount > 0 ? row.severeFlagCount : "—"}
								</TableCell>
								<TableCell
									className={cn(
										"pr-4 text-right font-medium tabular-nums",
										scoreClassName(row.averageIntegrity)
									)}
								>
									{row.averageIntegrity ?? "—"}
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</CardContent>
		</Card>
	)
}

/** Where problems concentrate, per field person — a row filters /ejecuciones. */
export function IntegrityByPerson({ className }: { className?: string }) {
	const rows = useAppStore(selectIntegrityByPerson)
	return (
		<RankingCard
			title="Integridad por responsable"
			description="Promedio de todo el período, peor primero · abre sus ejecuciones"
			nameHeader="Responsable"
			rows={rows}
			hrefFor={(row) => `/ejecuciones?persona=${row.id}`}
			className={className}
		/>
	)
}

/** Where problems concentrate, per route — a row filters /ejecuciones. */
export function IntegrityByRoute({ className }: { className?: string }) {
	const rows = useAppStore(selectIntegrityByRoute)
	return (
		<RankingCard
			title="Integridad por ruta"
			description="Promedio de todo el período, peor primero · abre sus ejecuciones"
			nameHeader="Ruta"
			rows={rows}
			hrefFor={(row) => `/ejecuciones?ruta=${row.id}`}
			className={className}
		/>
	)
}
