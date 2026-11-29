import type { GetUserinfoAuthUserinfoGet200 } from "src/codegen/model/getUserinfoAuthUserinfoGet200"
import { Permission } from "src/codegen/model/permission"
import {
  ClipboardDocumentCheckIcon,
  RectangleStackIcon,
  KeyIcon,
} from "@heroicons/react/24/outline"

export const navigationGroups = [
  {
    name: "Review",
    icon: ClipboardDocumentCheckIcon,
    items: [
      {
        name: "Moderation",
        href: "/admin/moderation",
        permission: Permission.moderation,
      },
      {
        name: "Permission reviews",
        href: "/admin/moderation/permissions",
        permission: Permission.moderation,
      },
      {
        name: "Permission rules",
        href: "/admin/moderation/permission-rules",
        permission: Permission.moderation,
      },
      {
        name: "Maintenance Radar",
        href: "/admin/maintenance",
        permission: Permission.moderation,
      },
      {
        name: "Permission statistics",
        href: "/admin/permission-statistics",
        permission: Permission.moderation,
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
        permission: Permission["quality-moderation"],
      },
      {
        name: "App picks",
        href: "/admin/app-picks",
        permission: Permission["quality-moderation"],
      },
      {
        name: "Homepage selections",
        href: "/admin/homepage-selections",
        permission: Permission["quality-moderation"],
      },
      {
        name: "App translations",
        href: "/app-translations",
        permission: Permission["manage-apps"],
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
        permission: Permission["view-users"],
      },
      {
        name: "Roles",
        href: "/admin/roles",
        permission: Permission["view-users"],
      },
      {
        name: "Direct uploads",
        href: "/admin/direct-uploads",
        permission: Permission["modify-users"],
      },
      {
        name: "OIDC clients",
        href: "/admin/oidc-clients",
        permission: Permission["manage-oidc-clients"],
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
        user?.permissions?.includes(item.permission),
    ),
  )
