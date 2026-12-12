/**
 * MaintenanceSkeleton — structural placeholder while the page suspends
 * (useSearchParams needs a Suspense boundary).
 */

import { Skeleton } from "@/components/ui/skeleton"

export function MaintenanceSkeleton() {
	return (
		<div className="gap-page flex flex-col" aria-hidden="true">
			<Skeleton className="h-10 w-64" />
			<Skeleton className="h-28 w-full rounded-xl" />
			<Skeleton className="h-96 w-full rounded-xl" />
		</div>
	)
}
