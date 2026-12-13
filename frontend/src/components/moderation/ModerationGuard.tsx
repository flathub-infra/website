"use client"

import { ReactNode } from "react"
import { Permission, GetUserinfoAuthUserinfoGet200 } from "src/codegen"
import LoginGuard from "../login/LoginGuard"

export default function ModerationGuard({ children }: { children: ReactNode }) {
  return (
    <div className="page-content">
      <LoginGuard
        condition={(info: GetUserinfoAuthUserinfoGet200) =>
          info.permissions.some((a) => a === Permission.moderation)
        }
      >
        {children}
      </LoginGuard>
    </div>
  )
}
