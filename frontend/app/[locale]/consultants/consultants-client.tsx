"use client"

import { proseContent } from "src/components/page-styles"
import { useTranslations } from "next-intl"
import type { JSX } from "react"

const ConsultantsClient = (): JSX.Element => {
  const t = useTranslations()

  return (
    <div
      className={`${proseContent} prose mt-12 max-w-full text-justify dark:prose-invert`}
    >
      <h1>Consultants and Contractors</h1>

      <p>
        Developers who are interested in publishing their app on Flathub may
        want some technical assistance with the process of preparing and
        submitting their app to Flathub. Below, we have some companies and
        individuals that offer consulting services for preparing a Flatpak build
        of an app and submitting it to Flathub. Typically, they would support
        the submission of an app which already has a working Linux version.
      </p>

      <p>
        All companies and individuals listed below are familiar to the Flathub
        team, have successfully submitted at least one app to Flathub, and
        actively maintain at least one app on Flathub. Beyond this,{" "}
        <strong>the Flathub team has done no checks on them</strong>. Please
        contact them directly if you would like to know more about the services
        that they provide.
      </p>

      <h2>Hari Rana</h2>

      <p>
        Hari Rana is a Flatpak, GNOME and Fedora contributor, the co-maintainer
        of{" "}
        <a target="_blank" rel="noreferrer" href="https://usebottles.com/">
          Bottles
        </a>{" "}
        and{" "}
        <a
          target="_blank"
          rel="noreferrer"
          href="https://gitlab.com/TheEvilSkeleton/Upscaler"
        >
          Upscaler
        </a>{" "}
        and a member of{" "}
        <a target="_blank" rel="noreferrer" href="https://vanillaos.org/">
          Vanilla OS
        </a>
        , a Flatpak-centric distribution. He maintains a number of apps on
        Flathub, including three Chromium-based web browsers. See{" "}
        <a target="_blank" rel="noreferrer" href="https://tesk.page/">
          his website
        </a>{" "}
        for more details and contact information.
      </p>

      <h2>Hylke Bons</h2>

      <p>
        Hylke Bons is a product designer and maintainer of{" "}
        <a target="_blank" rel="noreferrer" href="https://sparkleshare.org/">
          SparkleShare
        </a>{" "}
        and{" "}
        <a
          target="_blank"
          rel="noreferrer"
          href="https://planetpeanut.studio/bobby"
        >
          Bobby
        </a>
        . Funded by community sponsors, he provides free design services such as
        application icon creation for Free and Open Source projects. See{" "}
        <a target="_blank" rel="noreferrer" href="https://planetpeanut.studio/">
          his website
        </a>{" "}
        for more details and contact information.
      </p>

      <h2>Mazhar Hussain</h2>

      <p>
        Mazhar Hussain is the primary author of{" "}
        <a
          target="_blank"
          rel="noreferrer"
          href="https://gdm-settings.github.io/"
        >
          Login Manager Settings
        </a>
        , a settings app for GNOME&apos;s login manager, which is published on
        Flathub. See{" "}
        <a
          target="_blank"
          rel="noreferrer"
          href="https://realmazharhussain.github.io/"
        >
          his website
        </a>{" "}
        for more details and contact information.
      </p>
    </div>
  )
}

export default ConsultantsClient
