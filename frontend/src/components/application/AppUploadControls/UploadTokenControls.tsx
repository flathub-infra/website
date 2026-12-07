import { ReactElement, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import NewTokenDialog from "./NewTokenDialog"
import Spinner from "src/components/Spinner"
import { getIntlLocale } from "src/localize"
import ConfirmDialog from "src/components/ConfirmDialog"
import { Repo } from "src/types/UploadTokens"
import {
  GetAppstreamAppstreamAppIdGet200,
  useGetUploadTokensUploadTokensAppIdGet,
  useRevokeUploadTokenUploadTokensTokenIdRevokeDelete,
} from "src/codegen"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Field, FieldLabel } from "@/components/ui/field"
import { UTCDate } from "@date-fns/utc"

export default function UploadTokenControls({
  app,
}: {
  app: Pick<GetAppstreamAppstreamAppIdGet200, "id">
}) {
  const t = useTranslations()

  const locale = useLocale()

  const i18n = getIntlLocale(locale)

  const [modalVisible, setModalVisible] = useState(false)
  const [repo, setRepo] = useState<Repo>("beta")
  const [showExpired, setShowExpired] = useState(false)

  const query = useGetUploadTokensUploadTokensAppIdGet(
    app.id,
    {
      include_expired: showExpired,
    },
    {
      axios: { withCredentials: true },
      query: {
        enabled: !!app.id,
      },
    },
  )

  const [tokenToRevoke, setTokenToRevoke] = useState<number | undefined>(
    undefined,
  )

  const revokeMutation = useRevokeUploadTokenUploadTokensTokenIdRevokeDelete({
    axios: { withCredentials: true },
  })

  let content: ReactElement
  if (query.isPending) {
    content = <Spinner size="m" />
  } else if (query.status === "error") {
    content = <p>{t("error-occurred")}</p>
  } else {
    content = (
      <>
        <p className="max-w-prose text-sm leading-relaxed text-foreground">
          {t("app-management.uploads-description")}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button
            onClick={() => {
              setRepo("beta")
              setModalVisible(true)
            }}
            disabled={!query.data.data.allowed_repos.includes("beta")}
          >
            {t("new-beta-token")}
          </Button>
          {query.data.data.allowed_repos.includes("stable") && (
            <Button
              variant="secondary"
              onClick={() => {
                setRepo("stable")
                setModalVisible(true)
              }}
            >
              {t("new-stable-token")}
            </Button>
          )}
          <Field
            orientation="horizontal"
            className="min-h-11 w-auto sm:ms-auto"
          >
            <Checkbox
              id="show-expired-tokens"
              checked={showExpired}
              onCheckedChange={(checked) => setShowExpired(checked === true)}
            />
            <FieldLabel htmlFor="show-expired-tokens">
              {t("show-expired-tokens")}
            </FieldLabel>
          </Field>
        </div>

        {query.data.data.tokens.length === 0 && (
          <p
            className="mt-5 border-t border-border py-6 text-sm text-muted-foreground"
            role="status"
          >
            {t(
              showExpired
                ? "no-tokens-to-show"
                : "app-management.no-active-tokens",
            )}
          </p>
        )}

        {query.data.data.tokens.length > 0 && (
          <Table className="mt-4">
            <TableHeader>
              <TableRow>
                <TableHead>{t("id")}</TableHead>
                <TableHead>{t("name")}</TableHead>
                <TableHead>{t("repo")}</TableHead>
                <TableHead>{t("scopes")}</TableHead>
                <TableHead>{t("issued")}</TableHead>
                <TableHead>{t("issued-to")}</TableHead>
                <TableHead>{t("expires")}</TableHead>
                <TableHead>{t("status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.data.data.tokens.map((token) => (
                <TableRow key={token.id}>
                  <TableCell>{token.id}</TableCell>
                  <TableCell className="max-w-64 whitespace-normal [overflow-wrap:anywhere]">
                    {token.comment}
                  </TableCell>
                  <TableCell>{token.repos.join(", ")}</TableCell>
                  <TableCell>{token.scopes.join(", ")}</TableCell>
                  <TableCell
                    title={new UTCDate(token.issued_at * 1000).toLocaleString(
                      getIntlLocale(i18n.language),
                    )}
                  >
                    {new UTCDate(token.issued_at * 1000).toLocaleDateString(
                      getIntlLocale(i18n.language),
                    )}
                  </TableCell>
                  <TableCell>{token.issued_to}</TableCell>
                  <TableCell
                    title={new UTCDate(token.expires_at * 1000).toLocaleString(
                      getIntlLocale(i18n.language),
                    )}
                  >
                    {new UTCDate(token.expires_at * 1000).toLocaleDateString(
                      getIntlLocale(i18n.language),
                    )}
                  </TableCell>
                  <TableCell>
                    {token.revoked ? (
                      t("revoked")
                    ) : (
                      <Button
                        size="lg"
                        variant="destructive"
                        onClick={() => {
                          setTokenToRevoke(token.id)
                        }}
                      >
                        {t("revoke")}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </>
    )
  }

  return (
    <>
      {content}

      <NewTokenDialog
        visible={modalVisible}
        cancel={() => setModalVisible(false)}
        created={() => query.refetch()}
        app_id={app.id}
        repo={repo}
      />

      <ConfirmDialog
        isVisible={tokenToRevoke !== undefined}
        action={t("revoke-token")}
        prompt={t("revoke-token")}
        actionVariant="destructive"
        onConfirmed={() =>
          revokeMutation.mutate(
            {
              tokenId: tokenToRevoke,
            },
            {
              onSuccess: () => {
                setTokenToRevoke(undefined)
                query.refetch()
              },
            },
          )
        }
        onCancelled={() => setTokenToRevoke(undefined)}
      >
        {query?.data &&
          t("revoke-token-description", {
            name: query.data?.data?.tokens.find(
              (token) => token.id === tokenToRevoke,
            )?.comment,
          })}
      </ConfirmDialog>
    </>
  )
}
