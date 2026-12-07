import { FunctionComponent, useState } from "react"

import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import Modal from "../Modal"
import InstallButton from "./InstallButton"
import { AddonAppstream } from "src/codegen"

interface Props {
  addons: Pick<AddonAppstream, "id" | "name" | "summary">[]
}

const AddonRow: FunctionComponent<{
  addon: Pick<AddonAppstream, "id" | "name" | "summary">
}> = ({ addon }) => {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
      <div className="[overflow-wrap:anywhere]">
        <h3 className="font-semibold">{addon.name}</h3>
        <span className="block text-sm leading-5 text-flathub-granite-gray dark:text-flathub-spanish-gray">
          {addon.summary}
        </span>
      </div>
      <InstallButton appId={addon.id} type="addon" />
    </div>
  )
}

const Addons: FunctionComponent<Props> = ({ addons }) => {
  const t = useTranslations()

  const [isModalOpen, setIsModalOpen] = useState(false)

  return (
    <>
      {addons && addons.length > 0 && (
        <>
          <div className="flex flex-col divide-y divide-flathub-gainsborow dark:divide-flathub-granite-gray">
            {addons.slice(0, 5).map((addon) => (
              <AddonRow key={addon.id} addon={addon} />
            ))}
          </div>
          {addons.length > 5 && (
            <div className="flex justify-center p-4">
              <Button
                variant="secondary"
                size="lg"
                aria-haspopup="dialog"
                onClick={() => setIsModalOpen(true)}
              >
                {t("view-all-add-ons")}
              </Button>
            </div>
          )}
        </>
      )}
      <Modal
        shown={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={t("add-ons")}
      >
        <ul className="max-h-[70vh] divide-y divide-flathub-gainsborow overflow-y-auto dark:divide-flathub-granite-gray">
          {addons.map((addon) => (
            <li key={addon.id} className="[&>div]:px-0">
              <AddonRow addon={addon} />
            </li>
          ))}
        </ul>
      </Modal>
    </>
  )
}

export default Addons
