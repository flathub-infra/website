"use client"

import { pageContent } from "src/components/page-styles"
import { Permission, GetUserinfoAuthUserinfoGet200 } from "src/codegen"
import AdminLayoutClient from "src/components/AdminLayoutClient"
import PermissionRuleList from "src/components/moderation/PermissionRuleList"

export default function PermissionRulesClient() {
  return (
    <AdminLayoutClient
      condition={(info: GetUserinfoAuthUserinfoGet200) =>
        info.permissions.some((a) => a === Permission.moderation)
      }
    >
      <div className={pageContent}>
        <PermissionRuleList />
      </div>
    </AdminLayoutClient>
  )
}
