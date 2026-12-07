import { paymentFlowText } from "src/components/payment/PaymentFlow.messages"
import { useQuery } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { FunctionComponent, ReactNode } from "react"
import DeleteCardButton from "./DeleteCardButton"
import { getWalletinfoWalletWalletinfoGet } from "src/codegen"
import { CardInfo, CardInfoSkeleton } from "./CardInfo"
import { appCardBase } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

const SavedCards: FunctionComponent = () => {
  const t = useTranslations()

  const walletQuery = useQuery({
    queryKey: ["/walletinfo"],
    queryFn: ({ signal }) =>
      getWalletinfoWalletWalletinfoGet({
        withCredentials: true,
        signal,
      }),
  })

  let content: ReactNode
  if (walletQuery.isPending) {
    content = <CardInfoSkeleton />
  } else if (walletQuery.isError) {
    content = (
      <>
        <p className="text-flathub-granite-gray dark:text-flathub-gray-x11">
          {t("saved-cards-load-error")}
        </p>
        <Button
          type="button"
          variant="secondary"
          className="mt-3"
          disabled={walletQuery.isFetching}
          onClick={() => walletQuery.refetch({ cancelRefetch: false })}
        >
          {t("try-again")}
        </Button>
      </>
    )
  } else if (walletQuery.isSuccess) {
    content =
      walletQuery.data.data.cards.length == 0 ? (
        <p className="text-flathub-granite-gray dark:text-flathub-gray-x11">
          {t("no-saved-payment-methods")}
        </p>
      ) : (
        <div className="flex flex-col gap-5 md:flex-row md:flex-wrap">
          {walletQuery.data.data.cards.map((card) => (
            <div key={card.id} className="flex flex-col items-center gap-2">
              <CardInfo card={card} />
              <DeleteCardButton card={card} />
            </div>
          ))}
        </div>
      )
  }

  return (
    <div className={`${appCardBase} p-6`}>
      <h3 className="mb-4 text-xl font-semibold">
        {paymentFlowText("saved-cards")}
      </h3>
      {content}
    </div>
  )
}

export default SavedCards
