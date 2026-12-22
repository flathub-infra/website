import { useQueryClient } from "@tanstack/react-query"
import { useId } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import {
  getGetQualityModerationStatusForAppQualityModerationAppIdStatusGetQueryKey,
  useGetAppPickExclusionModerationAppsAppIdAppPickExclusionGet,
  useSetAppPickExclusionModerationAppsAppIdAppPickExclusionPut,
} from "src/codegen"

export default function AppPickExclusion({ appId }: { appId: string }) {
  const id = useId()
  const queryClient = useQueryClient()
  const exclusion =
    useGetAppPickExclusionModerationAppsAppIdAppPickExclusionGet(appId, {
      axios: { withCredentials: true },
      query: { retry: false },
    })
  const update = useSetAppPickExclusionModerationAppsAppIdAppPickExclusionPut({
    axios: { withCredentials: true },
    mutation: {
      onSuccess: async (response) => {
        await queryClient.cancelQueries({ queryKey: exclusion.queryKey })
        queryClient.setQueryData(exclusion.queryKey, response)
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey:
              getGetQualityModerationStatusForAppQualityModerationAppIdStatusGetQueryKey(
                appId,
              ),
          }),
          queryClient.invalidateQueries({
            queryKey: ["qualityModeration", { appId }],
          }),
        ])
      },
    },
  })

  return (
    <div className="mt-6 border-t border-flathub-gainsborow pt-5 text-sm dark:border-flathub-granite-gray">
      {exclusion.isPending ? (
        <div role="status">Loading App Picks setting…</div>
      ) : exclusion.error?.response?.status === 404 ? (
        <div>App Picks settings are unavailable for this app.</div>
      ) : exclusion.isError ? (
        <div role="alert" className="text-error-text">
          Could not load the App Picks setting.{" "}
          <button className="underline" onClick={() => exclusion.refetch()}>
            Try again
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <Checkbox
              id={id}
              checked={exclusion.data.data.excluded_from_app_picks}
              disabled={update.isPending}
              onCheckedChange={(checked) =>
                update.mutate({
                  appId,
                  data: { excluded_from_app_picks: checked === true },
                })
              }
            />
            <label htmlFor={id} className="cursor-pointer font-semibold">
              Exclude from App Picks
            </label>
            {update.isPending && <span role="status">Saving…</span>}
          </div>
          {update.isError && (
            <div className="ms-6 mt-2 text-error-text" role="alert">
              Could not save the App Picks setting. Try again.
            </div>
          )}
        </>
      )}
    </div>
  )
}
