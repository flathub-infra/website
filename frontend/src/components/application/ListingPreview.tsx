import { useTranslations } from "next-intl"
import { getLangDir } from "rtl-detect"
import { useGetAppstreamAppstreamAppIdGet } from "src/codegen/app/app"
import type { TranslationUnit } from "src/codegen/model/translationUnit"
import { findBiggestScreenshotSize } from "src/types/Appstream"
import { Imgproxy } from "../ImgproxyImage"
import LogoImage from "../LogoImage"
import Modal from "../Modal"
import { formatDescription } from "./format-description"
import { metadataTranslationText as t } from "./MetadataTranslationEditor.messages"

function text(unit: TranslationUnit) {
  return unit.translation.trim() || unit.source
}

function ListingText({
  units,
  fallback,
}: {
  units: TranslationUnit[]
  fallback?: string | null
}) {
  const blocks: string[] = []
  let list = ""
  for (const unit of units) {
    const tag =
      unit.id.match(/\/(ol|ul)(?:\[\d+\])?\/li(?:\[\d+\])?$/)?.[1] ?? ""
    if (tag !== list) {
      if (list) {
        blocks.push(`</${list}>`)
      }
      if (tag) {
        blocks.push(`<${tag}>`)
      }
      list = tag
    }
    const element = list ? "li" : "p"
    const content = /\/heading(?:\[\d+\])?$/.test(unit.id)
      ? `**${text(unit)}**`
      : text(unit)
    blocks.push(`<${element}>${content}</${element}>`)
  }
  if (list) {
    blocks.push(`</${list}>`)
  }
  const html = blocks.join("") || fallback
  return html ? (
    <div
      className="prose max-w-none dark:prose-invert"
      dangerouslySetInnerHTML={{ __html: formatDescription(html) }}
    />
  ) : null
}

export default function ListingPreview({
  appId,
  language,
  languageName,
  units,
  onClose,
}: {
  appId: string
  language: string
  languageName: string
  units: TranslationUnit[]
  onClose: () => void
}) {
  const workspace = useTranslations("translation-workspace")
  const { data } = useGetAppstreamAppstreamAppIdGet(
    appId,
    { locale: language },
    {
      query: { retry: false, staleTime: 60_000 },
    },
  )
  const app = data?.data
  const screenshots =
    app && "screenshots" in app && Array.isArray(app.screenshots)
      ? app.screenshots
      : []
  const fields = (field: string) => units.filter((unit) => unit.field === field)
  function fieldText(field: string) {
    const unit = units.find((item) => item.field === field)
    return unit && text(unit)
  }
  const name = fieldText("name") || app?.name || appId
  const variant = fieldText("name_variant_suffix")
  const developer = fieldText("developer_name") || app?.developer_name
  const summary = fieldText("summary") || app?.summary
  const description = fields("description")
  const captions = fields("caption")
  const release = fields("release")
  const keywords = fields("keywords")
    .flatMap((unit) => text(unit).split("\n"))
    .filter(Boolean)

  return (
    <Modal
      shown
      onClose={onClose}
      size="lg"
      className="flex max-h-[calc(100dvh-2rem)] flex-col border-0 sm:max-h-[calc(100dvh-5rem)]"
      title={workspace("preview-title", { language: languageName })}
    >
      <article
        lang={language}
        dir={getLangDir(language)}
        className="space-y-6 overflow-y-auto overscroll-contain wrap-anywhere"
      >
        <header className="flex items-center gap-4">
          {app?.icon && (
            <LogoImage
              iconUrl={app.icon}
              appName={name}
              size={96}
              className="size-16 sm:size-24"
            />
          )}
          <div className="min-w-0">
            <h2 className="text-3xl font-bold tracking-tight">
              {[name, variant].filter(Boolean).join(" ")}
            </h2>
            {developer && (
              <div className="text-lg text-muted-foreground">{developer}</div>
            )}
          </div>
        </header>
        {(screenshots.length > 0 || captions.length > 0) && (
          <div className="flex snap-x gap-4 overflow-x-auto">
            {screenshots.map((screenshot, index) => {
              const image = findBiggestScreenshotSize(screenshot)
              const caption = captions.find(
                (unit) => Number(unit.context) === index + 1,
              )
              return (
                <figure
                  key={index}
                  className="flex w-[90%] shrink-0 snap-start flex-col gap-2 only:w-full sm:w-[calc(50%-0.5rem)]"
                >
                  {image && (
                    <Imgproxy
                      src={image.src}
                      alt=""
                      width={560}
                      className="max-h-64 w-full rounded-lg object-contain"
                    />
                  )}
                  <figcaption className="text-sm">
                    {caption ? text(caption) : screenshot.caption}
                  </figcaption>
                </figure>
              )
            })}
            {captions
              .filter((unit) => !screenshots[Number(unit.context) - 1])
              .map((unit) => (
                <div key={unit.id} className="w-full shrink-0 text-sm">
                  {t("fields.caption")} {unit.context}: {text(unit)}
                </div>
              ))}
          </div>
        )}
        <section>
          {summary && (
            <h3 className="mb-4 text-2xl font-medium tracking-tight">
              {summary}
            </h3>
          )}
          <ListingText
            units={description}
            fallback={app && "description" in app ? app.description : undefined}
          />
        </section>
        {release.length > 0 && (
          <section>
            <h3 className="mb-3 text-xl font-semibold">
              {t("fields.release")} {release[0].context}
            </h3>
            <ListingText units={release} />
          </section>
        )}
        {fields("agreement").map((unit) =>
          unit.markup ? (
            <ListingText key={unit.id} units={[unit]} />
          ) : (
            <h3 key={unit.id} className="text-xl font-semibold">
              {text(unit)}
            </h3>
          ),
        )}
        {keywords.length > 0 && (
          <ul
            aria-label={t("fields.keywords")}
            className="flex flex-wrap gap-2"
          >
            {keywords.map((keyword, index) => (
              <li
                key={index}
                className="rounded-full bg-foreground/10 px-3 py-1 text-sm"
              >
                {keyword}
              </li>
            ))}
          </ul>
        )}
      </article>
      <p className="mt-6 mb-0 text-sm text-muted-foreground">
        {workspace("preview-help")}
      </p>
    </Modal>
  )
}
