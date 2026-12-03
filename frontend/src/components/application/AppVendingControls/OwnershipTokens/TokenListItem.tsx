import { FlathubDisclosure } from "../../../Disclosure"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { FunctionComponent } from "react"
import TokenCancelButton from "./TokenCancelButton"
import { TokenModel } from "src/codegen"
import { format } from "date-fns"

interface Props {
  token: TokenModel
  appId: string
  canManage: boolean
}

const TokenListItem: FunctionComponent<Props> = ({
  token,
  appId,
  canManage,
}) => {
  const t = useTranslations()

  const [state, setState] = useState(token.state)

  return (
    <FlathubDisclosure
      buttonItems={
        <>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            {token.name}
          </span>
          <span className="text-sm font-normal text-muted-foreground">
            {t(`status-${state}`)}
          </span>
        </>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-1">
          {token.token && <code>{token.token}</code>}
          <div className="text-sm text-muted-foreground">
            {t("transaction-summary-created")} {format(token.created, "PP")}
          </div>
        </div>
        {canManage && state === "unredeemed" && (
          <TokenCancelButton token={token} appId={appId} setState={setState} />
        )}
      </div>
    </FlathubDisclosure>
  )
}

export default TokenListItem
