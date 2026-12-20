import type { Metadata } from "next"
import UnattendedPullRequestsClient from "./unattended-pull-requests-client"

export const metadata: Metadata = {
  title: "Unattended PRs",
  robots: { index: false },
}

export default function UnattendedPullRequestsPage() {
  return <UnattendedPullRequestsClient />
}
