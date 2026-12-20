"use client"

import { pageContent } from "src/components/page-styles"
import { useState } from "react"
import ConfirmDialog from "src/components/ConfirmDialog"
import {
  Permission,
  GetUserinfoAuthUserinfoGet200,
  ManagedAppResponse,
  useListDirectUploadAppsDirectUploadAppsGet,
  useSwitchToDirectUploadDirectUploadAppsPost,
  useSwitchOffDirectUploadDirectUploadAppsAppIdDelete,
  useArchiveDirectUploadAppDirectUploadAppsAppIdArchivePost,
  useUnarchiveDirectUploadAppDirectUploadAppsAppIdUnarchivePost,
  useRevokeTokensDirectUploadAppsAppIdRevokeTokensPost,
  useUpdateRuntimeScopeDirectUploadAppsAppIdScopePatch,
  useAddMaintainerDirectUploadAppsAppIdMaintainersPost,
  useRemoveMaintainerDirectUploadAppsAppIdMaintainersUserIdDelete,
  useSetPrimaryMaintainerDirectUploadAppsAppIdMaintainersUserIdSetPrimaryPost,
} from "src/codegen"
import AdminLayoutClient from "src/components/AdminLayoutClient"
import Spinner from "src/components/Spinner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

const ALL_REPOS = ["stable", "beta"]

const splitList = (value: string): string[] =>
  value
    .split(/[\s,]+/)
    .map((entry) => entry.trim())
    .filter(Boolean)

function Field({
  id,
  label,
  children,
}: {
  id: string
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      {children}
    </div>
  )
}

function RepoCheckboxes({
  repos,
  onChange,
  idPrefix,
}: {
  repos: string[]
  onChange: (repos: string[]) => void
  idPrefix: string
}) {
  const toggle = (repo: string, checked: boolean) => {
    if (checked) {
      if (!repos.includes(repo)) {
        onChange([...repos, repo])
      }
    } else {
      onChange(repos.filter((r) => r !== repo))
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium">Repos</span>
      <div className="flex gap-4">
        {ALL_REPOS.map((repo) => (
          <div key={repo} className="flex items-center gap-2">
            <Checkbox
              id={`${idPrefix}-repo-${repo}`}
              checked={repos.includes(repo)}
              onCheckedChange={(checked) => toggle(repo, Boolean(checked))}
            />
            <label htmlFor={`${idPrefix}-repo-${repo}`} className="text-sm">
              {repo}
            </label>
          </div>
        ))}
      </div>
    </div>
  )
}

function SwitchToDirectUploadForm({ onCreated }: { onCreated: () => void }) {
  const [appId, setAppId] = useState("")
  const [maintainerId, setMaintainerId] = useState("")
  const [isRuntime, setIsRuntime] = useState(false)
  const [prefixes, setPrefixes] = useState("")
  const [extraIds, setExtraIds] = useState("")
  const [repos, setRepos] = useState<string[]>(["stable", "beta"])

  const mutation = useSwitchToDirectUploadDirectUploadAppsPost({
    axios: { withCredentials: true },
  })

  const submit = () => {
    mutation.mutate(
      {
        data: {
          app_id: appId.trim(),
          primary_maintainer_user_id: Number(maintainerId),
          scope: isRuntime
            ? {
                prefixes: splitList(prefixes),
                extra_ids: splitList(extraIds),
                repos,
              }
            : undefined,
        },
      },
      {
        onSuccess: () => {
          setAppId("")
          setMaintainerId("")
          setIsRuntime(false)
          setPrefixes("")
          setExtraIds("")
          setRepos(["stable", "beta"])
          onCreated()
        },
      },
    )
  }

  const disabled =
    !appId.trim() ||
    !maintainerId.trim() ||
    Number.isNaN(Number(maintainerId)) ||
    (isRuntime && splitList(prefixes).length === 0) ||
    mutation.isPending

  return (
    <Card>
      <CardHeader>
        <CardTitle>Switch app to direct upload</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Field id="new-app-id" label="App ID">
          <Input
            id="new-app-id"
            placeholder="org.example.App"
            value={appId}
            onChange={(e) => setAppId(e.target.value)}
          />
        </Field>
        <Field id="new-maintainer" label="Primary maintainer user ID">
          <Input
            id="new-maintainer"
            type="number"
            placeholder="123"
            value={maintainerId}
            onChange={(e) => setMaintainerId(e.target.value)}
          />
        </Field>
        <div className="flex items-center gap-2">
          <Checkbox
            id="new-is-runtime"
            checked={isRuntime}
            onCheckedChange={(checked) => setIsRuntime(Boolean(checked))}
          />
          <label htmlFor="new-is-runtime" className="text-sm font-medium">
            This is a runtime (add runtime scope)
          </label>
        </div>
        {isRuntime && (
          <>
            <Field
              id="new-prefixes"
              label="Prefixes (space or comma separated)"
            >
              <Input
                id="new-prefixes"
                placeholder="org.gnome.Platform org.gnome.Sdk"
                value={prefixes}
                onChange={(e) => setPrefixes(e.target.value)}
              />
            </Field>
            <Field
              id="new-extra-ids"
              label="Extra IDs (optional, space or comma separated)"
            >
              <Input
                id="new-extra-ids"
                placeholder="org.gnome.Sdk.Docs"
                value={extraIds}
                onChange={(e) => setExtraIds(e.target.value)}
              />
            </Field>
            <RepoCheckboxes repos={repos} onChange={setRepos} idPrefix="new" />
          </>
        )}
        {mutation.isError && (
          <p role="alert" className="text-sm text-error-text">
            Failed to switch app to direct upload.
          </p>
        )}
        <div>
          <Button size="lg" onClick={submit} disabled={disabled}>
            Switch to direct upload
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function RuntimeScopeSection({
  app,
  onChanged,
}: {
  app: ManagedAppResponse
  onChanged: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [prefixes, setPrefixes] = useState("")
  const [extraIds, setExtraIds] = useState("")
  const [repos, setRepos] = useState<string[]>([])

  const mutation = useUpdateRuntimeScopeDirectUploadAppsAppIdScopePatch({
    axios: { withCredentials: true },
  })

  if (!app.scope) {
    return null
  }
  const {
    prefixes: currentPrefixes,
    extra_ids: currentExtraIds,
    repos: currentRepos,
  } = app.scope

  const startEdit = () => {
    setPrefixes(currentPrefixes.join(" "))
    setExtraIds(currentExtraIds.join(" "))
    setRepos(currentRepos)
    setEditing(true)
  }

  const save = () => {
    mutation.mutate(
      {
        appId: app.app_id,
        data: {
          prefixes: splitList(prefixes),
          extra_ids: splitList(extraIds),
          repos,
        },
      },
      {
        onSuccess: () => {
          setEditing(false)
          onChanged()
        },
      },
    )
  }

  return (
    <div className="border-t pt-3 flex flex-col gap-2">
      <span className="text-sm font-semibold">Runtime scope</span>
      {editing ? (
        <>
          <Field
            id={`${app.app_id}-edit-prefixes`}
            label="Prefixes (space or comma separated)"
          >
            <Input
              id={`${app.app_id}-edit-prefixes`}
              value={prefixes}
              onChange={(e) => setPrefixes(e.target.value)}
            />
          </Field>
          <Field
            id={`${app.app_id}-edit-extra-ids`}
            label="Extra IDs (space or comma separated)"
          >
            <Input
              id={`${app.app_id}-edit-extra-ids`}
              value={extraIds}
              onChange={(e) => setExtraIds(e.target.value)}
            />
          </Field>
          <RepoCheckboxes
            repos={repos}
            onChange={setRepos}
            idPrefix={`${app.app_id}-edit`}
          />
          {mutation.isError && (
            <p role="alert" className="text-sm text-error-text">
              Failed to update scope.
            </p>
          )}
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={save}
              disabled={splitList(prefixes).length === 0 || mutation.isPending}
            >
              Save
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setEditing(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="text-sm">
            <span className="font-medium">Prefixes: </span>
            {currentPrefixes.length ? currentPrefixes.join(" ") : "none"}
          </div>
          <div className="text-sm">
            <span className="font-medium">Extra IDs: </span>
            {currentExtraIds.length ? currentExtraIds.join(" ") : "none"}
          </div>
          <div className="text-sm">
            <span className="font-medium">Repos: </span>
            {currentRepos.length ? currentRepos.join(" ") : "none"}
          </div>
          <div>
            <Button size="sm" variant="secondary" onClick={startEdit}>
              Edit scope
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

function MaintainersSection({
  app,
  onChanged,
}: {
  app: ManagedAppResponse
  onChanged: () => void
}) {
  const [addUserId, setAddUserId] = useState("")
  const [confirmRemove, setConfirmRemove] = useState<{
    userId: number
    displayName: string
  } | null>(null)

  const addMutation = useAddMaintainerDirectUploadAppsAppIdMaintainersPost({
    axios: { withCredentials: true },
  })
  const removeMutation =
    useRemoveMaintainerDirectUploadAppsAppIdMaintainersUserIdDelete({
      axios: { withCredentials: true },
    })
  const setPrimaryMutation =
    useSetPrimaryMaintainerDirectUploadAppsAppIdMaintainersUserIdSetPrimaryPost(
      {
        axios: { withCredentials: true },
      },
    )

  const busy =
    addMutation.isPending ||
    removeMutation.isPending ||
    setPrimaryMutation.isPending ||
    app.archived

  const sorted = [...app.maintainers].sort((a, b) =>
    a.is_primary === b.is_primary ? 0 : a.is_primary ? -1 : 1,
  )
  const maintainerError = (
    <p role="alert" className="text-sm text-error-text">
      Failed to update maintainers.
    </p>
  )

  return (
    <div className="border-t pt-3 flex flex-col gap-2">
      <span className="text-sm font-semibold">Maintainers</span>
      <div className="flex flex-col gap-1.5">
        {sorted.length === 0 && (
          <span className="text-sm text-muted-foreground">none</span>
        )}
        {sorted.map((m) => (
          <div key={m.id} className="flex items-center gap-2 text-sm">
            <span className="w-50 truncate">{m.display_name ?? m.id}</span>
            {m.is_primary ? (
              <span className="text-xs font-normal text-muted-foreground bg-muted px-2 py-0.5 rounded">
                primary
              </span>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setPrimaryMutation.mutate(
                      { appId: app.app_id, userId: m.id },
                      { onSuccess: onChanged },
                    )
                  }
                  disabled={busy}
                >
                  Make primary
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    removeMutation.reset()
                    setConfirmRemove({
                      userId: m.id,
                      displayName: m.display_name ?? String(m.id),
                    })
                  }}
                  disabled={busy}
                >
                  Remove
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="flex items-end gap-2 mt-1">
        <Field
          id={`${app.app_id}-add-maintainer`}
          label="Add maintainer user ID"
        >
          <Input
            id={`${app.app_id}-add-maintainer`}
            type="number"
            placeholder="123"
            controlSize="sm"
            className="rounded-xl"
            value={addUserId}
            onChange={(e) => setAddUserId(e.target.value)}
            disabled={app.archived}
          />
        </Field>
        <Button
          size="sm"
          onClick={() => {
            addMutation.mutate(
              { appId: app.app_id, data: { user_id: Number(addUserId) } },
              {
                onSuccess: () => {
                  setAddUserId("")
                  onChanged()
                },
              },
            )
          }}
          disabled={
            !addUserId.trim() || Number.isNaN(Number(addUserId)) || busy
          }
        >
          Add
        </Button>
      </div>
      {(addMutation.isError ||
        setPrimaryMutation.isError ||
        (removeMutation.isError && !confirmRemove)) &&
        maintainerError}
      <ConfirmDialog
        isVisible={confirmRemove !== null}
        prompt="Remove maintainer"
        description={`Remove ${confirmRemove?.displayName ?? ""} as a maintainer of ${app.app_id}?`}
        action="Remove"
        actionVariant="destructive"
        onConfirmed={() => {
          if (!confirmRemove) {
            return
          }
          removeMutation.mutate(
            { appId: app.app_id, userId: confirmRemove.userId },
            {
              onSuccess: () => {
                setConfirmRemove(null)
                onChanged()
              },
            },
          )
        }}
        onCancelled={() => setConfirmRemove(null)}
      >
        {removeMutation.isError && maintainerError}
      </ConfirmDialog>
    </div>
  )
}

function ManagedAppCard({
  app,
  onChanged,
}: {
  app: ManagedAppResponse
  onChanged: () => void
}) {
  const [confirmRevoke, setConfirmRevoke] = useState(false)
  const [confirmSwitchOff, setConfirmSwitchOff] = useState(false)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [confirmUnarchive, setConfirmUnarchive] = useState(false)
  const [endoflife, setEndoflife] = useState("")
  const [endoflifeRebase, setEndoflifeRebase] = useState("")

  const confirmationOptions = (setVisible: (visible: boolean) => void) => ({
    axios: { withCredentials: true },
    mutation: {
      onSuccess: () => {
        setVisible(false)
        onChanged()
      },
    },
  })
  const revokeMutation = useRevokeTokensDirectUploadAppsAppIdRevokeTokensPost(
    confirmationOptions(setConfirmRevoke),
  )
  const switchOffMutation = useSwitchOffDirectUploadDirectUploadAppsAppIdDelete(
    confirmationOptions(setConfirmSwitchOff),
  )
  const archiveMutation =
    useArchiveDirectUploadAppDirectUploadAppsAppIdArchivePost(
      confirmationOptions(setConfirmArchive),
    )
  const unarchiveMutation =
    useUnarchiveDirectUploadAppDirectUploadAppsAppIdUnarchivePost(
      confirmationOptions(setConfirmUnarchive),
    )

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {app.app_id}
            {app.archived && (
              <span className="text-sm font-normal text-muted-foreground bg-muted px-2 py-0.5 rounded">
                archived
              </span>
            )}
            {app.scope && (
              <span className="text-sm font-normal text-muted-foreground bg-muted px-2 py-0.5 rounded">
                runtime
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <MaintainersSection app={app} onChanged={onChanged} />

          <RuntimeScopeSection app={app} onChanged={onChanged} />

          <div className="flex gap-3 flex-wrap border-t pt-3">
            {app.archived ? (
              <Button
                size="sm"
                onClick={() => {
                  unarchiveMutation.reset()
                  setConfirmUnarchive(true)
                }}
                disabled={unarchiveMutation.isPending}
              >
                Unarchive
              </Button>
            ) : (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  archiveMutation.reset()
                  setConfirmArchive(true)
                }}
                disabled={archiveMutation.isPending}
              >
                Archive
              </Button>
            )}
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                revokeMutation.reset()
                setConfirmRevoke(true)
              }}
              disabled={revokeMutation.isPending || app.archived}
            >
              Revoke all tokens
            </Button>
            {!app.scope && (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  switchOffMutation.reset()
                  setConfirmSwitchOff(true)
                }}
                disabled={
                  switchOffMutation.isPending ||
                  revokeMutation.isPending ||
                  app.archived
                }
              >
                Switch off direct upload
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        isVisible={confirmRevoke}
        prompt="Revoke all tokens"
        description={`Revoke all upload tokens for ${app.app_id}? Maintainers can mint new tokens afterward.`}
        action="Revoke all tokens"
        actionVariant="destructive"
        submitDisabled={revokeMutation.isPending}
        onConfirmed={() => revokeMutation.mutate({ appId: app.app_id })}
        onCancelled={() => setConfirmRevoke(false)}
      >
        {revokeMutation.isError && (
          <p role="alert" className="text-sm text-error-text">
            Failed to revoke upload tokens.
          </p>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        isVisible={confirmArchive}
        prompt="Archive app"
        description={`Archive ${app.app_id}? This revokes all upload tokens and republishes the app as end-of-life. Tokens are not restored on unarchive.`}
        action="Archive"
        actionVariant="destructive"
        submitDisabled={!endoflife.trim() || archiveMutation.isPending}
        onConfirmed={() => {
          archiveMutation.mutate({
            appId: app.app_id,
            data: {
              endoflife: endoflife.trim(),
              endoflife_rebase: endoflifeRebase.trim() || null,
            },
          })
        }}
        onCancelled={() => setConfirmArchive(false)}
      >
        <div className="flex flex-col gap-3">
          <Field id={`${app.app_id}-endoflife`} label="End-of-life message">
            <Input
              id={`${app.app_id}-endoflife`}
              value={endoflife}
              disabled={archiveMutation.isPending}
              onChange={(e) => setEndoflife(e.target.value)}
              placeholder="No longer maintained"
            />
          </Field>
          <Field
            id={`${app.app_id}-endoflife-rebase`}
            label="End-of-life rebase app ID (optional)"
          >
            <Input
              id={`${app.app_id}-endoflife-rebase`}
              value={endoflifeRebase}
              disabled={archiveMutation.isPending}
              onChange={(e) => setEndoflifeRebase(e.target.value)}
              placeholder="org.example.NewApp"
            />
          </Field>
          {archiveMutation.isError && (
            <p role="alert" className="text-sm text-error-text">
              Failed to archive app.
            </p>
          )}
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        isVisible={confirmUnarchive}
        prompt="Unarchive app"
        description={`Unarchive ${app.app_id}? This clears the archived flag and republishes the app to lift end-of-life. Maintainers can mint new tokens afterward.`}
        action="Unarchive"
        submitDisabled={unarchiveMutation.isPending}
        onConfirmed={() => unarchiveMutation.mutate({ appId: app.app_id })}
        onCancelled={() => setConfirmUnarchive(false)}
      >
        {unarchiveMutation.isError && (
          <p role="alert" className="text-sm text-error-text">
            Failed to unarchive app.
          </p>
        )}
      </ConfirmDialog>

      {!app.scope && (
        <ConfirmDialog
          isVisible={confirmSwitchOff}
          prompt="Switch off direct upload"
          description={`Switch off direct upload for ${app.app_id}? This will hard-delete the DirectUploadApp record, all developers, pending invites, the runtime scope (if any), and revoke all upload tokens. The app will fall back to GitHub/verification ownership. This cannot be undone.`}
          action="Switch off direct upload"
          actionVariant="destructive"
          submitDisabled={switchOffMutation.isPending}
          onConfirmed={() => switchOffMutation.mutate({ appId: app.app_id })}
          onCancelled={() => setConfirmSwitchOff(false)}
        >
          {switchOffMutation.isError && (
            <p role="alert" className="text-sm text-error-text">
              Failed to switch off direct upload.
            </p>
          )}
        </ConfirmDialog>
      )}
    </>
  )
}

export default function DirectUploadsClient() {
  const query = useListDirectUploadAppsDirectUploadAppsGet({
    axios: { withCredentials: true },
  })
  const apps = query.data?.data ?? []
  const activeApps = apps.filter((app) => !app.archived)
  const archivedApps = apps.filter((app) => app.archived)

  return (
    <AdminLayoutClient
      condition={(info: GetUserinfoAuthUserinfoGet200) =>
        info.permissions.some((a) => a === Permission["modify-users"])
      }
    >
      <div className={pageContent}>
        <div className="space-y-8">
          <h1 className="mt-8 text-4xl font-extrabold">Direct-upload apps</h1>
          <div className="px-4 sm:px-6 lg:px-8 flex flex-col gap-6">
            <SwitchToDirectUploadForm onCreated={() => query.refetch()} />

            {query.isLoading && <Spinner size="m" />}

            {query.isSuccess && activeApps.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No active direct-upload apps.
              </p>
            )}

            {query.isSuccess &&
              activeApps.map((app) => (
                <ManagedAppCard
                  key={`${app.app_id}:${app.maintainers.map((m) => `${m.id}-${m.is_primary ? "P" : "S"}`).join(",")}:${app.scope?.prefixes.join(",") ?? ""}:${app.scope?.extra_ids.join(",") ?? ""}:${app.scope?.repos.join(",") ?? ""}`}
                  app={app}
                  onChanged={() => query.refetch()}
                />
              ))}

            {query.isSuccess && archivedApps.length > 0 && (
              <details className="group border-t pt-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
                  <span>Archived apps</span>
                  <span className="flex items-center gap-2 text-muted-foreground">
                    {archivedApps.length}
                    <span
                      aria-hidden="true"
                      className="transition-transform group-open:rotate-180"
                    >
                      ⌄
                    </span>
                  </span>
                </summary>
                <div className="mt-4 flex flex-col gap-6">
                  {archivedApps.map((app) => (
                    <ManagedAppCard
                      key={`${app.app_id}:${app.maintainers.map((m) => `${m.id}-${m.is_primary ? "P" : "S"}`).join(",")}:${app.scope?.prefixes.join(",") ?? ""}:${app.scope?.extra_ids.join(",") ?? ""}:${app.scope?.repos.join(",") ?? ""}`}
                      app={app}
                      onChanged={() => query.refetch()}
                    />
                  ))}
                </div>
              </details>
            )}
          </div>
        </div>
      </div>
    </AdminLayoutClient>
  )
}
