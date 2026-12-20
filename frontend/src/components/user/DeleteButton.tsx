import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { FunctionComponent, useState } from "react"
import { toast } from "@/components/ui/toast"
import { useUserDispatch } from "../../context/user-info"
import Modal from "../Modal"
import { useMutation } from "@tanstack/react-query"
import { AxiosError, isAxiosError } from "axios"
import {
  doDeleteuserAuthDeleteuserDelete,
  getDeleteuserAuthDeleteuserGet,
} from "src/codegen"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

const DeleteButton: FunctionComponent = () => {
  const t = useTranslations()
  const dispatch = useUserDispatch()
  const router = useRouter()

  const [token, setToken] = useState<string>()
  const [text, setText] = useState("")

  const prepareDeleteUserMutation = useMutation({
    mutationKey: ["prepare-delete"],
    mutationFn: async () =>
      getDeleteuserAuthDeleteuserGet({
        withCredentials: true,
      }),
    onSuccess: (data) => {
      setToken(data.data.token)
    },
    onError: (e: AxiosError<{ detail: string }>) => {
      switch (e.response?.data?.detail) {
        case "cannot_abandon_app":
          toast.error(t("cannot-abandon-app"))
          break

        default:
          toast.error(t("network-error-try-again"))
      }
    },
  })

  const deleteUserMutation = useMutation({
    mutationKey: ["delete", token],
    // An offline deletion must not be queued for the next reconnect.
    networkMode: "always",
    mutationFn: async () =>
      doDeleteuserAuthDeleteuserDelete(
        { token },
        {
          withCredentials: true,
        },
      ),
    onSuccess: () => {
      setToken(undefined)
      setText("")
      dispatch({ type: "logout" })
      router.push("/")
    },
  })

  const entry = t("delete-account-entry")
  const instruction = t("entry-confirmation-prompt", { text: entry })
  const { error, isPending } = deleteUserMutation
  const tokenMismatch =
    isAxiosError(error) && error.response?.data?.detail === "token mismatch"

  const close = () => {
    setToken(undefined)
    setText("")
  }

  return (
    <>
      <Button
        size="sm"
        disabled={prepareDeleteUserMutation.isPending || isPending}
        onClick={() => prepareDeleteUserMutation.mutate()}
        variant="destructive"
      >
        {t("delete-account")}
      </Button>

      <Modal
        shown={!!token}
        title={t("delete-account-prompt")}
        description={instruction}
        dismissible={!isPending}
        onClose={close}
        cancelButton={{ onClick: close }}
        submitButton={{
          label: isPending ? t("deleting-account") : t("delete-account"),
          variant: "destructive",
          disabled:
            !token || isPending || tokenMismatch || !entry || text !== entry,
          onClick: () => deleteUserMutation.mutate(),
        }}
      >
        <Input
          aria-label={instruction}
          value={text}
          disabled={isPending || tokenMismatch}
          onChange={(event) => setText(event.target.value)}
        />
        {error && (
          <p role="alert" className="mt-2 text-sm text-error-text">
            {tokenMismatch
              ? t("account-deletion-token-mismatch")
              : t("network-error-try-again")}
          </p>
        )}
      </Modal>
    </>
  )
}

export default DeleteButton
