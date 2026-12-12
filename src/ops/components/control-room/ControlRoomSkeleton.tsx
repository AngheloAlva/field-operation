/**
 * ControlRoomSkeleton — structural placeholder shown while the page suspends
 * (useSearchParams needs a Suspense boundary). Mirrors the page rhythm:
 * header, status rail, hero diagram, annunciator.
 */

import { Skeleton } from "@/components/ui/skeleton"

export function ControlRoomSkeleton() {
	return (
		<div className="gap-page flex flex-1 flex-col p-4" aria-hidden="true">
			<Skeleton className="h-10 w-64" />
			<Skeleton className="h-24 w-full rounded-xl" />
			<Skeleton className="h-80 w-full rounded-xl" />
			<Skeleton className="h-28 w-full rounded-xl" />
		</div>
	)
}
