"use client"

import clsx from "clsx"
import { ReactNode, useEffect } from "react"
import type { GetUserinfoAuthUserinfoGet200 } from "src/codegen"
import LoginGuard from "./login/LoginGuard"
import { useUserContext } from "src/context/user-info"
import { hasAnyPermission, navigationGroups } from "./adminNavigation"
import { Link, usePathname, useRouter } from "src/i18n/navigation"

const AdminLayoutClient = ({
  children,
  condition,
}: {
  children: ReactNode
  condition?: (user: GetUserinfoAuthUserinfoGet200) => boolean
}) => {
  return (
    <LoginGuard condition={condition}>
      <AdminWorkspace>
        <main>{children}</main>
      </AdminWorkspace>
    </LoginGuard>
  )
}

export function AdminWorkspace({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()

  const user = useUserContext()

  const adminNavigationGroups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        hasAnyPermission(user.info, item.permissions),
      ),
    }))
    .filter((group) => group.items.length > 0)

  const adminNavigation = adminNavigationGroups.flatMap((group) => group.items)

  const firstPage =
    adminNavigation.find((item) => item.href.startsWith("/admin/"))?.href ??
    adminNavigation[0]?.href
  useEffect(() => {
    if (pathname === "/admin" && firstPage) {
      router.replace(firstPage)
    }
  }, [firstPage, pathname, router])

  const activeItem = adminNavigation
    .filter(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    )
    .sort((a, b) => b.href.length - a.href.length)[0]
  const nestedPage = activeItem && activeItem.href !== pathname
  if (adminNavigation.length < 2 && !nestedPage) {
    return <>{children}</>
  }

  return (
    <div className="mx-auto grid w-full max-w-[112rem] lg:grid-cols-[15rem_minmax(0,1fr)]">
      <nav
        aria-label="Admin navigation"
        className="border-b bg-card px-4 py-3 lg:border-b-0 lg:border-e lg:p-4"
      >
        <label className="flex items-center gap-3 lg:hidden">
          <span className="text-sm font-semibold">Admin</span>
          <select
            aria-label="Admin page"
            className="min-w-0 flex-1 rounded-lg border bg-background px-3 py-2 font-semibold"
            value={activeItem && !nestedPage ? activeItem.href : ""}
            onChange={(event) => router.push(event.target.value)}
          >
            {(!activeItem || nestedPage) && (
              <option value="" disabled>
                Select a page
              </option>
            )}
            {adminNavigationGroups.map((group) => (
              <optgroup key={group.name} label={group.name}>
                {group.items.map((item) => (
                  <option key={item.href} value={item.href}>
                    {item.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="hidden flex-col gap-6 lg:flex">
          <p className="px-2 pt-2 text-xl font-bold tracking-tight">
            Administration
          </p>
          {adminNavigationGroups.map((group) => (
            <section key={group.name}>
              <h2 className="mb-1 flex items-center gap-2 px-2 text-sm font-semibold">
                <group.icon
                  aria-hidden
                  className="size-5 text-muted-foreground"
                />
                {group.name}
              </h2>
              <ul>
                {group.items.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      prefetch={false}
                      aria-current={
                        item === activeItem
                          ? pathname === item.href
                            ? "page"
                            : "location"
                          : undefined
                      }
                      className={clsx(
                        "block rounded-md py-1.5 ps-8 pe-2 text-sm focus-visible:outline-ring",
                        item === activeItem
                          ? "bg-muted font-semibold text-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {item.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export default AdminLayoutClient
