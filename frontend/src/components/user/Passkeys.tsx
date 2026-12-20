"use client"

import { FormEvent, useCallback, useState, useSyncExternalStore } from "react"
import { useFormatter, useTranslations } from "next-intl"
import { isAxiosError } from "axios"
import {
  browserSupportsWebAuthn,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
} from "@simplewebauthn/browser"
import {
  deletePasskeyAuthPasskeysPasskeyIdDelete,
  passkeyRegistrationOptionsAuthPasskeysRegistrationOptionsPost,
  passkeyRegistrationVerifyAuthPasskeysRegistrationVerifyPost,
  renamePasskeyAuthPasskeysPasskeyIdPatch,
  type PasskeyRegistrationVerifyRequestCredential,
  type PasskeySummary,
} from "src/codegen"
import { useListPasskeysAuthPasskeysGet } from "src/codegen/passkeys/passkeys"
import { getUserData } from "src/asyncs/login"
import { useUserContext, useUserDispatch } from "src/context/user-info"
import { useRouter } from "src/i18n/navigation"
import { useReauth } from "src/hooks/useReauth"
import ConfirmDialog from "../ConfirmDialog"
import { Button } from "@/components/ui/button"
import { appCardBase } from "@/components/ui/card"
import { FieldError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

import type { JSX } from "react"

const withCredentials = { withCredentials: true }
type NameDraft = { name: string; invalid?: boolean }

const Passkeys = (): JSX.Element => {
  const t = useTranslations()
  const format = useFormatter()
  const user = useUserContext()
  const dispatch = useUserDispatch()
  const router = useRouter()
  const { withReauth, reauthDialog } = useReauth()

  const profile = user.info?.invite_code
  const passkeys = useListPasskeysAuthPasskeysGet({
    query: {
      queryKey: ["/auth/passkeys", profile],
      enabled: profile !== undefined,
      gcTime: 0,
    },
    axios: withCredentials,
  })
  const list = passkeys.data?.data ?? null
  const supported = useSyncExternalStore(
    () => () => {},
    browserSupportsWebAuthn,
    () => null,
  )
  const [adding, setAdding] = useState<NameDraft>({ name: "" })
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<(NameDraft & { id: number }) | null>(
    null,
  )
  const [removing, setRemoving] = useState<PasskeySummary | null>(null)

  const fail = useCallback(
    async (error: unknown, onInvalidName?: () => void) => {
      const detail = isAxiosError(error)
        ? (error.response?.data as { detail?: unknown } | undefined)?.detail
        : undefined
      const responseStatus = isAxiosError(error)
        ? error.response?.status
        : undefined
      if (error instanceof Error && error.name === "NotAllowedError") {
        setStatus(t("passkey-canceled"))
      } else if (
        (error instanceof Error && error.name === "InvalidStateError") ||
        detail === "passkey_already_registered"
      ) {
        setStatus(t("passkey-already-registered"))
      } else if (detail === "invalid_passkey_name" && onInvalidName) {
        onInvalidName()
      } else if (responseStatus === 401) {
        await getUserData(dispatch)
        router.replace(`/login?returnTo=${encodeURIComponent("/settings")}`)
      } else if (responseStatus === 429) {
        setStatus(t("passkey-rate-limited"))
      } else if (
        isAxiosError(error) &&
        (responseStatus === undefined || responseStatus === 503)
      ) {
        setStatus(t("passkey-unavailable"))
      } else {
        setStatus(t("passkey-action-failed"))
      }
    },
    [dispatch, router, t],
  )

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = adding.name.trim()
    if (busy || !trimmed) {
      return
    }
    setBusy(true)
    setStatus(null)
    await withReauth(() =>
      passkeyRegistrationOptionsAuthPasskeysRegistrationOptionsPost(
        {},
        withCredentials,
      ),
    )
      .then(async (options) => {
        if (options === undefined) {
          return
        }
        const credential = await startRegistration({
          optionsJSON: options.data
            .options as unknown as PublicKeyCredentialCreationOptionsJSON,
        })
        await passkeyRegistrationVerifyAuthPasskeysRegistrationVerifyPost(
          {
            challenge_id: options.data.challenge_id,
            credential:
              credential as unknown as PasskeyRegistrationVerifyRequestCredential,
            name: trimmed,
          },
          withCredentials,
        )
        setAdding({ name: "" })
        setStatus(t("passkey-added"))
        await passkeys.refetch()
      })
      .catch((error) =>
        fail(error, () =>
          setAdding((current) =>
            current === adding ? { ...current, invalid: true } : current,
          ),
        ),
      )
      .finally(() => setBusy(false))
  }

  const rename = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy || renaming === null || !renaming.name.trim()) {
      return
    }
    setBusy(true)
    setStatus(null)
    await renamePasskeyAuthPasskeysPasskeyIdPatch(
      renaming.id,
      { name: renaming.name.trim() },
      withCredentials,
    )
      .then(async () => {
        setRenaming(null)
        setStatus(t("passkey-renamed"))
        await passkeys.refetch()
      })
      .catch((error) =>
        fail(error, () =>
          setRenaming((current) =>
            current === renaming ? { ...current, invalid: true } : current,
          ),
        ),
      )
      .finally(() => setBusy(false))
  }

  const remove = async () => {
    if (busy || removing === null) {
      return
    }
    const passkeyId = removing.id
    setRemoving(null)
    setBusy(true)
    setStatus(null)
    await withReauth(() =>
      deletePasskeyAuthPasskeysPasskeyIdDelete(passkeyId, withCredentials),
    )
      .then(async (deleted) => {
        if (deleted === undefined) {
          return
        }
        setStatus(t("passkey-removed"))
        const refreshed = await passkeys.refetch()
        if (refreshed.error) {
          await fail(refreshed.error)
        }
      })
      .catch(fail)
      .finally(() => setBusy(false))
  }

  if (!user.info) {
    return <></>
  }

  const formatTime = (value: string) =>
    format.dateTime(
      new Date(/[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`),
      { dateStyle: "medium", timeStyle: "short" },
    )

  return (
    <section aria-labelledby="passkeys-heading">
      <h3 id="passkeys-heading" className="mb-2 text-base font-semibold">
        {t("passkeys")}
      </h3>
      <div className="flex flex-col gap-3">
        <p className="m-0 text-sm text-foreground/75">
          {t("passkeys-description")}
        </p>

        {passkeys.isError && (
          <p role="alert" className="text-sm text-error-text">
            {t("network-error-try-again")}
          </p>
        )}

        {list !== null && list.credentials.length === 0 && (
          <p className="m-0 text-sm text-foreground/75">
            {t("passkeys-empty")}
          </p>
        )}

        {list !== null && list.credentials.length > 0 && (
          <ul className={`${appCardBase} divide-y divide-border`}>
            {list.credentials.map((credential) => (
              <li
                key={credential.id}
                className="flex flex-wrap items-center gap-3 p-3"
              >
                {renaming?.id === credential.id ? (
                  <form
                    className="flex flex-1 flex-wrap items-center gap-3"
                    onSubmit={rename}
                  >
                    <label
                      htmlFor={`passkey-name-${credential.id}`}
                      className="sr-only"
                    >
                      {t("passkey-name")}
                    </label>
                    <Input
                      id={`passkey-name-${credential.id}`}
                      controlSize="sm"
                      className="max-w-xs"
                      maxLength={100}
                      value={renaming.name}
                      aria-invalid={renaming.invalid}
                      aria-describedby={
                        renaming.invalid
                          ? `passkey-name-error-${credential.id}`
                          : undefined
                      }
                      onChange={(event) =>
                        setRenaming({
                          id: credential.id,
                          name: event.target.value,
                        })
                      }
                    />
                    {renaming.invalid && (
                      <FieldError
                        id={`passkey-name-error-${credential.id}`}
                        className="basis-full text-error-text sm:order-last"
                      >
                        {t("passkey-name-invalid")}
                      </FieldError>
                    )}
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busy || !renaming.name.trim()}
                    >
                      {t("save")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setRenaming(null)}
                    >
                      {t("cancel")}
                    </Button>
                  </form>
                ) : (
                  <>
                    <div className="flex flex-1 flex-col">
                      <span className="font-semibold">{credential.name}</span>
                      <span className="text-sm opacity-75">
                        {t("passkey-created-at", {
                          time: formatTime(credential.created_at),
                        })}
                      </span>
                      <span className="text-sm opacity-75">
                        {credential.last_used_at
                          ? t("passkey-last-used-at", {
                              time: formatTime(credential.last_used_at),
                            })
                          : t("passkey-never-used")}
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        setRenaming({
                          id: credential.id,
                          name: credential.name,
                        })
                      }
                    >
                      {t("passkey-rename")}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() => setRemoving(credential)}
                    >
                      {t("remove")}
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        <form
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 pt-1 sm:max-w-sm"
          onSubmit={add}
        >
          <label
            htmlFor="new-passkey-name"
            className="col-span-2 text-sm font-semibold"
          >
            {t("passkey-name")}
          </label>
          <Input
            id="new-passkey-name"
            controlSize="md"
            maxLength={100}
            value={adding.name}
            aria-invalid={adding.invalid}
            aria-describedby={
              adding.invalid ? "new-passkey-name-error" : undefined
            }
            onChange={(event) => setAdding({ name: event.target.value })}
            disabled={!supported}
          />
          <Button
            type="submit"
            disabled={busy || !supported || !adding.name.trim()}
          >
            {t("passkey-add")}
          </Button>
          {adding.invalid && (
            <FieldError
              id="new-passkey-name-error"
              className="col-span-2 text-error-text"
            >
              {t("passkey-name-invalid")}
            </FieldError>
          )}
        </form>
        {supported === false && (
          <p className="text-sm opacity-75">{t("passkey-unsupported")}</p>
        )}

        <p
          role="status"
          aria-live="polite"
          className={status ? "text-sm" : "sr-only"}
        >
          {status}
        </p>
      </div>

      <ConfirmDialog
        isVisible={removing !== null}
        prompt={t("passkey-remove-prompt", { name: removing?.name ?? "" })}
        description={t("passkey-remove-description")}
        action={t("remove")}
        actionVariant="destructive"
        onConfirmed={() => void remove()}
        onCancelled={() => setRemoving(null)}
      />
      {reauthDialog}
    </section>
  )
}

export default Passkeys
