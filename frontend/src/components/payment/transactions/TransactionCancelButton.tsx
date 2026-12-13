import { Button } from "@/components/ui/button"
import { useTranslations } from "next-intl"
import { FunctionComponent } from "react"
import { useMutation } from "@tanstack/react-query"
import { toast } from "@/components/ui/toast"
import { cancelTransactionWalletTransactionsTxnCancelPost } from "src/codegen"

interface Props {
  id: string
  onSuccess?: () => void
  className?: string
  disabled?: boolean
}

const TransactionCancelButton: FunctionComponent<Props> = ({
  id,
  onSuccess,
  className,
  disabled = false,
}) => {
  const t = useTranslations()
  const cancel = useMutation({
    mutationFn: () =>
      cancelTransactionWalletTransactionsTxnCancelPost(id, {
        withCredentials: true,
      }),
    onSuccess: () => {
      toast.success(t("transaction-cancelled"))
      onSuccess?.()
    },
    onError: () => toast.error(t("network-error-try-again")),
  })

  return (
    <Button
      size="lg"
      type="button"
      disabled={disabled || cancel.isPending || cancel.isSuccess}
      className={className}
      onClick={() => cancel.mutate()}
      variant="secondary"
    >
      {t("transaction-cancel")}
    </Button>
  )
}

export default TransactionCancelButton
