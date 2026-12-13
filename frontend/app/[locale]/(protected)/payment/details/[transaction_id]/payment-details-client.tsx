"use client"

import { pageContent } from "src/components/page-styles"
import { useTranslations } from "next-intl"
import { ReactElement, useEffect } from "react"
import { useUserContext, useUserDispatch } from "src/context/user-info"
import Breadcrumbs from "../../../../../../src/components/Breadcrumbs"
import TransactionDetails from "../../../../../../src/components/payment/transactions/TransactionDetails"
import Spinner from "../../../../../../src/components/Spinner"
import LoginGuard from "../../../../../../src/components/login/LoginGuard"
import { useGetTransactionByIdWalletTransactionsTxnGet } from "../../../../../../src/codegen"

interface Props {
  transactionId: string
}

export default function PaymentDetailsClient({ transactionId }: Props) {
  const t = useTranslations()
  const { info } = useUserContext()
  const dispatch = useUserDispatch()

  const query = useGetTransactionByIdWalletTransactionsTxnGet(transactionId, {
    axios: {
      withCredentials: true,
    },
    query: {
      enabled: !!transactionId,
      refetchOnMount: "always",
      refetchInterval: (query) =>
        query.state.data?.data.summary.status === "pending" ? 3000 : false,
    },
  })

  const summary = query.data?.data.summary
  useEffect(() => {
    if (
      query.isFetchedAfterMount &&
      query.isSuccess &&
      summary?.kind === "purchase" &&
      summary.status === "success" &&
      summary.recipient &&
      info &&
      !info.owned_flatpaks?.includes(summary.recipient)
    ) {
      dispatch({
        type: "login",
        info: {
          ...info,
          owned_flatpaks: [...(info.owned_flatpaks ?? []), summary.recipient],
        },
      })
    }
  }, [query.isFetchedAfterMount, query.isSuccess, summary, info, dispatch])
  let content: ReactElement

  if (!query.isFetchedAfterMount) {
    content = <Spinner size="l" />
  } else if (query.isError) {
    content = (
      <>
        <h1 className="my-8 text-4xl font-extrabold">{t("whoops")}</h1>
        <p role="alert">{t("failed-to-load-refresh")}</p>
      </>
    )
  } else {
    content = <TransactionDetails transaction={query.data.data} />
  }

  const pages = [
    {
      href: "/wallet",
      name: t("user-wallet"),
      current: false,
    },
    {
      href: `/payment/details/${transactionId}`,
      name: t("transaction-summary"),
      current: true,
    },
  ]

  return (
    <div className={`${pageContent} pt-4`}>
      <LoginGuard>
        <Breadcrumbs pages={pages} />
        {content}
      </LoginGuard>
    </div>
  )
}
