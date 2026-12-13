"use client"

import { pageContent } from "src/components/page-styles"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { ConditionalWrapper } from "@/lib/helpers"
import { format, formatDistanceToNow } from "date-fns"
import {
  ConnectedAccountProvider,
  Permission,
  RoleName,
  useAddUserRoleUsersUserIdRolePost,
  useDeleteUserRoleUsersUserIdRoleDelete,
  GetUserinfoAuthUserinfoGet200,
  UserResultConnectedAccountsItem,
  UserResultDefaultAccount,
  useUserUsersUserIdGet,
  useBanUserUsersUserIdBanPost,
  useUnbanUserUsersUserIdBanDelete,
} from "src/codegen"
import ConfirmDialog from "src/components/ConfirmDialog"
import Breadcrumbs from "src/components/Breadcrumbs"
import LoginGuard from "src/components/login/LoginGuard"
import { ProviderLogo } from "src/components/login/ProviderLogo"
import Spinner from "src/components/Spinner"
import { useUserContext } from "src/context/user-info"
import { Link } from "src/i18n/navigation"
import { useState } from "react"

interface UserAdminClientProps {
  userId: string
}

const ProviderProfileLink = ({
  provider,
  login,
}: {
  provider: ConnectedAccountProvider
  login: string
}) => {
  let url = ""
  switch (provider) {
    case ConnectedAccountProvider.github:
      url = `https://github.com/${login}`
      break
    case ConnectedAccountProvider.gitlab:
      url = `https://gitlab.com/${login}`
      break
    case ConnectedAccountProvider.kde:
      url = `https://invent.kde.org/${login}`
      break
    case ConnectedAccountProvider.gnome:
      url = `https://gitlab.gnome.org/${login}`
      break
    default:
      break
  }

  return (
    <ConditionalWrapper
      condition={url.length > 0}
      wrapper={(a) => (
        <a href={url} target="_blank" rel="noopener noreferrer">
          {a}
        </a>
      )}
    >
      <div className="flex items-center space-x-2">
        <ProviderLogo provider={provider} />
        <span>{login}</span>
      </div>
    </ConditionalWrapper>
  )
}

export default function UserAdminClient({ userId }: UserAdminClientProps) {
  const userIdNumber = parseInt(userId, 10)
  const currentUser = useUserContext()
  const [confirmAction, setConfirmAction] = useState<"ban" | "unban" | null>(
    null,
  )
  const canModifyUsers = !!currentUser.info?.permissions.some(
    (permission) => permission === Permission["modify-users"],
  )

  const query = useUserUsersUserIdGet(userIdNumber, {
    axios: {
      withCredentials: true,
    },
  })

  const addRoleQuery = useAddUserRoleUsersUserIdRolePost({
    axios: {
      withCredentials: true,
    },
    mutation: {
      onSuccess: () => {
        query.refetch()
      },
    },
  })

  const removeRoleQuery = useDeleteUserRoleUsersUserIdRoleDelete({
    axios: {
      withCredentials: true,
    },
    mutation: {
      onSuccess: () => {
        query.refetch()
      },
    },
  })

  const banUserQuery = useBanUserUsersUserIdBanPost({
    axios: {
      withCredentials: true,
    },
    mutation: {
      onSuccess: () => {
        setConfirmAction(null)
        query.refetch()
      },
    },
  })

  const unbanUserQuery = useUnbanUserUsersUserIdBanDelete({
    axios: {
      withCredentials: true,
    },
    mutation: {
      onSuccess: () => {
        setConfirmAction(null)
        query.refetch()
      },
    },
  })

  return (
    <div className={pageContent}>
      <LoginGuard
        condition={(info: GetUserinfoAuthUserinfoGet200) =>
          info.permissions.some((a) => a === Permission["view-users"])
        }
      >
        {query.isLoading && <Spinner size="m" />}
        {query.isSuccess && (
          <div className="space-y-8">
            <Breadcrumbs
              pages={[
                {
                  name: "Users",
                  href: "/admin/users",
                  current: false,
                },
                {
                  name: query.data.data.default_account.login,
                  href: `/admin/moderation/${query.data.data.id}`,
                  current: true,
                },
              ]}
            />

            <div className="space-y-8">
              <h1 className="mt-4 text-4xl font-extrabold">
                {query.data.data.default_account.login} ({query.data.data.id})
              </h1>

              <div className="space-y-4">
                <h2 className="text-2xl font-extrabold">Account access</h2>
                <div className="flex items-center gap-4">
                  <span>
                    Status: {query.data.data.banned ? "Banned" : "Active"}
                  </span>
                  {canModifyUsers &&
                    (query.data.data.banned ? (
                      <Button
                        type="button"
                        onClick={() => setConfirmAction("unban")}
                        disabled={
                          banUserQuery.isPending || unbanUserQuery.isPending
                        }
                      >
                        Unban user
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="destructive"
                        onClick={() => setConfirmAction("ban")}
                        disabled={
                          banUserQuery.isPending || unbanUserQuery.isPending
                        }
                      >
                        Ban user
                      </Button>
                    ))}
                </div>
              </div>

              {query.data.data.default_account && (
                <div className="space-y-4">
                  <h2 className="text-2xl font-extrabold">Default Account</h2>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-4">
                    <AccountCard account={query.data.data.default_account} />
                  </div>
                </div>
              )}

              {query.data.data.connected_accounts && (
                <div className="space-y-4">
                  <h2 className="text-2xl font-extrabold">
                    Connected Accounts
                  </h2>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-4">
                    {query.data.data.connected_accounts.map((account) => (
                      <AccountCard
                        key={`${account.id}-${account.provider}`}
                        account={account}
                      />
                    ))}
                  </div>
                </div>
              )}

              {query.data.data.github_repos.length > 0 && (
                <div className="space-y-4">
                  <h2 className="text-2xl font-extrabold">Managed repos</h2>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-4">
                    {query.data.data.github_repos.map((repo) => (
                      <a
                        key={repo.id}
                        href={`https://github.com/flathub/${repo.reponame}`}
                        className="min-w-0"
                      >
                        <Card key={repo.reponame} className="min-w-0">
                          <CardHeader>
                            <CardTitle className="break-all">
                              {repo.reponame}
                            </CardTitle>
                          </CardHeader>
                        </Card>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {query.data.data.owned_apps.length > 0 && (
                <div className="space-y-4">
                  <h2 className="text-2xl font-extrabold">Owned Apps</h2>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-6">
                    {query.data.data.owned_apps.map((app) => (
                      <Link
                        key={app.app_id}
                        href={`/apps/${app.app_id}`}
                        className="min-w-0"
                      >
                        <Card key={app.app_id} className="min-w-0">
                          <CardHeader>
                            <CardTitle className="break-all">
                              {app.app_id}
                            </CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div>{format(app.created, "PP")}</div>
                          </CardContent>
                        </Card>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {query.data.data.roles.length > 0 && (
                <div className="space-y-4">
                  <h2 className="text-2xl font-extrabold">Roles</h2>
                  <div className="space-y-2">
                    {query.data.data.roles.map((role) => (
                      <div key={role.name} className="flex gap-2 items-center">
                        <Switch
                          checked={role.hasRole}
                          onCheckedChange={(enabled) => {
                            if (enabled) {
                              addRoleQuery.mutate({
                                userId: userIdNumber,
                                params: { role: role.name as RoleName },
                              })
                            } else {
                              removeRoleQuery.mutate({
                                userId: userIdNumber,
                                params: { role: role.name as RoleName },
                              })
                            }
                          }}
                        />
                        <span>{role.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <ConfirmDialog
              isVisible={confirmAction !== null}
              prompt={confirmAction === "ban" ? "Ban user" : "Unban user"}
              description={`${
                confirmAction === "ban" ? "Ban" : "Unban"
              } ${query.data.data.default_account?.login ?? userId}?`}
              action={confirmAction === "ban" ? "Ban user" : "Unban user"}
              actionVariant={
                confirmAction === "ban" ? "destructive" : "default"
              }
              submitDisabled={
                banUserQuery.isPending || unbanUserQuery.isPending
              }
              onConfirmed={() => {
                if (confirmAction === "ban") {
                  banUserQuery.mutate({ userId: userIdNumber })
                } else if (confirmAction === "unban") {
                  unbanUserQuery.mutate({ userId: userIdNumber })
                }
              }}
              onCancelled={() => setConfirmAction(null)}
            />
          </div>
        )}
      </LoginGuard>
    </div>
  )
}

const AccountCard = ({
  account,
}: {
  account: UserResultDefaultAccount | UserResultConnectedAccountsItem
}) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <ProviderProfileLink {...account} />
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <div>Email: {account.email}</div>
        <div>Display Name: {account.display_name}</div>
        <div>
          Last Used: {format(account.last_used, "PP")} (
          {formatDistanceToNow(account.last_used, {
            addSuffix: true,
          })}
          )
        </div>
      </CardContent>
    </Card>
  )
}
