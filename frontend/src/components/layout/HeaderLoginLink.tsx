import { Suspense, type ComponentProps } from "react"
import { useSearchParams } from "next/navigation"
import { Link, usePathname } from "src/i18n/navigation"
import { loginHref } from "../login/loginHref"

type Props = Pick<
  ComponentProps<typeof Link>,
  "children" | "className" | "onClick"
>

function TranslationLoginLink({
  pathname,
  param,
  ...props
}: Props & { pathname: string; param: "language" | "app" }) {
  const values = useSearchParams().getAll(param)
  const returnTo =
    values.length === 1
      ? `${pathname}?${new URLSearchParams({ [param]: values[0] })}`
      : pathname
  return <Link {...props} href={loginHref(returnTo)} />
}

export default function HeaderLoginLink({
  mobile,
  ...props
}: Props & { mobile?: boolean }) {
  const pathname = usePathname()
  const param = /^\/apps\/[^/]+\/translate\/?$/.test(pathname)
    ? "language"
    : /^\/metainfo-translations\/[^/]+\/?$/.test(pathname)
      ? "app"
      : undefined
  if (param) {
    return (
      <Suspense fallback={null}>
        <TranslationLoginLink {...props} pathname={pathname} param={param} />
      </Suspense>
    )
  }
  return <Link {...props} href={mobile ? "/login" : loginHref(pathname)} />
}
