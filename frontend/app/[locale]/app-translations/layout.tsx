"use client"

import type { ReactNode } from "react"
import { AdminWorkspace } from "src/components/AdminLayoutClient"
import { useUserContext } from "src/context/user-info"
import { canTranslateListings } from "src/components/adminNavigation"

export default function TranslationLayout({
  children,
}: {
  children: ReactNode
}) {
  const user = useUserContext()
  return canTranslateListings(user.info) ? (
    <AdminWorkspace>{children}</AdminWorkspace>
  ) : (
    children
  )
}
