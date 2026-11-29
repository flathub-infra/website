"use client"

import { ReactNode, useEffect } from "react"
import { usePathname, useRouter } from "src/i18n/navigation"
import { useUserContext } from "../../../../src/context/user-info"
import { hasAdminDestination } from "src/components/adminNavigation"
import Spinner from "../../../../src/components/Spinner"

interface AdminLayoutClientProps {
  children: ReactNode
  locale: string
}

export default function AdminLayoutClient({
  children,
  locale,
}: AdminLayoutClientProps) {
  const router = useRouter()
  const user = useUserContext()

  const pathname = usePathname()
  const allowed = hasAdminDestination(
    user.info,
    pathname === "/admin" ? "/" : "/admin/",
  )

  useEffect(() => {
    if (!user.loading && user.info && !allowed) {
      // User is logged in but doesn't have admin permissions
      router.replace(`/${locale}/unauthorized`)
    }
  }, [user, router, locale, allowed])

  // Show loading while checking
  if (user.loading) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <Spinner size="m" />
      </div>
    )
  }

  // If user doesn't have admin access, don't render content (redirect is happening)
  if (user.info && !allowed) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <Spinner size="m" />
      </div>
    )
  }

  return <>{children}</>
}
