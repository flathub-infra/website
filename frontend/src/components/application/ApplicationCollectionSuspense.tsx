import { Suspense, type ComponentProps } from "react"
import ApplicationCollection from "./Collection"
import { ApplicationCardSkeletons, ApplicationGrid } from "./ApplicationGrid"
import { Skeleton } from "@/components/ui/skeleton"

interface Props extends ComponentProps<typeof ApplicationCollection> {}

const ApplicationCollectionSkeleton = () => {
  return (
    <section className="flex flex-col gap-3">
      {/* Skeleton for header */}
      <div className="gap-2 flex sm:flex-row flex-col sm:items-center justify-between pb-2">
        <div>
          <Skeleton className="h-8 w-48 mb-2" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>

      <ApplicationGrid className="auto-rows-fr">
        <ApplicationCardSkeletons count={21} />
      </ApplicationGrid>
    </section>
  )
}

export default function ApplicationCollectionSuspense(props: Props) {
  return (
    <Suspense fallback={<ApplicationCollectionSkeleton />}>
      <ApplicationCollection {...props} />
    </Suspense>
  )
}
