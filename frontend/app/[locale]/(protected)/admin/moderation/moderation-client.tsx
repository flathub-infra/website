"use client"

import { pageContent } from "src/components/page-styles"
import { Permission, GetUserinfoAuthUserinfoGet200 } from "src/codegen"
import AdminLayoutClient from "src/components/AdminLayoutClient"
import ModerationTabs from "src/components/moderation/ModerationTabs"

export default function ModerationClient() {
  return (
    <AdminLayoutClient
      condition={(info: GetUserinfoAuthUserinfoGet200) =>
        info.permissions.some((a) => a === Permission.moderation)
      }
    >
      <div className={pageContent}>
        <div className="space-y-10 py-8">
          <div className="space-y-2">
            <h1 className="text-4xl font-extrabold tracking-tight">
              Pending Reviews
            </h1>
            <p className="text-base text-flathub-sonic-silver dark:text-flathub-spanish-gray">
              Review and moderate app submissions and updates
            </p>
          </div>
          <ModerationTabs />
        </div>
      </div>
    </AdminLayoutClient>
  )
}
