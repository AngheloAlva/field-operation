"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import {
	BookOpen01Icon,
	ClipboardIcon,
	DashboardSpeed02Icon,
	DashboardSquare02Icon,
	FileChartColumnIcon,
	FlashIcon,
	MapPinIcon,
	PipelineIcon,
	Refresh01Icon,
	RepairIcon,
	Route01Icon,
	ShieldEnergyIcon,
	SmartPhone01Icon,
	TaskDaily01Icon,
	Wrench01Icon,
} from "@hugeicons/core-free-icons"
import Link from "next/link"
import { usePathname } from "next/navigation"
import type { ReactNode } from "react"

import { Separator } from "@/components/ui/separator"
import { RESET_DEMO_LABEL } from "@/components/reset-demo-button"
import { ThemeToggle } from "@/components/theme-toggle"
import { GuidedTour, TourButton } from "@/components/tour/guided-tour"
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
import {
	DEMO_NOTICE,
	OPERATOR_MONOGRAM,
	PRODUCT_NAME,
	STUDIO_CREDIT,
	STUDIO_URL,
} from "@/lib/brand"
import { OPERATOR } from "@/lib/seed/corridor"
import { resetDemo } from "@/lib/reset-demo"
import { isPatrolPath, PATRULLAJE_HABILITADO } from "@/lib/features"
import { cn } from "@/lib/utils"
import { TopBarSignals } from "@/ops/components/turno/TopBarSignals"

const ALL_NAV_SECTIONS = [
	{
		label: "Operación del ducto",
		items: [
			{ title: "Vista de la línea", href: "/linea", icon: PipelineIcon },
			{ title: "Sala de control", href: "/sala-de-control", icon: DashboardSquare02Icon },
			{ title: "Informe diario", href: "/informe-diario", icon: TaskDaily01Icon },
			{ title: "Mantenimiento", href: "/mantenimiento", icon: RepairIcon },
			{ title: "Protección catódica", href: "/proteccion-catodica", icon: FlashIcon },
			{ title: "Reportes", href: "/reportes", icon: FileChartColumnIcon },
		],
	},
	{
		label: "Patrullaje",
		items: [
			{ title: "Torre de control", href: "/torre-de-control", icon: DashboardSpeed02Icon },
			{ title: "Ejecuciones", href: "/ejecuciones", icon: Route01Icon },
			{ title: "Integridad de rondas", href: "/integridad", icon: ShieldEnergyIcon },
			{ title: "Solicitudes", href: "/solicitudes", icon: Wrench01Icon },
			{ title: "Terreno", href: "/terreno", icon: SmartPhone01Icon },
		],
	},
	{
		label: "Configuración",
		items: [
			{ title: "Formularios", href: "/formularios", icon: ClipboardIcon },
			{ title: "Puntos y rutas", href: "/admin", icon: MapPinIcon },
			{ title: "Glosario", href: "/glosario", icon: BookOpen01Icon },
		],
	},
] as const

/** Sidebar groups; patrol entries (and a group left empty) drop out with the switch off. */
const NAV_SECTIONS = ALL_NAV_SECTIONS.map((section) => ({
	label: section.label,
	items: section.items.filter((item) => PATRULLAJE_HABILITADO || !isPatrolPath(item.href)),
})).filter((section) => section.items.length > 0)

function OperatorMark() {
	return (
		<div
			aria-hidden
			className="bg-primary text-primary-foreground relative flex size-8 shrink-0 items-start justify-center overflow-hidden rounded-lg pt-1 text-[13px] font-bold tracking-wide"
		>
			{OPERATOR_MONOGRAM}
			<svg viewBox="0 0 32 32" className="absolute inset-0 size-full" fill="none">
				<path
					d="M4 24c4.5 0 6-6.5 11-6.5s6.5 4 13 4"
					stroke="currentColor"
					strokeOpacity={0.55}
					strokeWidth={2}
					strokeLinecap="round"
				/>
			</svg>
		</div>
	)
}

/** Standard fiction notice, verbatim at every width. */
function DemoNotice({ className }: { className?: string }) {
	return (
		<p
			className={cn(
				"border-primary/25 bg-primary/5 text-primary rounded-full border px-2.5 py-1 text-[13px] leading-none font-medium whitespace-nowrap",
				className
			)}
		>
			{DEMO_NOTICE}
		</p>
	)
}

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
					<div className="flex items-center gap-2 px-2 py-1.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
						<OperatorMark />
						<div className="grid leading-tight group-data-[collapsible=icon]:hidden">
							<span className="text-sm font-semibold">{PRODUCT_NAME}</span>
							<span className="text-muted-foreground text-[13px]">{OPERATOR.name}</span>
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
												className="text-sidebar-foreground/70 [&_svg]:text-sidebar-foreground/60 hover:text-sidebar-foreground hover:[&_svg]:text-sidebar-foreground data-active:bg-primary/10 data-active:text-primary data-active:[&_svg]:text-primary font-medium"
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
					<SidebarMenu>
						<SidebarMenuItem>
							<SidebarMenuButton
								tooltip={RESET_DEMO_LABEL}
								className="text-sidebar-foreground/70 [&_svg]:text-sidebar-foreground/60 hover:text-sidebar-foreground font-medium"
								onClick={() => resetDemo()}
							>
								<HugeiconsIcon icon={Refresh01Icon} strokeWidth={1.8} />
								<span>{RESET_DEMO_LABEL}</span>
							</SidebarMenuButton>
						</SidebarMenuItem>
					</SidebarMenu>
					<div className="grid gap-1 px-2 pb-1 text-[13px] leading-snug group-data-[collapsible=icon]:hidden">
						{PATRULLAJE_HABILITADO && (
							<p className="text-muted-foreground">Rondas contratadas a {OPERATOR.contractor}</p>
						)}
						<a
							href={STUDIO_URL}
							target="_blank"
							rel="noopener noreferrer"
							className="text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
						>
							{STUDIO_CREDIT}
						</a>
					</div>
				</SidebarFooter>
			</Sidebar>
			<SidebarInset className="min-w-0">
				<header className="bg-background/95 sticky top-0 z-20 border-b backdrop-blur print:hidden">
					<div className="flex h-14 shrink-0 items-center gap-2 px-3 sm:gap-3 sm:px-4">
						<SidebarTrigger className="-ml-1" />
						<Separator orientation="vertical" className="h-5! max-sm:hidden" />
						<div className="sm:hidden" title={OPERATOR.name}>
							<OperatorMark />
							<span className="sr-only">{OPERATOR.name}</span>
						</div>
						<div className="min-w-0 leading-tight max-sm:hidden">
							<p className="truncate text-sm font-medium">
								{OPERATOR.name}
								<span className="max-2xl:hidden"> — {OPERATOR.line}</span>
							</p>
						</div>
						<div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-3">
							{/* Time, shift and save status: always in sight on wide screens… */}
							<TopBarSignals className="max-xl:hidden" />
							<DemoNotice className="max-sm:hidden" />
							<ThemeToggle />
							<TourButton />
						</div>
					</div>
					{/* …and on their own row where the bar has no room for them. */}
					<div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t px-3 py-1.5 sm:px-4 xl:hidden">
						<TopBarSignals className="flex-wrap" />
						{/* The phone bar has no room for the notice next to the buttons. */}
						<DemoNotice className="sm:hidden" />
					</div>
				</header>
				<div className="flex flex-1 flex-col">{children}</div>
				<GuidedTour />
			</SidebarInset>
		</SidebarProvider>
	)
}
