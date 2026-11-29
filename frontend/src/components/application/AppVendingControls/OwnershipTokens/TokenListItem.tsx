import { DisclosureButton, DisclosurePanel } from "@headlessui/react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { FunctionComponent } from "react"
import { ChevronUpIcon } from "@heroicons/react/24/solid"
import TokenCancelButton from "./TokenCancelButton"
import { TokenModel } from "src/codegen"
import { format } from "date-fns"
import clsx from "clsx"

interface Props {
  open: boolean
  token: TokenModel
  appId: string
  canManage: boolean
}

const TokenListItem: FunctionComponent<Props> = ({
  open,
  token,
  appId,
  canManage,
}) => {
  const t = useTranslations()

  const [state, setState] = useState(token.state)

  return (
    <>
      <DisclosureButton className="flex min-h-12 items-center gap-3 rounded-lg border border-border px-4 py-3 text-start hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-ring">
        <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">
          {token.name}
        </span>
        <span className="text-sm text-muted-foreground">
          {t(`status-${state}`)}
        </span>
        <ChevronUpIcon
          aria-hidden
          className={clsx("size-4 shrink-0", !open && "rotate-180")}
        />
      </DisclosureButton>
      <DisclosurePanel className="flex flex-wrap justify-between gap-y-4 pe-4 ps-4">
        <div className="grid w-full xl:grid-cols-3 justify-items-start items-center">
          {token.token && <div>{token.token}</div>}
          <div>
            {t("transaction-summary-created")} {format(token.created, "PP")}
          </div>
          <div className="justify-self-end">
            {canManage && state === "unredeemed" && (
              <TokenCancelButton
                token={token}
                appId={appId}
                setState={setState}
              />
            )}
          </div>
        </div>
      </DisclosurePanel>
    </>
  )
}

export default TokenListItem
