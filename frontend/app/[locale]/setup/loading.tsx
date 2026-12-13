import { pageContent } from "src/components/page-styles"
import { Skeleton } from "@/components/ui/skeleton"
import { appCardBase } from "@/components/ui/card"
import { MagnifyingGlassIcon } from "@heroicons/react/20/solid"

export default function SetupLoading() {
  return (
    <div className={`${pageContent} mt-12 space-y-10`}>
      {/* Search Input Skeleton */}
      <div className="relative">
        <div className="absolute inset-y-0 start-0 flex items-center ps-2">
          <button
            className="rounded-full p-1 opacity-50"
            aria-hidden="true"
            tabIndex={-1}
          >
            <MagnifyingGlassIcon className="size-5 text-flathub-spanish-gray" />
          </button>
        </div>
        <div className="block w-full rounded-lg bg-flathub-gainsborow/50 py-4 ps-10 pe-2 text-sm dark:bg-flathub-granite-gray/70 h-12">
          <div className="h-4 w-24 bg-flathub-dark-gunmetal/30 dark:bg-flathub-sonic-silver/50 rounded animate-pulse" />
        </div>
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
