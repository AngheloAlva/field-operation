import { HugeiconsIcon } from "@hugeicons/react"
import type { IconSvgElement } from "@hugeicons/react"

import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty"

/** Titled empty state for screens not built yet. */
export function PlaceholderPage({
	title,
	description,
	icon,
}: {
	title: string
	description: string
	icon: IconSvgElement
}) {
	return (
		<div className="flex flex-1 p-6">
			<Empty className="border">
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<HugeiconsIcon icon={icon} strokeWidth={1.8} />
					</EmptyMedia>
					<EmptyTitle>{title}</EmptyTitle>
					<EmptyDescription>{description}</EmptyDescription>
				</EmptyHeader>
			</Empty>
		</div>
	)
}
