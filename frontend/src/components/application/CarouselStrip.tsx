import { ChevronRight, ChevronLeft, Maximize2 } from "lucide-react"
import { mapScreenshot } from "../../types/Appstream"

import Lightbox from "yet-another-react-lightbox"
import Zoom from "yet-another-react-lightbox/plugins/zoom"
import Inline from "yet-another-react-lightbox/plugins/inline"
import "yet-another-react-lightbox/styles.css"
import Captions from "yet-another-react-lightbox/plugins/captions"
import { useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"
import clsx from "clsx"
import CarouselNextJsImage, { screenshotWidths } from "./CarouselNextJsImage"
import { Imgproxy } from "../ImgproxyImage"
import { CarouselJsonLd } from "next-seo"
import { DesktopAppstream } from "src/codegen"
import { chooseBrandingColor } from "@/lib/helpers"
import { useTheme } from "next-themes"

export const CarouselStrip = ({
  app,
}: {
  app: Pick<DesktopAppstream, "screenshots" | "branding">
}) => {
  const t = useTranslations()
  const [showLightbox, setShowLightbox] = useState(false)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isHydrated, setIsHydrated] = useState(false)
  const ref = useRef(null)
  const { resolvedTheme } = useTheme()

  const brandingColor = chooseBrandingColor(
    app.branding,
    isHydrated ? (resolvedTheme as "light" | "dark") : "dark",
  )?.value

  useEffect(() => {
    setIsHydrated(true)
  }, [])

  // Handle both array and dict formats for screenshots
  const screenshotsArray = Array.isArray(app.screenshots) ? app.screenshots : []

  const slides = screenshotsArray.map(mapScreenshot).map((screenshot) => {
    return {
      ...screenshot,
      title: screenshot.caption,
      alt: screenshot.caption || t("lightbox.screenshot"),
      caption: undefined,
    }
  })

  const firstSlide = slides[0]
  const firstSlideAspectRatio = firstSlide?.width / firstSlide?.height

  return (
    <section
      aria-label={t("quality-guideline.screenshots")}
      className={clsx(
        "col-start-1 col-end-4",
        brandingColor
          ? "bg-(--branding-color)"
          : "bg-flathub-gainsborow dark:bg-flathub-arsenic",
      )}
      style={{ "--branding-color": brandingColor } as React.CSSProperties}
    >
      {slides && (
        <>
          <CarouselJsonLd urls={slides.map((slide) => slide.src)} />
          <Lightbox
            controller={{ closeOnBackdropClick: true }}
            open={showLightbox}
            close={() => setShowLightbox(false)}
            plugins={[Captions, Zoom]}
            slides={slides}
            index={currentIndex}
            render={{
              buttonPrev: screenshotsArray.length <= 1 ? () => null : undefined,
              buttonNext: screenshotsArray.length <= 1 ? () => null : undefined,
              slide: CarouselNextJsImage,
            }}
            labels={{
              Previous: t("lightbox.previous"),
              Next: t("lightbox.next"),
              Close: t("lightbox.close"),
              "Zoom in": t("lightbox.zoom-in"),
              "Zoom out": t("lightbox.zoom-out"),
            }}
          />
        </>
      )}
      <div className="relative">
        <div className="my-0 mx-auto 2xl:max-w-page">
          {slides && slides?.length > 0 && (
            <button
              className="absolute bottom-3 end-3 size-12 bg-transparent! px-3 py-3 text-2xl z-10"
              onClick={() => setShowLightbox(true)}
              aria-label={t("lightbox.show-screenshot-fullscreen")}
              title={t("lightbox.show-screenshot-fullscreen")}
            >
              <Maximize2 />
            </button>
          )}
          <div className="aspect-video max-h-125 w-full">
            {/* The inline lightbox needs client-side measurements. Render its
                first image in HTML so loading can start before hydration. */}
            {!isHydrated &&
              firstSlideAspectRatio > 0 &&
              Number.isFinite(firstSlideAspectRatio) && (
                <div className="flex h-full items-center justify-center p-4">
                  <Imgproxy
                    src={firstSlide.src}
                    alt={firstSlide.alt}
                    width={firstSlide.width}
                    height={firstSlide.height}
                    responsiveWidths={screenshotWidths}
                    sizes={`min(calc(100vw - 32px), calc(${56.25 * firstSlideAspectRatio}vw - ${32 * firstSlideAspectRatio}px), ${468 * firstSlideAspectRatio}px)`}
                    loading="eager"
                    fetchPriority="high"
                    pictureClassName="flex size-full items-center justify-center"
                    className="size-full object-contain"
                  />
                </div>
              )}
            {isHydrated && (
              <Lightbox
                controller={{ ref }}
                plugins={[Inline]}
                slides={slides}
                index={slides?.length > currentIndex ? currentIndex : 0}
                carousel={{
                  finite: slides?.length === 1,
                  // Keep both neighboring slides mounted for swipe animations.
                  preload: 1,
                }}
                styles={{
                  button: { filter: "none" },
                  container: {
                    backgroundColor: "transparent",
                    width: "100%",
                    maxHeight: "500px",
                  },
                }}
                on={{
                  click: () => setShowLightbox(true),
                  view: ({ index }) => {
                    if (!showLightbox) {
                      setCurrentIndex(index)
                    }
                  },
                }}
                render={{
                  iconPrev: () => (
                    <div className="text-3xl text-flathub-dark-gunmetal opacity-90 transition hover:opacity-50 dark:text-flathub-gainsborow">
                      <ChevronLeft className="size-7.5" />
                    </div>
                  ),
                  iconNext: () => (
                    <div className="text-3xl text-flathub-dark-gunmetal opacity-90 transition hover:opacity-50 dark:text-flathub-gainsborow">
                      <ChevronRight className="size-7.5" />
                    </div>
                  ),
                  buttonPrev:
                    screenshotsArray.length <= 1 ? () => null : undefined,
                  buttonNext:
                    screenshotsArray.length <= 1 ? () => null : undefined,
                  slide: CarouselNextJsImage,
                }}
                labels={{
                  Previous: t("lightbox.previous"),
                  Next: t("lightbox.next"),
                }}
              />
            )}
          </div>
        </div>
        {slides?.length > 0 && slides[currentIndex]?.title && (
          <div className="flex justify-center text-center pb-4 text-sm">
            {slides[currentIndex]?.title}
          </div>
        )}
        {slides?.length > 1 && (
          <div>
            <ul className="flex flex-wrap list-none justify-center pb-6 px-16">
              {slides.map((slide, index) => (
                <li key={index}>
                  <button
                    type="button"
                    className="group grid size-8 cursor-pointer place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-ring"
                    aria-current={index === currentIndex ? "true" : undefined}
                    aria-label={
                      slide.title || `${t("lightbox.screenshot")} ${index + 1}`
                    }
                    onClick={() => {
                      if (index > currentIndex) {
                        ref.current?.next({ count: index - currentIndex })
                      } else {
                        ref.current?.prev({ count: currentIndex - index })
                      }
                    }}
                  >
                    <span
                      className={clsx(
                        "size-2.5 rounded-full transition-colors",
                        index === currentIndex
                          ? "bg-flathub-celestial-blue scale-110"
                          : "bg-flathub-dark-gunmetal/30 dark:bg-flathub-gainsborow/40 group-hover:bg-flathub-dark-gunmetal/60 dark:group-hover:bg-flathub-gainsborow/70",
                      )}
                    />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
