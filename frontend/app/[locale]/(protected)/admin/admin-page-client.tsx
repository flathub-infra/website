"use client"

import { pageContent } from "src/components/page-styles"
import AdminLayoutClient from "src/components/AdminLayoutClient"
import { hasAdminDestination } from "src/components/adminNavigation"

export default function AdminPageClient() {
  return (
    <AdminLayoutClient condition={hasAdminDestination}>
      <div className={pageContent}>
        <div className="space-y-8">
          <h1 className="mt-8 text-4xl font-extrabold">Admin Dashboard</h1>
          <p>
            Welcome to the admin dashboard. Select a section from the navigation
            to get started.
          </p>
        </div>
      </div>
    </AdminLayoutClient>
  )
}
