import { contrastSurface } from "src/components/page-styles"
import type { ReactNode } from "react"

export default function BuildsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <div
        className={`mx-auto w-11/12 max-w-page pb-12 ${contrastSurface} dark:scheme-dark`}
      >
        {children}
      </div>
      <footer className="mx-auto mt-10 w-11/12 text-center text-sm text-muted-foreground 2xl:w-page">
        Build infrastructure sponsored by{" "}
        <a href="https://aws.amazon.com" className="underline">
          AWS
        </a>{" "}
        and{" "}
        <a href="https://runs-on.com" className="underline">
          RunsOn
        </a>
        .
      </footer>
    </>
  )
}
