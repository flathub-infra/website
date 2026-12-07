import { FunctionComponent, ReactElement, useState } from "react"
import { useTranslations } from "next-intl"
import InlineError from "../InlineError"
import Spinner from "../Spinner"
import ConfirmDialog from "../ConfirmDialog"
import { useUserContext, useUserDispatch } from "src/context/user-info"
import { useMutation, useQuery } from "@tanstack/react-query"
import Modal from "../Modal"
import { getUserData } from "src/asyncs/login"
import { AxiosError } from "axios"
import {
  getAppDevelopersInvitesAppIdDevelopersGet,
  inviteDeveloperInvitesAppIdInvitePost,
  leaveTeamInvitesAppIdLeavePost,
  removeDeveloperInvitesAppIdRemoveDeveloperDelete,
  revokeInviteInvitesAppIdRevokeDelete,
} from "src/codegen"
import {
  Developer,
  GetAppstreamAppstreamAppIdGet200,
  Permission,
} from "src/codegen/model"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Link, useRouter } from "src/i18n/navigation"

interface Props {
  app: Pick<GetAppstreamAppstreamAppIdGet200, "id" | "name">
}

const AppDevelopersControls: FunctionComponent<Props> = ({ app }) => {
  const t = useTranslations()
  const userDispatch = useUserDispatch()
  const canManageAllApps = useUserContext().info?.permissions?.includes(
    Permission["manage-apps"],
  )
  const router = useRouter()

  const developersQuery = useQuery({
    queryKey: ["developers", app.id],
    queryFn: () =>
      getAppDevelopersInvitesAppIdDevelopersGet(app.id, {
        withCredentials: true,
      }),
  })

  const leaveTeamInviteMutation = useMutation({
    mutationKey: ["leave-team-invite-app", app.id],
    mutationFn: () =>
      leaveTeamInvitesAppIdLeavePost(app.id, {
        withCredentials: true,
      }),
    onSuccess: async () => {
      await getUserData(userDispatch)
      setLeaveDialogVisible(false)
      router.push("/developer-portal")
    },
  })

  const [inviteDialogVisible, setInviteDialogVisible] = useState(false)
  const [leaveDialogVisible, setLeaveDialogVisible] = useState(false)

  const self = developersQuery.data?.data.developers.find((d) => d.is_self)
  const canManageTeam = !!(canManageAllApps || self?.is_primary)

  let content: ReactElement

  switch (developersQuery.status) {
    case "pending":
      content = <Spinner size="l" />
      break

    case "success":
      content = (
        <div className="flex flex-col items-start gap-5">
          <div className="w-full divide-y divide-border border-y border-border empty:hidden">
            {developersQuery.data.data.developers
              .sort((a, b) => {
                const sortByPrimary =
                  Number(b.is_primary) - Number(a.is_primary)

                if (sortByPrimary !== 0) {
                  return sortByPrimary
                }
                return a.name.localeCompare(b.name)
              })
              .map((developer) => (
                <DeveloperRow
                  key={developer.id}
                  developer={developer}
                  app={app}
                  refresh={() => developersQuery.refetch()}
                  canManageTeam={canManageTeam}
                  isInvite={false}
                />
              ))}
          </div>

          <div className="w-full divide-y divide-border empty:hidden">
            {developersQuery.data.data.invites.length > 0 && (
              <h3 className="text-xl font-bold">{t("invites")}</h3>
            )}
            {developersQuery.data.data.invites
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((developer) => (
                <DeveloperRow
                  key={developer.id}
                  developer={developer}
                  app={app}
                  refresh={() => developersQuery.refetch()}
                  canManageTeam={canManageTeam}
                  isInvite={true}
                />
              ))}
          </div>

          {canManageTeam && (
            <>
              <Button
                size="lg"
                className="w-full sm:w-auto"
                onClick={() => setInviteDialogVisible(true)}
              >
                {t("invite-developer")}
              </Button>

              <InviteDialog
                isVisible={inviteDialogVisible}
                app={app}
                refresh={() => developersQuery.refetch()}
                closeDialog={() => setInviteDialogVisible(false)}
              />
            </>
          )}

          {self && !self.is_primary && (
            <>
              <Button
                size="lg"
                className="w-full sm:w-auto"
                variant="destructive"
                onClick={() => setLeaveDialogVisible(true)}
              >
                {t("leave")}
              </Button>

              <ConfirmDialog
                isVisible={leaveDialogVisible}
                prompt={t("leave")}
                action={t("leave")}
                description={t("leave-confirmation", { app: app.name })}
                actionVariant="destructive"
                onConfirmed={leaveTeamInviteMutation.mutate}
                onCancelled={() => setLeaveDialogVisible(false)}
              />
            </>
          )}
        </div>
      )

      break

    case "error":
      content = (
        <InlineError error={t(developersQuery.error.message)} shown={true} />
      )
      break
  }

  return content
}

export default AppDevelopersControls

interface DeveloperRowProps {
  developer: Developer
  app: Pick<GetAppstreamAppstreamAppIdGet200, "id" | "name">
  canManageTeam: boolean
  isInvite: boolean
  refresh: () => void
}

const DeveloperRow: FunctionComponent<DeveloperRowProps> = ({
  developer,
  app,
  canManageTeam,
  isInvite,
  refresh,
}) => {
  const t = useTranslations()

  const revokeInviteMutation = useMutation({
    mutationKey: ["revoke-invite-app", app.id, developer.id],
    mutationFn: () =>
      revokeInviteInvitesAppIdRevokeDelete(
        app.id,
        { invite_id: developer.id },
        {
          withCredentials: true,
        },
      ),
    onSuccess: async () => {
      setDialogVisible(false)
      refresh()
    },
  })

  const removeDeveloperInviteMutation = useMutation({
    mutationKey: ["remove-developer-invite-app", app.id, developer.id],
    mutationFn: () =>
      removeDeveloperInvitesAppIdRemoveDeveloperDelete(
        app.id,
        { developer_id: developer.id },
        {
          withCredentials: true,
        },
      ),
    onSuccess: async () => {
      setDialogVisible(false)
      refresh()
    },
  })

  const [dialogVisible, setDialogVisible] = useState(false)

  return (
    <>
      <div
        key={developer.id}
        className="flex flex-wrap items-center justify-between gap-3 py-4"
      >
        <div className="flex min-w-0 flex-col gap-1 font-semibold [overflow-wrap:anywhere]">
          {developer.name}
          {developer.is_primary && (
            <span className="text-sm font-normal text-muted-foreground">
              {t("primary-developer")}
            </span>
          )}
        </div>

        {canManageTeam && !developer.is_self && !developer.is_primary && (
          <div>
            <Button variant="secondary" onClick={() => setDialogVisible(true)}>
              {t("remove")}
            </Button>
          </div>
        )}
      </div>

      <ConfirmDialog
        isVisible={dialogVisible}
        prompt={t("remove-developer")}
        description={t("remove-developer-confirmation", {
          developer: developer.name,
          app: app.name,
        })}
        action={t("remove")}
        actionVariant="destructive"
        onConfirmed={() => {
          if (isInvite) {
            revokeInviteMutation.mutate()
          } else {
            removeDeveloperInviteMutation.mutate()
          }
        }}
        onCancelled={() => setDialogVisible(false)}
      />
    </>
  )
}

interface InviteDialogProps {
  isVisible: boolean
  app: Pick<GetAppstreamAppstreamAppIdGet200, "id">
  refresh: () => void
  closeDialog: () => void
}

const InviteDialog: FunctionComponent<InviteDialogProps> = ({
  isVisible,
  app,
  refresh,
  closeDialog,
}) => {
  const t = useTranslations()

  const [inviteCode, setInviteCode] = useState("")

  const [error, setError] = useState<string | null>(null)

  const inviteDeveloperMutation = useMutation({
    mutationKey: ["invite-developer-app", app.id, inviteCode],
    mutationFn: () =>
      inviteDeveloperInvitesAppIdInvitePost(
        app.id,
        { invite_code: inviteCode },
        {
          withCredentials: true,
        },
      ),
    onSuccess: async () => {
      refresh()
      closeDialog()
      resetModal()
    },
    onError: (e: AxiosError<{ detail: string }>) => {
      setError(e.response.data.detail.replaceAll("_", "-"))
    },
  })

  const resetModal = () => {
    setInviteCode("")
    setError(null)
  }

  return (
    <Modal
      size="sm"
      shown={isVisible}
      onClose={() => {
        closeDialog()
        resetModal()
      }}
      submitButton={{
        label: t("invite"),
        onClick: () => inviteDeveloperMutation.mutate(),
        disabled: inviteCode.length === 0,
      }}
      cancelButton={{
        onClick: () => {
          closeDialog()
          resetModal()
        },
      }}
      title={t("invite-developer")}
    >
      {error && <InlineError error={t(error)} shown />}
      <Field>
        <FieldLabel htmlFor="developer-invite-code">
          {t("developer-invite-code")}
        </FieldLabel>
        <Input
          id="developer-invite-code"
          aria-describedby="developer-invite-code-help"
          value={inviteCode}
          onChange={(e) => setInviteCode(e.target.value)}
        />
        <FieldDescription id="developer-invite-code-help">
          {t.rich("developer-invite-code-help", {
            portal: (text) => (
              <Link href="/developer-portal#invite-code">{text}</Link>
            ),
          })}
        </FieldDescription>
      </Field>
    </Modal>
  )
}
