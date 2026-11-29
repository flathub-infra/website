"use client"

import type { ReactNode } from "react"
import { AdminWorkspace } from "src/components/AdminLayoutClient"
import { useUserContext } from "src/context/user-info"
import { Permission } from "src/codegen/model/permission"

export default function TranslationLayout({
  children,
}: {
  children: ReactNode
}) {
  const user = useUserContext()
  return user.info?.permissions.includes(Permission["manage-apps"]) ? (
    <AdminWorkspace>{children}</AdminWorkspace>
  ) : (
    children
  )
}
