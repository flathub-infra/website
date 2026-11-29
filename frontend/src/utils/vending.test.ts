import { expect, it } from "vitest"
import { computeAppShares, computeShares } from "./vending"

const config = {
  status: "ok" as const,
  fee_fixed_cost: 30,
  fee_cost_percent: 5,
  fee_prefer_percent: 10,
  platforms: {
    "org.gnome.Platform": {
      keep: 50,
      depends: "org.freedesktop.Platform",
      aliases: [],
    },
    "org.freedesktop.Platform": { keep: 100, aliases: [] },
  },
}
const app = {
  id: "org.example.App",
  bundle: {
    type: "flatpak",
    value: "org.example.App",
    runtime: "org.gnome.Platform/x86_64/49",
  },
}

it("previews rounded transaction rows for each platform and assigns the remaining cent to the app", () => {
  expect(
    computeAppShares(1007, computeShares(app, 50, config), config),
  ).toEqual([
    [app.id, 453],
    ["org.gnome.Platform", 227],
    ["org.freedesktop.Platform", 227],
    ["Flathub", 100],
  ])
})

it("omits zero platform shares at the upper end of the slider", () => {
  expect(computeShares(app, 100, config)).toEqual([[app.id, 100]])
})
