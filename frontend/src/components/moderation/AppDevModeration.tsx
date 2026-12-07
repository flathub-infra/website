import { useTranslations } from "next-intl"
import { useSearchParams } from "next/navigation"
import { FunctionComponent, useEffect } from "react"
import { CheckCheck } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import { FieldLabel } from "@/components/ui/field"
import { usePathname, useRouter } from "src/i18n/navigation"
import { getReviewRow } from "./AppModeration"
import Pagination from "../Pagination"
import Spinner from "../Spinner"
import InlineError from "../InlineError"
import { useQuery } from "@tanstack/react-query"
import { getModerationAppModerationAppsAppIdGet } from "src/codegen"

interface Props {
  appId: string
}

export const AppDevModeration: FunctionComponent<Props> = ({ appId }) => {
  const t = useTranslations()
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const includeHistory = searchParams.get("reviewHistory") === "true"

  const PAGE_SIZE = 10
  const parsedPage = Number(searchParams.get("page") ?? 1)
  const currentPage =
    Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1
  const offset = (currentPage - 1) * PAGE_SIZE

  const query = useQuery({
    queryKey: ["moderation", appId, includeHistory, PAGE_SIZE, offset],
    queryFn: ({ signal }) =>
      getModerationAppModerationAppsAppIdGet(
        appId,
        {
          include_handled: includeHistory,
          include_outdated: includeHistory,
          limit: PAGE_SIZE,
          offset,
        },
        {
          withCredentials: true,
          signal,
        },
      ),
    enabled: !!appId,
  })

  const totalRequests = query.data?.data.requests_count ?? 0
  const pageCount = Math.ceil(totalRequests / PAGE_SIZE)
  const lastPage = Math.max(1, pageCount)
  const isPageOutOfRange = query.isSuccess && currentPage > lastPage
  const paramsString = searchParams.toString()

  useEffect(() => {
    if (!isPageOutOfRange) {
      return
    }

    const params = new URLSearchParams(paramsString)
    params.set("page", lastPage.toString())
    router.replace(`${pathname}?${params.toString()}`, { scroll: false })
  }, [isPageOutOfRange, lastPage, paramsString, pathname, router])

  const pages = Array.from({ length: pageCount }, (_, i) => i + 1)

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
          {t("moderation-dev-description")}
        </p>
        <FieldLabel className="min-h-11 cursor-pointer items-center font-normal">
          <Checkbox
            checked={includeHistory}
            onCheckedChange={(checked) => {
              const params = new URLSearchParams(searchParams.toString())
              params.delete("page")
              if (checked === true) {
                params.set("reviewHistory", "true")
              } else {
                params.delete("reviewHistory")
              }
              router.replace(`${pathname}?${params.toString()}`, {
                scroll: false,
              })
            }}
          />
          {t("app-management.review-history")}
        </FieldLabel>
      </div>
      {(query.isPending || isPageOutOfRange) && <Spinner size="m" />}
      {query.isError && (
        <InlineError error={t(query.error.message)} shown={true} />
      )}

      {query.isSuccess && !isPageOutOfRange && totalRequests === 0 && (
        <div role="status" className="flex items-center gap-2 px-4 py-3">
          <CheckCheck className="size-5 shrink-0" aria-hidden />
          <p className="font-semibold">
            {t(
              includeHistory
                ? "moderation-no-review-requests"
                : "app-management.no-pending-reviews",
            )}
          </p>
        </div>
      )}

      <div className="flex min-w-0 flex-col gap-4">
        {query.data?.data.requests.map(getReviewRow)}
      </div>

      <Pagination currentPage={currentPage} pages={pages} useQueryParams />
    </>
  )
}
