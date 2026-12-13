import { useTranslations } from "next-intl"
import { useCallback, useState } from "react"
import { toast } from "@/components/ui/toast"
import Spinner from "../../../Spinner"
import { useMutation } from "@tanstack/react-query"
import {
  GetAppstreamAppstreamAppIdGet200,
  redeemTokenVendingappAppIdTokensRedeemTokenPost,
} from "src/codegen"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

/**
 * A set of controls for redemption of application ownership tokens.
 */
const TokenRedeemDialog = ({
  app,
}: {
  app: Pick<GetAppstreamAppstreamAppIdGet200, "id">
}) => {
  const t = useTranslations()

  const [text, setText] = useState("")

  const textUpdate = useCallback((event) => setText(event.target.value), [])

  const redeemVendingToken = useMutation({
    mutationFn: () => {
      // Strip leading and trailing whitespace characters
      const token = text.trim()

      return redeemTokenVendingappAppIdTokensRedeemTokenPost(app.id, token, {
        withCredentials: true,
      })
    },
    onSuccess: (data) => {
      if (data.data?.status === "failure") {
        toast.error(t("token-failed"))
      }
      if (data.data?.status === "success") {
        setText("")
        toast.success(t("token-redeemed"))
      }
    },
    onError: (error) => {
      toast.error(t(error.message))
    },
  })

  if (redeemVendingToken.isPending) {
    return <Spinner size={"s"} />
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (text.trim()) {
          redeemVendingToken.mutate()
        }
      }}
      className="mt-3 flex flex-col gap-3 sm:flex-row"
    >
      <Input
        type="text"
        aria-label={t("token-redeem-placeholder")}
        placeholder={t("token-redeem-placeholder")}
        value={text}
        onChange={textUpdate}
        variant="surface"
        className="h-12 w-full border-0 bg-secondary text-secondary-foreground shadow-none focus-visible:ring-2"
      />
      <Button
        size="xl"
        variant="secondary"
        disabled={text.trim().length === 0}
        type="submit"
        className="h-12 font-medium"
      >
        {t("redeem-token")}
      </Button>
    </form>
  )
}

export default TokenRedeemDialog
