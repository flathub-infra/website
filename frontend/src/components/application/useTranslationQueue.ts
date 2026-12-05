import type { AuthInfo } from "src/codegen/model/authInfo"
import {
  getGetTranslationQueueMetadataTranslationsQueueGetQueryKey,
  useGetTranslationQueueMetadataTranslationsQueueGet,
} from "src/codegen/metadata-translations/metadata-translations"

export function translationAccountKey(account?: AuthInfo) {
  return account ? `${account.provider}:${account.login}` : ""
}

export function translationQueueKey(language: string, account: string) {
  return [
    ...getGetTranslationQueueMetadataTranslationsQueueGetQueryKey({
      locale: language,
    }),
    account,
  ]
}

export function useTranslationQueue(language: string, account: string) {
  return useGetTranslationQueueMetadataTranslationsQueueGet(
    { locale: language },
    {
      axios: { withCredentials: true },
      query: {
        queryKey: translationQueueKey(language, account),
        select: (response) => response.data,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        refetchInterval: (query) =>
          query.state.data?.data.indexing ? 60_000 : false,
        retry: false,
      },
    },
  )
}
