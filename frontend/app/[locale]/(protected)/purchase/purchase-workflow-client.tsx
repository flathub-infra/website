"use client"

import { useTranslations } from "next-intl"
import { useEffect, useEffectEvent, useState } from "react"
import { isAxiosError } from "axios"
import Spinner from "src/components/Spinner"
import { usePendingTransaction } from "src/hooks/usePendingTransaction"
import {
  checkPurchasesPurchasesCheckPurchasesPost,
  getUpdateTokenPurchasesGenerateUpdateTokenPost,
} from "src/codegen"
import { useRouter } from "src/i18n/navigation"
import { Button } from "@/components/ui/button"
import { useSearchParams } from "next/navigation"

const PERMITTED_REDIRECTS = [
  /^http:\/\/localhost:\d+\/$/,
  /^http:\/\/127.0.0.1:\d+\/$/,
]

export default function PurchaseWorkflowClient() {
  const t = useTranslations()
  const router = useRouter()
  const [pending, setPending] = usePendingTransaction()
  const [error, setError] = useState("")
  const [attempt, setAttempt] = useState(0)
  const params = useSearchParams()
  const returnUrl = params.get("return")
  const refs = params.get("refs")

  const resume = useEffectEvent(async (signal: AbortSignal) => {
    const fromInstaller = returnUrl !== null && refs !== null
    const redirect = fromInstaller ? returnUrl : pending?.redirect
    const appIDs = fromInstaller ? refs.split(";") : pending?.appIDs
    if (
      !appIDs?.length ||
      !redirect ||
      !PERMITTED_REDIRECTS.some((r) => r.test(redirect))
    ) {
      setError("incorrect-redirect")
      return
    }
    const options = { withCredentials: true, signal }
    try {
      await checkPurchasesPurchasesCheckPurchasesPost(appIDs, options)
    } catch (err) {
      if (signal.aborted) {
        return
      }
      const response = isAxiosError(err) ? err.response : undefined
      if (response?.data?.detail === "not_logged_in") {
        setPending({ redirect, appIDs, missingAppIDs: [] })
        router.replace("/login")
      } else if (
        response?.data?.detail === "purchase_necessary" &&
        typeof response.headers["missing-appids"] === "string"
      ) {
        setPending({
          redirect,
          appIDs,
          missingAppIDs: response.headers["missing-appids"]
            .split(",")
            .filter(Boolean),
        })
        router.replace("/purchase/checkout")
      } else {
        setError("network-error-try-again")
      }
      return
    }
    try {
      const result =
        await getUpdateTokenPurchasesGenerateUpdateTokenPost(options)
      const callback = await fetch(
        `${redirect}success?token=${encodeURIComponent(result.data.token)}`,
        { signal },
      )
      if (!callback.ok) {
        setError("app-install-error-try-again")
        return
      }
      setPending(null)
      router.replace("/purchase/finished")
    } catch {
      if (!signal.aborted) {
        setError("app-install-error-try-again")
      }
    }
  })

  useEffect(() => {
    const controller = new AbortController()
    void resume(controller.signal)
    return () => controller.abort()
  }, [attempt, returnUrl, refs])

  return (
    <div className="mx-auto my-8 w-11/12 max-w-xl">
      {error ? (
        <>
          <p role="alert">{t(error)}</p>
          <Button
            className="mt-4"
            onClick={() => {
              setError("")
              setAttempt(attempt + 1)
            }}
          >
            {t("try-again")}
          </Button>
        </>
      ) : (
        <Spinner size="m" />
      )}
    </div>
  )
}
