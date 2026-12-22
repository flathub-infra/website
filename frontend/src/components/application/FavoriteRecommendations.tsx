import { useLocale, useTranslations } from "next-intl"
import { useGetFavoriteRecommendationsFavoritesAppIdRecommendationsGet } from "src/codegen/favorite-recommendations/favorite-recommendations"
import ApplicationSection from "./ApplicationSection"

export default function FavoriteRecommendations({ appId }: { appId: string }) {
  const locale = useLocale()
  const t = useTranslations()
  const { data, isError } =
    useGetFavoriteRecommendationsFavoritesAppIdRecommendationsGet(
      appId,
      { locale },
      { query: { retry: false } },
    )
  if (isError || !data?.data.length) {
    return null
  }

  return (
    <ApplicationSection
      type="withTitle"
      title={t("app-recommendations-title")}
      applications={data.data}
    />
  )
}
