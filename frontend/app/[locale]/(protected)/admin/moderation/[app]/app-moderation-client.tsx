"use client"

import { pageContent } from "src/components/page-styles"
import { Permission, GetUserinfoAuthUserinfoGet200 } from "src/codegen"
import LoginGuard from "src/components/login/LoginGuard"
import AppModeration from "src/components/moderation/AppModeration"

interface AppModerationClientProps {
  appId: string
}

export default function AppModerationClient({
  appId,
}: AppModerationClientProps) {
  return (
    <div className={pageContent}>
      <LoginGuard
        condition={(info: GetUserinfoAuthUserinfoGet200) =>
          info.permissions.some((a) => a === Permission.moderation)
        }
      >
        <AppModeration appId={appId} />
      </LoginGuard>
    </div>
  )
}
