import { ReactNode } from "react"
import { Inter, Ubuntu_Sans } from "next/font/google"
import { getLangDir } from "rtl-detect"
import "../../styles/main.css"
import "../../styles/april-fools.scss"
import "src/utils/axios-config"
import ClientProviders from "../client-providers"
import Main from "../../src/components/layout/Main"
import { NextIntlClientProvider } from "next-intl"

import { getDateFnsLocale } from "src/localize"
import { Metadata } from "next"
import { bcpToPosixLocale } from "src/localize"
import { getLocale, getTranslations } from "next-intl/server"
import cardImage from "../../public/img/card.webp"
import { IS_PRODUCTION, ASSET_BASE_URL } from "src/env"
import { staticLocales } from "src/i18n/static-locales"
import { applyAprilFools } from "src/aprilFools"

const inter = Inter({
  subsets: ["latin"],
  fallback: ["sans-serif"],
  preload: false,
})

const ubuntuSans = Ubuntu_Sans({
  subsets: ["latin"],
  variable: "--font-ubuntu-sans",
})

export function generateStaticParams() {
  return staticLocales.map((locale) => ({ locale }))
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const t = await getTranslations()

  // const url = `${process.env.NEXT_PUBLIC_SITE_BASE_URI}${pathname}`

  return {
    metadataBase: new URL(
      process.env.NEXT_PUBLIC_SITE_BASE_URI || "https://flathub.org",
    ),
    robots: {
      index: locale === "en-GB" ? false : IS_PRODUCTION,
      follow: IS_PRODUCTION,
    },
    title: {
      template: `%s | ${t("flathub")}`,
      default: t("flathub-apps-for-linux"),
    },
    description: t("flathub-description"),
    icons: {
      icon: [
        {
          url: `${ASSET_BASE_URL}/favicon.svg`,
          type: "image/svg+xml",
          sizes: "any",
        },
        {
          url: `${ASSET_BASE_URL}/favicon.png`,
          type: "image/png",
        },
      ],
      apple: `${ASSET_BASE_URL}/apple-touch-icon.png`,
    },
    twitter: {
      card: "summary_large_image",
    },
    openGraph: {
      type: "website",
      locale: bcpToPosixLocale(locale),
      siteName: t("flathub-apps-for-linux"),
      images: [
        {
          url: cardImage.src,
        },
      ],
    },
  }
}

export default async function LocaleLayout({
  children,
}: {
  children: ReactNode
}) {
  const locale = await getLocale()

  return (
    <html suppressHydrationWarning lang={locale} dir={getLangDir(locale)}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(${applyAprilFools})(location.pathname)`,
          }}
        />
        <link rel="preconnect" href="https://dl.flathub.org" />
        <link rel="preconnect" href="https://webstats.gnome.org" />
        <link rel="preconnect" href="https://imgproxy.flathub.org" />
        <link
          rel="alternate"
          type="application/rss+xml"
          title="Flathub – New Apps"
          href={`${process.env.NEXT_PUBLIC_API_BASE_URI}/feed/new`}
        />
        <link
          rel="alternate"
          type="application/rss+xml"
          title="Flathub – Recently Updated Apps"
          href={`${process.env.NEXT_PUBLIC_API_BASE_URI}/feed/recently-updated`}
        />
      </head>
      <body className={`${inter.className} ${ubuntuSans.variable}`}>
        <NextIntlClientProvider>
          <ClientProviders locale={locale}>
            <Main>{children}</Main>
          </ClientProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
