import { pageContent } from "src/components/page-styles"
import { Skeleton } from "@/components/ui/skeleton"
import { appCardBase } from "@/components/ui/card"
import { Search } from "lucide-react"

export default function SetupLoading() {
  return (
    <div className={`${pageContent} mt-12 space-y-10`}>
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-3">
        <Skeleton className="h-9 w-56 max-w-full" />
        <Skeleton className="h-6 w-full" />
      </div>
      {/* Search Input Skeleton */}
      <div className="relative mx-auto max-w-2xl" aria-hidden="true">
        <Skeleton className="h-12 w-full rounded-xl" />
        <Search className="absolute inset-s-2 top-3.5 size-5 text-caption" />
      </div>

      {/* Distribution Grid Skeleton */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 21 }).map((_, index) => (
          <div
            key={index}
            className={`${appCardBase} flex min-w-0 items-center gap-4 px-8 py-6`}
          >
            {/* Distro Logo Skeleton */}
            <Skeleton className="size-24 rounded-lg flex-shrink-0" />

            {/* Distro Name Skeleton */}
            <div className="flex-1 min-w-0">
              <Skeleton className="h-6 w-full max-w-32" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
