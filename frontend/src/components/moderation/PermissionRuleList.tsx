"use client"

import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { isAxiosError } from "axios"
import { useTranslations } from "next-intl"
import { Eye, Pencil, Plus, Wand2 } from "lucide-react"
import {
  PermissionRuleEntry as Rule,
  PermissionRuleInput as RuleInput,
  PermissionRuleInputDecision as Decision,
  PermissionRuleConflict as Conflict,
  PermissionRuleMatch as Match,
  PermissionRulePreview as Preview,
  getListPermissionRulesModerationPermissionRulesGetQueryKey,
  useApplyPermissionRulesModerationPermissionRulesApplyPost,
  useCreatePermissionRuleModerationPermissionRulesPost,
  useListPermissionRulesModerationPermissionRulesGet,
  usePreviewPermissionRulesModerationPermissionRulesPreviewPost,
  useUpdatePermissionRuleModerationPermissionRulesRuleIdPut,
} from "src/codegen"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { appCardBase } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Link } from "src/i18n/navigation"
import { cn } from "@/lib/utils"
import ConfirmDialog from "../ConfirmDialog"
import InlineError from "../InlineError"
import Modal from "../Modal"
import Spinner from "../Spinner"
import OutcomeBadge from "./PermissionOutcomeBadge"
import { permissionReviewTheme } from "./permission-review-styles"

const emptyRule: RuleInput = {
  decision: Decision.approved,
  expression: "",
  rationale: "",
  enabled: true,
}

const ruleInput = (rule: Rule): RuleInput => ({
  decision: rule.decision,
  expression: rule.expression,
  rationale: rule.rationale,
  enabled: rule.enabled,
})

const errorText = (e: Error) => {
  const detail: unknown = isAxiosError(e) && e.response?.data?.detail
  if (typeof detail === "string") {
    return isAxiosError(e) && e.response?.status === 422
      ? detail
      : detail.replaceAll("_", " ")
  }
  if (Array.isArray(detail) && typeof detail[0]?.msg === "string") {
    return detail[0].msg as string
  }
  return e.message
}

const MatchList = ({ items }: { items: (Match | Conflict)[] }) => (
  <ul className="flex flex-col gap-1.5">
    {items.map((item) => (
      <li
        key={item.assessment_id}
        className="flex flex-wrap items-center gap-2"
      >
        <OutcomeBadge outcome={item.decision} />
        <Link
          href={`/admin/moderation/permissions/${item.assessment_id}`}
          className="font-mono text-xs wrap-anywhere"
        >
          {item.app_id} #{item.assessment_id}
        </Link>
        {"moderator_decision" in item && (
          <span className="text-xs text-muted-foreground">
            moderator {item.moderator_decision}
          </span>
        )}
      </li>
    ))}
  </ul>
)

const PreviewResult = ({ preview }: { preview: Preview }) => (
  <div
    className={cn(permissionReviewTheme, "flex flex-col gap-3 text-sm")}
    role="status"
  >
    <p className="mb-0">
      {preview.pending.length === 1
        ? "1 pending review would be decided."
        : `${preview.pending.length} pending reviews would be decided.`}
    </p>
    <MatchList items={preview.pending} />
    {preview.conflicts.length > 0 && (
      <>
        <p className="mb-0 font-medium text-destructive">
          {preview.conflicts.length === 1
            ? "1 moderator decision disagrees with these rules."
            : `${preview.conflicts.length} moderator decisions disagree with these rules.`}
        </p>
        <MatchList items={preview.conflicts} />
      </>
    )}
  </div>
)

const RuleEditor = ({
  rule,
  onClose,
}: {
  rule: Rule | null
  onClose: () => void
}) => {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<RuleInput>(
    rule ? ruleInput(rule) : emptyRule,
  )
  const [preview, setPreview] = useState<{ key: string; data: Preview }>()
  const [error, setError] = useState<{
    expression: string
    message: string
    field: boolean
  }>()
  const t = useTranslations()
  const options = {
    axios: { withCredentials: true },
    mutation: {
      onError: (e: Error, { data }: { data?: RuleInput | null }) => {
        const response = isAxiosError(e) ? e.response : undefined
        const detail = response?.data?.detail
        const location = Array.isArray(detail)
          ? detail[0]?.loc?.at(-1)
          : undefined
        setError({
          expression: data?.expression ?? "",
          field:
            response?.status === 422 &&
            (typeof detail === "string" ||
              location === "body" ||
              location === "expression"),
          message:
            detail === "rule_exists"
              ? "This rule already exists."
              : isAxiosError(e) && !response
                ? t("network-error-try-again")
                : errorText(e),
        })
      },
    },
  }
  const previewMutation =
    usePreviewPermissionRulesModerationPermissionRulesPreviewPost(options)
  const createMutation =
    useCreatePermissionRuleModerationPermissionRulesPost(options)
  const updateMutation =
    useUpdatePermissionRuleModerationPermissionRulesRuleIdPut(options)

  const trimmed = {
    ...draft,
    expression: draft.expression.trim(),
    rationale: draft.rationale.trim(),
  }
  const complete = Boolean(trimmed.expression && trimmed.rationale)
  const key = JSON.stringify(trimmed)
  const current = preview?.key === key ? preview.data : undefined
  const currentError =
    error?.expression === trimmed.expression ? error : undefined
  const pending =
    previewMutation.isPending ||
    createMutation.isPending ||
    updateMutation.isPending

  const set = (changes: Partial<RuleInput>) =>
    setDraft((previous) => ({ ...previous, ...changes }))

  const runPreview = () => {
    setError(undefined)
    previewMutation.mutate(
      { data: { ...trimmed, id: rule?.id ?? null } },
      { onSuccess: (response) => setPreview({ key, data: response.data }) },
    )
  }

  const save = async () => {
    setError(undefined)
    if (rule) {
      await updateMutation.mutateAsync({ ruleId: rule.id, data: trimmed })
    } else {
      await createMutation.mutateAsync({ data: trimmed })
    }
    await queryClient.invalidateQueries({
      queryKey: getListPermissionRulesModerationPermissionRulesGetQueryKey(),
    })
    onClose()
  }

  return (
    <Modal
      shown={true}
      size="lg"
      title={rule ? "Edit permission rule" : "New permission rule"}
      description="Rules decide new permission changes automatically. A moderator decision on the same change always wins."
      onClose={onClose}
      cancelButton={{ onClick: onClose, disabled: pending }}
      submitButton={{
        label:
          current && current.conflicts.length > 0
            ? "Save despite conflicts"
            : "Save",
        variant:
          current && current.conflicts.length > 0 ? "destructive" : "default",
        disabled: pending || !complete || !current,
        onClick: () => save().catch(() => undefined),
      }}
    >
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="rule-decision">Decision</FieldLabel>
            <Select
              value={draft.decision}
              onValueChange={(value) =>
                set({ decision: value as RuleInput["decision"] })
              }
            >
              <SelectTrigger
                id="rule-decision"
                variant="filled"
                className="capitalize"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent variant="filled">
                <SelectGroup>
                  {Object.values(Decision).map((value) => (
                    <SelectItem
                      key={value}
                      value={value}
                      variant="filled"
                      className="capitalize"
                    >
                      {value}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="rule-expression">Expression</FieldLabel>
          <Textarea
            id="rule-expression"
            className="min-h-24 font-mono"
            value={draft.expression}
            placeholder={'filesystems.grant("xdg-run/pipewire-0:ro")'}
            spellCheck={false}
            aria-invalid={currentError?.field || undefined}
            aria-describedby={
              currentError?.field ? "rule-expression-error" : undefined
            }
            onChange={(e) => set({ expression: e.target.value })}
          />
          {currentError?.field && (
            <FieldError
              id="rule-expression-error"
              className="text-error-text wrap-anywhere"
            >
              {currentError.message}
            </FieldError>
          )}
        </Field>
        <Field>
          <FieldLabel htmlFor="rule-rationale">Rationale</FieldLabel>
          <Textarea
            id="rule-rationale"
            className="min-h-24"
            value={draft.rationale}
            aria-describedby="rule-rationale-help"
            onChange={(e) => set({ rationale: e.target.value })}
          />
          <FieldDescription id="rule-rationale-help">
            Posted on the pull request with each automatic decision.
          </FieldDescription>
        </Field>
        <Field orientation="horizontal">
          <Switch
            id="rule-enabled"
            checked={draft.enabled}
            onCheckedChange={(enabled) => set({ enabled })}
          />
          <FieldLabel htmlFor="rule-enabled">Enabled</FieldLabel>
        </Field>
        <div className="flex flex-col gap-3 border-t pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              Preview the rules against pending reviews and past moderator
              decisions before saving.
            </span>
            <Button
              variant="secondary"
              disabled={pending || !complete}
              onClick={runPreview}
            >
              <Eye data-icon="inline-start" />
              Preview
            </Button>
          </div>
          {current && <PreviewResult preview={current} />}
          {currentError && !currentError.field && (
            <Alert variant="destructive" className="text-sm text-error-text">
              {currentError.message}
            </Alert>
          )}
        </div>
      </FieldGroup>
    </Modal>
  )
}

const ApplyRules = () => {
  const queryClient = useQueryClient()
  const [preview, setPreview] = useState<Preview>()
  const [status, setStatus] = useState<string>()
  const [error, setError] = useState<string>()
  const options = {
    axios: { withCredentials: true },
    mutation: { onError: (e: Error) => setError(errorText(e)) },
  }
  const previewMutation =
    usePreviewPermissionRulesModerationPermissionRulesPreviewPost(options)
  const applyMutation =
    useApplyPermissionRulesModerationPermissionRulesApplyPost(options)

  return (
    <div className="flex flex-col items-end gap-2">
      <Button
        variant="secondary"
        disabled={previewMutation.isPending || applyMutation.isPending}
        onClick={() => {
          setError(undefined)
          setStatus(undefined)
          previewMutation.mutate(
            { data: null },
            { onSuccess: (response) => setPreview(response.data) },
          )
        }}
      >
        <Wand2 data-icon="inline-start" />
        Apply to pending reviews
      </Button>
      {status && (
        <span className="text-xs text-muted-foreground" role="status">
          {status}
        </span>
      )}
      {error && <InlineError error={error} shown={true} />}
      <ConfirmDialog
        isVisible={preview !== undefined}
        prompt="Apply rules to pending reviews?"
        description="Each decision is recorded as automatic and posted on its pull request."
        action="Apply"
        submitDisabled={!preview?.pending.length || applyMutation.isPending}
        onCancelled={() => setPreview(undefined)}
        onConfirmed={() =>
          applyMutation.mutate(undefined, {
            onSuccess: (response) => {
              setPreview(undefined)
              setStatus(
                response.data.length === 1
                  ? "Decided 1 review."
                  : `Decided ${response.data.length} reviews.`,
              )
              return queryClient.invalidateQueries()
            },
          })
        }
      >
        {preview && <PreviewResult preview={preview} />}
      </ConfirmDialog>
    </div>
  )
}

export default function PermissionRuleList() {
  const t = useTranslations()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<Rule | null>()
  const [error, setError] = useState<string>()
  const query = useListPermissionRulesModerationPermissionRulesGet({
    axios: { withCredentials: true },
  })
  const toggle = useUpdatePermissionRuleModerationPermissionRulesRuleIdPut({
    axios: { withCredentials: true },
    mutation: {
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey:
            getListPermissionRulesModerationPermissionRulesGetQueryKey(),
        }),
      onError: (e) => setError(errorText(e)),
    },
  })
  const rules = query.data?.data

  return (
    <div
      className={cn(permissionReviewTheme, "flex min-w-0 flex-col gap-6 py-8")}
    >
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Permission rules
          </h1>
          <p className="mb-0 text-sm text-muted-foreground">
            Approve or reject common permission changes without a moderator.
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <ApplyRules />
          <Button onClick={() => setEditing(null)}>
            <Plus data-icon="inline-start" />
            New rule
          </Button>
        </div>
      </header>
      {error && <InlineError error={error} shown={true} />}
      <section
        className={cn(appCardBase, "overflow-hidden")}
        aria-label="Permission rules"
      >
        {query.isPending && (
          <div className="p-12" role="status" aria-label="Loading rules">
            <Spinner size="m" />
          </div>
        )}
        {query.isError && (
          <div className="p-5">
            <InlineError error={t(query.error.message)} shown={true} />
          </div>
        )}
        {rules?.length === 0 && (
          <p className="mb-0 px-5 py-16 text-center text-muted-foreground">
            No permission rules yet.
          </p>
        )}
        {rules && rules.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                {[
                  "Decision",
                  "Expression",
                  "Rationale",
                  "Enabled",
                  "Updated",
                ].map((column) => (
                  <TableHead
                    key={column}
                    scope="col"
                    className="bg-muted/40 px-5 py-3 text-xs font-medium"
                  >
                    {column}
                  </TableHead>
                ))}
                <TableHead className="bg-muted/40 px-5 py-3">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.map((rule) => (
                <TableRow key={rule.id} className="border-border/50">
                  <TableCell className="px-5 py-3 align-top">
                    <OutcomeBadge outcome={rule.decision} />
                  </TableCell>
                  <TableCell className="px-5 py-3 align-top whitespace-normal">
                    <code className="font-mono text-[13px] whitespace-pre-wrap wrap-anywhere">
                      {rule.expression}
                    </code>
                  </TableCell>
                  <TableCell className="max-w-md px-5 py-3 align-top text-sm whitespace-pre-wrap wrap-anywhere">
                    {rule.rationale}
                  </TableCell>
                  <TableCell className="px-5 py-3 align-top">
                    <Switch
                      checked={rule.enabled}
                      disabled={toggle.isPending}
                      aria-label={`Enable rule ${rule.expression}`}
                      onCheckedChange={(enabled) => {
                        setError(undefined)
                        toggle.mutate({
                          ruleId: rule.id,
                          data: { ...ruleInput(rule), enabled },
                        })
                      }}
                    />
                  </TableCell>
                  <TableCell className="px-5 py-3 align-top text-xs text-muted-foreground">
                    <div>{rule.updated_by_name ?? "—"}</div>
                    <time dateTime={rule.updated_at}>
                      {rule.updated_at.replace("T", " · ").replace(/\.\d+/, "")}
                    </time>
                  </TableCell>
                  <TableCell className="px-5 py-3 text-end align-top">
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Edit rule ${rule.expression}`}
                      onClick={() => setEditing(rule)}
                    >
                      <Pencil data-icon="inline-start" />
                      Edit
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
      {editing !== undefined && (
        <RuleEditor
          key={editing?.id ?? "new"}
          rule={editing}
          onClose={() => setEditing(undefined)}
        />
      )}
    </div>
  )
}
