import { pageContent } from "src/components/page-styles"
import { useEffect } from "react"
import { useUserContext } from "../../context/user-info"
import Spinner from "../Spinner"
import { GetUserinfoAuthUserinfoGet200 } from "src/codegen"
import { useTranslations } from "next-intl"
import { usePathname, useRouter } from "src/i18n/navigation"
import { loginHref } from "./loginHref"

const LoginGuard = ({
  children,
  condition,
  returnLanguage,
}: {
  children: React.ReactNode
  condition?: (user: GetUserinfoAuthUserinfoGet200) => boolean | undefined
  returnLanguage?: string
}) => {
  const t = useTranslations()
  const user = useUserContext()
  const router = useRouter()
  const pathname = usePathname()
  const href = loginHref(pathname, returnLanguage)

  // Content unsuitable if not logged in, send user to login page
  useEffect(() => {
    if (!user.info && !user.loading) {
      // Avoid new entry in history stack to allow backward navigation
      router.replace(href)
    }
  }, [user, router, href])

  if (!user.info) {
    return user.loading ? <Spinner size="m" /> : null
  }

  if (!condition || condition(user.info)) {
    return <>{children}</>
  }

  return (
    <>
      <div className={pageContent}>
        <h1 className="my-8">{t("whoops")}</h1>
        <p>{t("unauthorized-to-view")}</p>
        {t.rich("retry-or-go-home", {
          link: (chunk) => (
            // oxlint-disable-next-line nextjs/no-html-link-for-pages -- Reload after an authorization failure.
            <a className="no-underline hover:underline" href=".">
              {chunk}
            </a>
          ),
        })}
      </div>
    </>
  )
}

export default LoginGuard
