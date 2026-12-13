import { useTranslations } from "next-intl"
import { FunctionComponent, useEffect, useState } from "react"

import { toast } from "@/components/ui/toast"
import { useUserContext } from "../../../context/user-info"
import Spinner from "../../Spinner"
import { TransactionSummary } from "src/codegen/model/transactionSummary"
import { getTransactionsWalletTransactionsGet } from "src/codegen"
import { TransactionHistoryTable } from "./TransactionHistoryTable"
import { appCardBase } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

const perPage = 10

const TransactionHistory: FunctionComponent = () => {
  const user = useUserContext()
  if (!user.info || user.loading) {
    return null
  }

  return <TransactionPages key={user.info.invite_code} />
}

function TransactionPages() {
  const t = useTranslations()
  // Total count of transactions unknown, end determined when encountered
  const [page, setPage] = useState(0)
  const [endPage, setEndPage] = useState<number>(null)

  const [transactions, setTransactions] = useState<TransactionSummary[]>(null)
  const [failed, setFailed] = useState(false)
  const needsPage =
    !transactions || (page > 0 && transactions.length <= page * perPage)
  const since = page > 0 ? transactions?.[page * perPage - 1]?.id : null

  useEffect(() => {
    if (!needsPage || failed) {
      return
    }
    const controller = new AbortController()

    getTransactionsWalletTransactionsGet(
      {
        sort: "recent",
        since,
        limit: perPage,
      },
      {
        withCredentials: true,
        signal: controller.signal,
      },
    )
      .then((response) => {
        if (controller.signal.aborted) {
          return
        }
        if (page > 0 && response.data.length === 0) {
          setEndPage(page - 1)
          setPage(page - 1)
          toast.info(t("no-more-transactions"))
        } else {
          setTransactions((prev) => [...(prev ?? []), ...response.data])
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setFailed(true)
        }
      })
    return () => controller.abort()
  }, [needsPage, failed, since, page, t])

  return (
    <div className={`${appCardBase} p-6`}>
      <h3 className="mb-4 text-xl font-semibold">{t("transaction-history")}</h3>
      {failed ? (
        <>
          <p className="text-flathub-granite-gray dark:text-flathub-gray-x11">
            {t("transaction-history-load-error")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {page > 0 && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setPage(page - 1)
                  setFailed(false)
                }}
              >
                {t("previous-page")}
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={() => setFailed(false)}
            >
              {t("try-again")}
            </Button>
          </div>
        </>
      ) : needsPage ? (
        <Spinner size="m" text={t("loading")} />
      ) : (
        <TransactionHistoryTable
          transactions={transactions}
          perPage={perPage}
          page={page}
          endPage={endPage}
          setPage={setPage}
        />
      )}
    </div>
  )
}

export default TransactionHistory
