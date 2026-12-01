import type { GetUserinfoAuthUserinfoGet200 } from "src/codegen/model/getUserinfoAuthUserinfoGet200"
import { Permission } from "src/codegen/model/permission"
import {
  ClipboardDocumentCheckIcon,
  RectangleStackIcon,
  KeyIcon,
} from "@heroicons/react/24/outline"

const listingTranslationPermissions: Permission[] = [
  Permission["manage-apps"],
  Permission.moderation,
  Permission["quality-moderation"],
]

export function hasAnyPermission(
  user: GetUserinfoAuthUserinfoGet200 | undefined,
  permissions: Permission[],
) {
  return permissions.some((permission) =>
    user?.permissions?.includes(permission),
  )
}

export function canTranslateListings(
  user: GetUserinfoAuthUserinfoGet200 | undefined,
) {
  return hasAnyPermission(user, listingTranslationPermissions)
}

export const navigationGroups = [
  {
    name: "Review",
    icon: ClipboardDocumentCheckIcon,
    items: [
      {
        name: "Moderation",
        href: "/admin/moderation",
        permissions: [Permission.moderation],
      },
      {
        name: "Permission reviews",
        href: "/admin/moderation/permissions",
        permissions: [Permission.moderation],
      },
      {
        name: "Permission rules",
        href: "/admin/moderation/permission-rules",
        permissions: [Permission.moderation],
      },
      {
        name: "Maintenance Radar",
        href: "/admin/maintenance",
        permissions: [Permission.moderation],
      },
      {
        name: "Permission statistics",
        href: "/admin/permission-statistics",
        permissions: [Permission.moderation],
      },
    ],
  },
  {
    name: "Curation",
    icon: RectangleStackIcon,
    items: [
      {
        name: "Quality moderation",
        href: "/admin/quality-moderation",
        permissions: [Permission["quality-moderation"]],
      },
      {
        name: "App picks",
        href: "/admin/app-picks",
        permissions: [Permission["quality-moderation"]],
      },
      {
        name: "Homepage selections",
        href: "/admin/homepage-selections",
        permissions: [Permission["quality-moderation"]],
      },
      {
        name: "App translations",
        href: "/app-translations",
        permissions: listingTranslationPermissions,
      },
    ],
  },
  {
    name: "People & access",
    icon: KeyIcon,
    items: [
      {
        name: "Users",
        href: "/admin/users",
        permissions: [Permission["view-users"]],
      },
      {
        name: "Roles",
        href: "/admin/roles",
        permissions: [Permission["view-users"]],
      },
      {
        name: "Direct uploads",
        href: "/admin/direct-uploads",
        permissions: [Permission["modify-users"]],
      },
      {
        name: "OIDC clients",
        href: "/admin/oidc-clients",
        permissions: [Permission["manage-oidc-clients"]],
      },
    ],
  },
]

export const hasAdminDestination = (
  user: GetUserinfoAuthUserinfoGet200 | undefined,
  prefix = "/",
) =>
  navigationGroups.some((group) =>
    group.items.some(
      (item) =>
        item.href.startsWith(prefix) &&
        hasAnyPermission(user, item.permissions),
    ),
  )
