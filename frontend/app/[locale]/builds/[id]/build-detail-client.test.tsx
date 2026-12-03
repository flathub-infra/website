import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"
import BuildDetailClient from "./build-detail-client"

const getPipeline = vi.hoisted(() => vi.fn())
vi.mock("src/codegen-pipeline", () => ({
  useGetPipelineApiPipelinesPipelineIdGet: getPipeline,
}))
vi.mock("src/i18n/navigation", () => ({ Link: "a" }))
vi.mock("src/components/Breadcrumbs", () => ({ default: () => null }))

function renderBuild(client = new QueryClient()) {
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <BuildDetailClient pipelineId="example" />
    </QueryClientProvider>,
  )
}

it("keeps the cached build visible when refreshing fails", () => {
  getPipeline.mockReturnValue({
    isError: true,
    isRefetchError: true,
    data: { data: { app_id: "org.example.App", status: "published" } },
  })
  const html = renderBuild()
  expect(html).toContain("Refresh failed; showing cached build details.")
  expect(html).toContain("Retry")
  expect(html).toContain("org.example.App")
  expect(html).not.toContain("Could not load build details")
})

it("keeps an empty GitHub jobs result visible after a failed refresh", async () => {
  const logUrl = "https://github.com/flathub/org.example.App/actions/runs/42"
  const client = new QueryClient()
  const queryKey = ["build-jobs", logUrl]
  getPipeline.mockReturnValue({
    data: {
      data: { app_id: "org.example.App", status: "failed", log_url: logUrl },
    },
  })
  client.setQueryData(queryKey, [])
  await expect(
    client.fetchQuery({
      queryKey,
      queryFn: async () => {
        throw new Error("GitHub unavailable")
      },
      retry: false,
    }),
  ).rejects.toThrow("GitHub unavailable")
  const html = renderBuild(client)
  expect(html).toContain("Showing the last job details")
  expect(html).toContain("No failed jobs were reported")
})

it("shows related jobs only when there is an entry", () => {
  const pipeline = { app_id: "org.example.App", status: "pending" }
  getPipeline.mockReturnValue({ data: { data: pipeline } })
  expect(renderBuild()).not.toContain("Related jobs and logs")

  getPipeline.mockReturnValue({
    data: { data: { ...pipeline, commit_job_id: 0 } },
  })
  const html = renderBuild()
  expect(html).toContain("Related jobs and logs")
  expect(html).toContain('href="https://hub.flathub.org/status/0"')
})
