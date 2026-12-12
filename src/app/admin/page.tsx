import { DemoEditsNotice } from "@/components/demo-edits-notice"
import { CheckpointsAdmin } from "@/components/admin/checkpoints-admin"
import { RoutesAdmin } from "@/components/admin/routes-admin"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export const metadata = { title: "Puntos y rutas" }

export default function AdminPage() {
	return (
		<div className="gap-page flex flex-1 flex-col p-4">
			<header className="px-1">
				<h1 className="text-base font-semibold">Puntos y rutas</h1>
				<p className="text-muted-foreground text-xs">
					Alta y edición de puntos de control con coordenada y radio, y armado del recorrido de cada
					ruta
				</p>
			</header>

			<DemoEditsNotice />

			<Tabs defaultValue="checkpoints">
				<TabsList>
					<TabsTrigger value="checkpoints">Puntos de control</TabsTrigger>
					<TabsTrigger value="routes">Rutas</TabsTrigger>
				</TabsList>
				<TabsContent value="checkpoints">
					<CheckpointsAdmin />
				</TabsContent>
				<TabsContent value="routes">
					<RoutesAdmin />
				</TabsContent>
			</Tabs>
		</div>
	)
}
