"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import {
	ClipboardIcon,
	DashboardSpeed02Icon,
	MapPinIcon,
	Route01Icon,
	ShieldEnergyIcon,
	SmartPhone01Icon,
	Wrench01Icon,
} from "@hugeicons/core-free-icons"
import Link from "next/link"
import { usePathname } from "next/navigation"
import type { ReactNode } from "react"

import { Separator } from "@/components/ui/separator"
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarInset,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarProvider,
	SidebarTrigger,
} from "@/components/ui/sidebar"
import { formatLongDate } from "@/lib/labels"
import { OPERATOR } from "@/lib/seed/corridor"
import { DEMO_TODAY } from "@/lib/seed/random"

const NAV_SECTIONS = [
	{
		label: "Operación",
		items: [
			{ title: "Torre de control", href: "/", icon: DashboardSpeed02Icon },
			{ title: "Ejecuciones", href: "/ejecuciones", icon: Route01Icon },
			{ title: "Integridad", href: "/integridad", icon: ShieldEnergyIcon },
			{ title: "Solicitudes", href: "/solicitudes", icon: Wrench01Icon },
			{ title: "Terreno", href: "/terreno", icon: SmartPhone01Icon },
		],
	},
	{
		label: "Configuración",
		items: [
			{ title: "Formularios", href: "/formularios", icon: ClipboardIcon },
			{ title: "Puntos y rutas", href: "/admin", icon: MapPinIcon },
		],
	},
] as const

function isActivePath(pathname: string, href: string): boolean {
	if (href === "/") return pathname === "/"
	return pathname === href || pathname.startsWith(`${href}/`)
}

export function AppShell({ children }: { children: ReactNode }) {
	const pathname = usePathname()

	return (
		<SidebarProvider>
			<Sidebar collapsible="icon">
				<SidebarHeader>
					<div className="flex items-center gap-2 px-2 py-1.5 group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:justify-center">
						<div className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-semibold">
							OT
						</div>
						<div className="grid leading-tight group-data-[collapsible=icon]:hidden">
							<span className="text-sm font-semibold">Operación en Terreno</span>
							<span className="text-muted-foreground text-[11px]">{OPERATOR.contractor}</span>
						</div>
					</div>
				</SidebarHeader>
				<SidebarContent>
					{NAV_SECTIONS.map((section) => (
						<SidebarGroup key={section.label}>
							<SidebarGroupLabel>{section.label}</SidebarGroupLabel>
							<SidebarGroupContent>
								<SidebarMenu>
									{section.items.map((item) => (
										<SidebarMenuItem key={item.href}>
											<SidebarMenuButton
												isActive={isActivePath(pathname, item.href)}
												tooltip={item.title}
												className="text-sidebar-foreground/70 font-medium [&_svg]:text-sidebar-foreground/60 hover:text-sidebar-foreground hover:[&_svg]:text-sidebar-foreground data-active:bg-primary/10 data-active:text-primary data-active:[&_svg]:text-primary"
												render={
													<Link href={item.href}>
														<HugeiconsIcon icon={item.icon} strokeWidth={1.8} />
														<span>{item.title}</span>
													</Link>
												}
											/>
										</SidebarMenuItem>
									))}
								</SidebarMenu>
							</SidebarGroupContent>
						</SidebarGroup>
					))}
				</SidebarContent>
				<SidebarFooter>
					<p className="text-muted-foreground px-2 pb-1 text-[11px] leading-snug group-data-[collapsible=icon]:hidden">
						Maqueta funcional · datos ficticios
					</p>
				</SidebarFooter>
			</Sidebar>
			<SidebarInset>
				<header className="bg-background/95 sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b px-4 backdrop-blur">
					<SidebarTrigger className="-ml-1" />
					<Separator orientation="vertical" className="h-5!" />
					<div className="min-w-0 leading-tight">
						<p className="truncate text-sm font-medium">
							{OPERATOR.name} — {OPERATOR.line}
						</p>
					</div>
					<p className="text-muted-foreground ml-auto hidden text-xs tabular-nums sm:block">
						{formatLongDate(DEMO_TODAY)}
					</p>
				</header>
				<div className="flex flex-1 flex-col">{children}</div>
			</SidebarInset>
		</SidebarProvider>
	)
}
