"use client"

import { BuildRequestNotice } from "@/components/build/build-request-notice"
import { Button } from "../../../../@/components/ui/button"
import { Link } from "src/i18n/navigation"
import { ArrowLeftIcon } from "lucide-react"
import { useGetPipelineApiPipelinesPipelineIdGet } from "../../../../src/codegen-pipeline"
import { useQuery } from "@tanstack/react-query"
import { formatDistanceStrict, formatDistanceToNow } from "date-fns"
import { UTCDate } from "@date-fns/utc"
import { buildDuration } from "src/builds/pipeline-duration"
import { BuildStatus } from "@/components/build/build-status"
import { DisclosureCard } from "@/components/ui/disclosure-card"
import {
  BuildNavigation,
  BuildPageHeader,
} from "@/components/build/build-page-header"
import Spinner from "../../../../src/components/Spinner"
import { getRepoBadgeVariant } from "../../../../@/components/build/build-card"
import { Badge } from "../../../../@/components/ui/badge"
import { appCardBase } from "../../../../@/components/ui/card"
import {
  Repeat2,
  ExternalLink,
  Download,
  GitPullRequest,
  ListChecks,
} from "lucide-react"
import {
  fetchGitHubActionsJobs,
  getGitHubActionsRun,
  type GitHubActionsJob,
} from "src/builds/github-actions"
import { getPipelineFailureUrl } from "src/builds/pipeline-links"

type ReprocheckResult = {
  message?: string
  status_code?: string
  timestamp?: string
  result_url?: string
}

const PROBLEM_JOB_CONCLUSIONS = new Set([
  "failure",
  "timed_out",
  "cancelled",
  "action_required",
])

function getReprocheckResult(
  params: Record<string, unknown>,
): ReprocheckResult | null {
  const result = params.reprocheck_result

  if (!result || typeof result !== "object" || Array.isArray(result)) {
    return null
  }

  const reprocheckResult = result as Record<string, unknown>

  return {
    message:
      typeof reprocheckResult.message === "string"
        ? reprocheckResult.message
        : undefined,
    status_code:
      typeof reprocheckResult.status_code === "string"
        ? reprocheckResult.status_code
        : undefined,
    timestamp:
      typeof reprocheckResult.timestamp === "string"
        ? reprocheckResult.timestamp
        : undefined,
    result_url:
      typeof reprocheckResult.result_url === "string"
        ? reprocheckResult.result_url
        : undefined,
  }
}

function describeReprocheck(code?: string) {
  switch (code) {
    case "0":
      return { label: "Reproducible" }
    case "42":
      return {
        label: "Unreproducible",
        failed: true,
        hasDiff: true,
        explanation:
          "The rebuilt app differs from the published app. Review the diffoscope output to see which files changed.",
      }
    case "1":
      return {
        label: "Failed to rebuild",
        failed: true,
        explanation:
          "The app could not be rebuilt. Check the workflow logs for the cause.",
      }
    default:
      return {
        label: "Unknown",
        explanation: "No conclusive reproducibility result is available.",
      }
  }
}

function formatTimestamp(timestamp: string) {
  const date = new Date(timestamp)

  if (Number.isNaN(date.getTime())) {
    return timestamp
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

function formatDuration(start?: string | null, end?: string | null) {
  if (!start || !end) {
    return null
  }

  const startDate = new Date(start)
  const endDate = new Date(end)

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return null
  }

  return formatDistanceStrict(startDate, endDate)
}

function getStringParam(params: Record<string, unknown>, key: string) {
  const value = params[key]
  return typeof value === "string" ? value : null
}

async function fetchBuildJobs(logUrl: string): Promise<GitHubActionsJob[]> {
  const run = getGitHubActionsRun(logUrl)

  if (!run) {
    throw new Error("Invalid GitHub Actions URL")
  }

  return fetchGitHubActionsJobs(run)
}

function getProblemJobs(jobs: GitHubActionsJob[]) {
  return jobs
    .filter((job) =>
      job.conclusion ? PROBLEM_JOB_CONCLUSIONS.has(job.conclusion) : false,
    )
    .sort((a, b) => {
      if (a.conclusion === "failure" && b.conclusion !== "failure") {
        return -1
      }

      if (a.conclusion !== "failure" && b.conclusion === "failure") {
        return 1
      }

      return a.name.localeCompare(b.name)
    })
}

function getProblemStep(job: GitHubActionsJob) {
  return job.steps?.find((step) =>
    step.conclusion ? PROBLEM_JOB_CONCLUSIONS.has(step.conclusion) : false,
  )
}

interface Props {
  pipelineId: string
}

export default function BuildDetailClient({ pipelineId }: Props) {
  const query = useGetPipelineApiPipelinesPipelineIdGet(pipelineId)
  const pipeline = query.data?.data
  const params = pipeline?.params ?? {}
  const reprocheckResult = pipeline ? getReprocheckResult(params) : null
  const shouldFetchGitHubJobs = Boolean(
    pipeline &&
    (pipeline.status === "failed" || pipeline.status === "cancelled") &&
    !reprocheckResult &&
    pipeline.log_url,
  )
  const githubJobsQuery = useQuery({
    queryKey: ["build-jobs", pipeline?.log_url],
    queryFn: () => {
      if (!pipeline?.log_url) {
        throw new Error("Missing build log URL")
      }

      return fetchBuildJobs(pipeline.log_url)
    },
    enabled: shouldFetchGitHubJobs,
    staleTime: 5 * 60 * 1000,
  })

  if (query.isLoading) {
    return (
      <div className="container mx-auto py-8 px-4">
        <Spinner size="m" />
      </div>
    )
  }

  if (!pipeline) {
    return (
      <div className="build-page">
        <BuildNavigation />
        <section
          className={`${appCardBase} flex flex-wrap items-center justify-between gap-4 p-5`}
        >
          <div role="alert" className="min-w-0 space-y-1">
            <h1 className="font-semibold text-error-text">
              Could not load build details
            </h1>
            <p className="text-sm break-words text-muted-foreground">
              {query.error?.message || "Unknown error"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => query.refetch()} disabled={query.isFetching}>
              Retry
            </Button>
            <Button variant="secondary" render={<Link href="/builds" />}>
              <ArrowLeftIcon
                aria-hidden="true"
                data-icon="inline-start"
                className="rtl:rotate-180"
              />
              Back to Dashboard
            </Button>
          </div>
        </section>
      </div>
    )
  }

  const {
    app_id,
    status,
    repo,
    triggered_by,
    build_id,
    commit_job_id,
    publish_job_id,
    update_repo_job_id,
    repro_pipeline_id,
    log_url,
    total_cost,
  } = pipeline
  const buildPipelineId =
    typeof params.build_pipeline_id === "string"
      ? params.build_pipeline_id
      : null
  const sourceRepo = getStringParam(params, "repo")
  const prNumber = getStringParam(params, "pr_number")
  const sha = getStringParam(params, "sha")
  const targetBranch = getStringParam(params, "pr_target_branch")
  const action = getStringParam(params, "action")
  const buildType = getStringParam(params, "build_type")
  const sourceRepoParts = sourceRepo?.split("/")
  const sourceRepoUrl =
    sourceRepoParts?.length === 2
      ? `https://github.com/${sourceRepoParts[0]}/${sourceRepoParts[1]}`
      : null
  const prUrl =
    sourceRepoUrl && prNumber ? `${sourceRepoUrl}/pull/${prNumber}` : null
  const commitUrl =
    sourceRepoUrl && sha ? `${sourceRepoUrl}/commit/${sha}` : null
  const problemJobs = githubJobsQuery.data
    ? getProblemJobs(githubJobsQuery.data)
    : []
  const primaryProblemJob = problemJobs[0]
  const primaryProblemStep = primaryProblemJob
    ? getProblemStep(primaryProblemJob)
    : null
  const failureUrl = getPipelineFailureUrl(pipeline)

  const reproStatus = describeReprocheck(reprocheckResult?.status_code)
  const jobLinks = [
    {
      label: "Build logs",
      href:
        status === "failed" && failureUrl && failureUrl !== log_url
          ? log_url
          : null,
    },
    ...[
      { label: "Commit job", id: commit_job_id },
      { label: "Publish job", id: publish_job_id },
      { label: "Update-repo job", id: update_repo_job_id },
    ]
      .filter((job) => job.id != null)
      .map((job) => ({
        label: job.label,
        href: `https://hub.flathub.org/status/${job.id}`,
      })),
  ].filter((link) => link.href)
  const relatedEntries = jobLinks.map((link) => (
    <a
      key={link.label}
      href={link.href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary hover:underline"
    >
      {link.label}
    </a>
  ))
  if (repro_pipeline_id) {
    relatedEntries.push(
      <Link
        key="reprocheck"
        href={`/builds/${repro_pipeline_id}`}
        className="text-primary hover:underline"
      >
        Reprocheck pipeline
      </Link>,
    )
  }
  if (build_id != null) {
    relatedEntries.push(
      <span key="build-id" className="text-muted-foreground">
        Build ID {build_id}
      </span>,
    )
  }

  return (
    <div className="build-page">
      <BuildNavigation
        pages={[
          { name: "Builds", href: "/builds", current: false },
          { name: app_id, href: `/builds/apps/${app_id}`, current: false },
          {
            name: `Build ${build_id ?? pipelineId}`,
            href: `/builds/${pipelineId}`,
            current: true,
          },
        ]}
      />
      <BuildPageHeader
        title={
          <Link
            href={`/builds/apps/${app_id}`}
            className="text-foreground hover:underline"
          >
            {app_id}
          </Link>
        }
        technical
        description={
          <span className="font-mono text-sm">
            Build {build_id ?? pipelineId}
          </span>
        }
        actions={
          ((status === "failed" && failureUrl) || log_url) && (
            <Button
              render={
                <a
                  href={
                    status === "failed" && failureUrl ? failureUrl : log_url!
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {status === "failed" && failureUrl
                    ? "View failed job"
                    : "Build logs"}
                  <ExternalLink data-icon="inline-end" />
                </a>
              }
            />
          )
        }
      />
      {query.isRefetchError && (
        <BuildRequestNotice
          isFetching={query.isFetching}
          onRetry={() => query.refetch()}
        >
          Refresh failed; showing cached build details.
        </BuildRequestNotice>
      )}
      <section
        className={`${appCardBase} flex flex-col gap-5 p-5 sm:p-6`}
        aria-label="Build summary"
      >
        <BuildStatus pipelineSummary={pipeline} />
        <dl className="build-metadata">
          {repo && (
            <div>
              <dt>Repository</dt>
              <dd>
                <Badge variant={getRepoBadgeVariant(repo)}>
                  {repo.toUpperCase()}
                </Badge>
              </dd>
            </div>
          )}
          <div>
            <dt>Triggered by</dt>
            <dd>{triggered_by === "manual" ? "Manual" : "Webhook"}</dd>
          </div>
          <div>
            <dt>Duration</dt>
            <dd className="font-mono">{buildDuration(pipeline)}</dd>
          </div>
          {pipeline.started_at && (
            <div>
              <dt>Started</dt>
              <dd title={new UTCDate(pipeline.started_at).toISOString()}>
                {formatDistanceToNow(new UTCDate(pipeline.started_at), {
                  addSuffix: true,
                })}
              </dd>
            </div>
          )}
          {pipeline.finished_at && (
            <div>
              <dt>Finished</dt>
              <dd title={new UTCDate(pipeline.finished_at).toISOString()}>
                {formatDistanceToNow(new UTCDate(pipeline.finished_at), {
                  addSuffix: true,
                })}
              </dd>
            </div>
          )}
          {pipeline.published_at && (
            <div>
              <dt>Published</dt>
              <dd title={new UTCDate(pipeline.published_at).toISOString()}>
                {formatDistanceToNow(new UTCDate(pipeline.published_at), {
                  addSuffix: true,
                })}
              </dd>
            </div>
          )}
          {total_cost !== undefined && total_cost !== null && (
            <div>
              <dt>Cost</dt>
              <dd>${total_cost.toFixed(4)}</dd>
            </div>
          )}
        </dl>
      </section>
      {reprocheckResult && (
        <section
          aria-labelledby="reproducibility-heading"
          className={`${appCardBase} flex flex-col gap-5 p-5 sm:p-6`}
        >
          <h2
            id="reproducibility-heading"
            className="flex items-center gap-3 font-semibold"
          >
            <Repeat2
              aria-hidden="true"
              className="size-5 text-muted-foreground"
            />
            Reproducibility
          </h2>
          <div>
            <p
              className={`text-lg font-semibold ${reproStatus.failed ? "text-error-text" : ""}`}
            >
              {reproStatus.label}
              {reprocheckResult.message && `: ${reprocheckResult.message}`}
            </p>
            {reproStatus.explanation && (
              <p className="mt-2 text-sm text-muted-foreground">
                {reproStatus.explanation}
              </p>
            )}
          </div>

          {(reprocheckResult.status_code ||
            reprocheckResult.timestamp ||
            buildPipelineId) && (
            <dl className="build-metadata lg:grid-cols-3 wrap-anywhere">
              {reprocheckResult.status_code && (
                <div>
                  <dt>Status code</dt>
                  <dd>{reprocheckResult.status_code}</dd>
                </div>
              )}
              {reprocheckResult.timestamp && (
                <div>
                  <dt>Checked at</dt>
                  <dd>{formatTimestamp(reprocheckResult.timestamp)}</dd>
                </div>
              )}
              {buildPipelineId && (
                <div>
                  <dt>Original build</dt>
                  <dd>
                    <Link
                      href={`/builds/${buildPipelineId}`}
                      className="text-primary hover:underline"
                    >
                      {buildPipelineId}
                    </Link>
                  </dd>
                </div>
              )}
            </dl>
          )}

          {reprocheckResult.result_url && (
            <div className="flex flex-wrap gap-3">
              {reproStatus.hasDiff && (
                <Button
                  render={
                    <a
                      href={`https://builds.flathub.org/diffoscope/${pipelineId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="gap-2"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Open Diffoscope
                    </a>
                  }
                />
              )}
              <Button
                variant="secondary"
                render={
                  <a
                    href={reprocheckResult.result_url}
                    target="_blank"
                    rel="noreferrer"
                    className="gap-2"
                  >
                    <Download className="h-4 w-4" />
                    Download Result
                  </a>
                }
              />
            </div>
          )}
        </section>
      )}

      {shouldFetchGitHubJobs && (
        <section
          aria-labelledby="github-actions-heading"
          className={`${appCardBase} flex flex-col gap-5 p-5 sm:p-6 wrap-anywhere`}
        >
          <h2
            id="github-actions-heading"
            className="flex items-center gap-3 font-semibold"
          >
            <ListChecks
              aria-hidden="true"
              className="size-5 text-muted-foreground"
            />
            GitHub Actions Failure
          </h2>
          {githubJobsQuery.isLoading && (
            <p className="text-sm text-muted-foreground">
              Loading GitHub Actions job details...
            </p>
          )}

          {githubJobsQuery.isError && (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-error-text">
                Could not load GitHub Actions job details.
              </p>
              <p className="text-sm text-muted-foreground">
                {githubJobsQuery.isRefetchError
                  ? "Showing the last job details."
                  : "Open the build logs to inspect the failed workflow run."}
              </p>
              <Button
                variant="secondary"
                disabled={githubJobsQuery.isFetching}
                onClick={() => githubJobsQuery.refetch()}
              >
                Retry
              </Button>
            </div>
          )}

          {githubJobsQuery.data && problemJobs.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No failed jobs were reported by GitHub Actions. Open the build
              logs for the full workflow details.
            </p>
          )}

          {primaryProblemJob && (
            <div className="space-y-2">
              <p className="text-lg leading-snug font-semibold text-error-text">
                {primaryProblemJob.conclusion === "failure"
                  ? "Build failed"
                  : "Build stopped"}{" "}
                in {primaryProblemJob.name}
                {primaryProblemStep ? ` during ${primaryProblemStep.name}` : ""}
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                GitHub Actions reports the failed job and step, but not the
                final log lines. Open the failed job for the detailed build
                output.
              </p>
            </div>
          )}

          {problemJobs.length > 0 && (
            <div className="space-y-3">
              {problemJobs.map((job) => {
                const problemStep = getProblemStep(job)
                const jobDuration = formatDuration(
                  job.started_at,
                  job.completed_at,
                )
                const stepDuration = formatDuration(
                  problemStep?.started_at,
                  problemStep?.completed_at,
                )

                return (
                  <div
                    key={job.id}
                    className="rounded-lg bg-flathub-gainsborow/40 p-4 dark:bg-flathub-dark-gunmetal"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-baseline gap-3">
                          <p className="leading-none font-semibold">
                            {job.name}
                          </p>
                          <Badge
                            variant={
                              job.conclusion === "failure"
                                ? "destructive"
                                : "static"
                            }
                            className="-translate-y-px"
                          >
                            {job.conclusion}
                          </Badge>
                        </div>
                        {problemStep && (
                          <p className="text-sm leading-relaxed text-muted-foreground">
                            Failed step: {problemStep.name}
                            {stepDuration ? ` (${stepDuration})` : ""}
                          </p>
                        )}
                        {jobDuration && (
                          <p className="text-xs text-muted-foreground">
                            Job duration: {jobDuration}
                          </p>
                        )}
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        render={
                          <a
                            href={job.html_url}
                            target="_blank"
                            rel="noreferrer"
                            className="gap-2"
                          >
                            <ExternalLink className="h-4 w-4" />
                            Open Job
                          </a>
                        }
                        className="w-fit shrink-0"
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}

      {(sourceRepo ||
        prNumber ||
        sha ||
        targetBranch ||
        action ||
        buildType) && (
        <section
          aria-labelledby="build-source-heading"
          className={`${appCardBase} flex flex-col gap-5 p-5 sm:p-6`}
        >
          <h2
            id="build-source-heading"
            className="flex items-center gap-3 font-semibold"
          >
            <GitPullRequest
              aria-hidden="true"
              className="size-5 text-muted-foreground"
            />
            Build source
          </h2>
          <dl className="build-metadata lg:grid-cols-3 wrap-anywhere">
            {sourceRepo && (
              <div>
                <dt>Repository</dt>
                <dd>
                  {sourceRepoUrl ? (
                    <a
                      href={sourceRepoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline"
                    >
                      {sourceRepo}
                    </a>
                  ) : (
                    sourceRepo
                  )}
                </dd>
              </div>
            )}
            {prNumber && (
              <div>
                <dt>Pull request</dt>
                <dd>
                  {prUrl ? (
                    <a
                      href={prUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline"
                    >
                      PR #{prNumber}
                    </a>
                  ) : (
                    `#${prNumber}`
                  )}
                </dd>
              </div>
            )}
            {sha && (
              <div>
                <dt>Commit</dt>
                <dd className="font-mono">
                  {commitUrl ? (
                    <a
                      href={commitUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline"
                    >
                      {sha.slice(0, 12)}
                    </a>
                  ) : (
                    sha.slice(0, 12)
                  )}
                </dd>
              </div>
            )}
            {targetBranch && (
              <div>
                <dt>Target branch</dt>
                <dd>{targetBranch}</dd>
              </div>
            )}
            {buildType && (
              <div>
                <dt>Build type</dt>
                <dd>{buildType}</dd>
              </div>
            )}
            {action && (
              <div>
                <dt>Trigger action</dt>
                <dd>{action}</dd>
              </div>
            )}
          </dl>
        </section>
      )}

      {relatedEntries.length > 0 && (
        <DisclosureCard
          title="Related jobs and logs"
          count={relatedEntries.length.toLocaleString("en")}
        >
          <div className="flex flex-col gap-2 px-5 pb-5 text-sm">
            {relatedEntries}
          </div>
        </DisclosureCard>
      )}
      {params && (
        <DisclosureCard
          title="Build parameters"
          count={Object.keys(params).length.toLocaleString("en")}
        >
          <pre className="mx-5 mb-5 max-h-80 overflow-auto rounded-lg bg-flathub-gainsborow/40 p-4 font-mono text-sm dark:bg-flathub-dark-gunmetal">
            {JSON.stringify(params, null, 2)}
          </pre>
        </DisclosureCard>
      )}
    </div>
  )
}
