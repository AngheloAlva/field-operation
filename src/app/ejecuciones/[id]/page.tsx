import { ExecutionDetail } from "@/components/executions/execution-detail"

export const metadata = { title: "Detalle de ejecución — Operación en Terreno" }

/**
 * There is no database: the execution is resolved client-side from the
 * deterministic seed in the Zustand store; unknown ids show an empty state.
 */
export default async function EjecucionDetallePage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params
	return <ExecutionDetail executionId={id} />
}
