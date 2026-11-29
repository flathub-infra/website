import { FunctionComponent, ReactElement, useState, useEffect } from "react"
import Spinner from "../../Spinner"
import TransactionCancelButton from "../transactions/TransactionCancelButton"
import CardSelect from "./CardSelect"
import PaymentForm from "./PaymentForm"
import TermsAgreement from "./TermsAgreement"
import { useQuery } from "@tanstack/react-query"
import { getWalletinfoWalletWalletinfoGet, Transaction } from "src/codegen"
import { useRouter } from "src/i18n/navigation"
import { useSearchParams } from "next/navigation"
import { cn } from "@/lib/utils"
import type { CheckoutIntent } from "./stripe"
import { useLocale, useTranslations } from "next-intl"
import { formatCurrency } from "src/utils/localize"
import TransactionHeading from "../TransactionHeading"
import { paymentSurface } from "../payment-styles"

enum Stage {
  TermsAgreement,
  CardSelect,
  AmountInput,
}

const detailsPage = "/payment/details"

export const TransactionCancelButtonPrep = ({
  className,
  transactionId,
  disabled = false,
}: {
  className?: string
  transactionId: string
  disabled?: boolean
}) => {
  const router = useRouter()
  return (
    <TransactionCancelButton
      id={transactionId}
      className={cn("w-full sm:w-auto", className)}
      disabled={disabled}
      onSuccess={() => router.push(`${detailsPage}/${transactionId}`)}
    />
  )
}

const Checkout: FunctionComponent<{
  transaction: Transaction
  intent: CheckoutIntent
  onError: (error: unknown) => Promise<void>
}> = ({ transaction, intent, onError }) => {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { id: transactionId } = transaction.summary
  const t = useTranslations()
  const locale = useLocale()
  const total = formatCurrency(
    transaction.summary.value / 100,
    locale,
    transaction.summary.currency,
  )

  const termsStorageKey = `payment_terms_${transactionId}`

  const getInitialStage = (): Stage => {
    const stageParam = searchParams.get("stage")

    const storedTerms =
      typeof window !== "undefined"
        ? sessionStorage.getItem(termsStorageKey)
        : null

    if (transaction.summary.kind === "purchase") {
      if (stageParam === "cards" || stageParam === "payment") {
        if (storedTerms === "true") {
          return stageParam === "payment" ? Stage.AmountInput : Stage.CardSelect
        }
      }
      return Stage.TermsAgreement
    }

    if (stageParam === "payment") {
      return Stage.AmountInput
    }
    return Stage.CardSelect
  }

  const getInitialTermsAgreed = (): boolean => {
    if (transaction.summary.kind !== "purchase") {
      return true
    }

    if (typeof window !== "undefined") {
      const stored = sessionStorage.getItem(termsStorageKey)
      return stored === "true"
    }
    return false
  }

  const [currentStage, setStage] = useState(getInitialStage())
  const [termsAgreed, setTermsAgreed] = useState(getInitialTermsAgreed())

  const updateStage = (newStage: Stage) => {
    setStage(newStage)

    const stageMap = {
      [Stage.TermsAgreement]: "terms",
      [Stage.CardSelect]: "cards",
      [Stage.AmountInput]: "payment",
    }

    const params = new URLSearchParams(searchParams.toString())
    params.set("stage", stageMap[newStage])
    router.replace(`?${params.toString()}`)
  }

  const agreeToTerms = () => {
    setTermsAgreed(true)
    if (typeof window !== "undefined") {
      sessionStorage.setItem(termsStorageKey, "true")
    }
    updateStage(Stage.CardSelect)
  }

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined") {
        const status = transaction.summary.status
        if (status === "success" || status === "cancelled") {
          sessionStorage.removeItem(termsStorageKey)
        }
      }
    }
  }, [transaction.summary.status, termsStorageKey])

  // Cards should only be retrieved once
  const walletQuery = useQuery({
    queryKey: ["/walletinfo"],
    queryFn: async ({ signal }) => {
      const wallet = await getWalletinfoWalletWalletinfoGet({
        withCredentials: true,
        signal,
      })

      return wallet
    },
    enabled: termsAgreed,
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  useEffect(() => {
    if (
      walletQuery.isSuccess &&
      walletQuery.data &&
      currentStage === Stage.CardSelect
    ) {
      const hasCards = walletQuery.data.data.cards.length > 0
      if (!hasCards) {
        updateStage(Stage.AmountInput)
      }
    }
  }, [walletQuery.isSuccess, walletQuery.data, currentStage, updateStage])

  const { data } = walletQuery
  const cards = data?.data.cards ?? []

  let flowContent: ReactElement
  switch (currentStage) {
    case Stage.TermsAgreement:
      flowContent = (
        <TermsAgreement
          onConfirm={agreeToTerms}
          transactionId={transactionId}
        />
      )
      break
    case Stage.CardSelect:
      flowContent = (
        <CardSelect
          onError={onError}
          intent={intent}
          transaction={transaction}
          walletQuery={walletQuery}
          submit={() => router.push(`${detailsPage}/${transactionId}`)}
          skip={() => updateStage(Stage.AmountInput)}
        />
      )
      break
    case Stage.AmountInput:
      flowContent = (
        <PaymentForm
          onError={onError}
          intent={intent}
          transactionId={transactionId}
          total={total}
          callbackPage={`${detailsPage}/${transactionId}`}
          canGoBack={cards.length > 0}
          goBack={() => updateStage(Stage.CardSelect)}
        />
      )
      break
    // Loading is a safe default rendering
    default:
      flowContent = <Spinner size="m" />
  }

  return (
    <div
      className={`${paymentSurface} mx-auto my-8 flex w-full max-w-xl flex-col gap-5 px-3 sm:px-0`}
    >
      <TransactionHeading title={t("checkout")} summary={transaction.summary} />
      {flowContent}
    </div>
  )
}

export default Checkout
