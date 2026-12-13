import { narrowPageContent } from "src/components/page-styles"
import { Inter } from "next/font/google"
// We want to use the normal link here
import Link from "next/link"

const inter = Inter({
  subsets: ["latin"],
  fallback: ["sans-serif"],
  preload: false,
})

export async function generateMetadata() {
  return {
    title: "404 - Page Not Found",
    openGraph: {
      url: `${process.env.NEXT_PUBLIC_SITE_BASE_URI}/404`,
    },
    robots: {
      index: false,
      follow: false,
    },
  }
}

export default async function GlobalNotFound() {
  return (
    <html lang="en" className={inter.className}>
      <body>
        <div className={`${narrowPageContent} mt-12`}>
          <h1 className="mb-8 text-4xl font-extrabold">404 - Page Not Found</h1>
          <p>The page you are looking for could not be found.</p>
          <p>
            <Link className="no-underline hover:underline" href="/">
              Go back to the home page
            </Link>
          </p>
        </div>
      </body>
    </html>
  )
}
