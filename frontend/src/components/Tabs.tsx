import {
  Tabs as TabGroup,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@ui-sdk/react/tabs"
import { FunctionComponent, type JSX } from "react"
import { clsx } from "clsx"
import Tag from "./application/Tag"
import { LayoutGroup, motion } from "framer-motion"
import { appCardBase } from "@/components/ui/card"

export interface Tab {
  name: string
  content: JSX.Element
  badge?: string | number
  replacePadding?: string
}

interface Props {
  tabs: Tab[]
  tabsIdentifier: string
}

const Tabs: FunctionComponent<Props> = ({ tabs, tabsIdentifier }) => {
  return (
    <TabGroup className={appCardBase} activation="automatic" loop>
      <LayoutGroup
        id={tabsIdentifier + "-" + tabs.map((tab) => tab.name).join("-")}
      >
        <TabsList className="flex flex-wrap gap-3 px-3">
          {tabs.map((tab, index) => (
            <TabsTab
              key={index}
              value={String(index)}
              className={clsx(
                "relative",
                "flex whitespace-nowrap px-1 py-4 text-sm font-medium transition",
                "focus:outline-hidden  focus-visible:outline-1 focus-visible:outline-flathub-celestial-blue",
              )}
            >
              {({ selected }) => (
                <>
                  {tab.name}
                  {!!tab.badge && (
                    <span className="ms-1">
                      <Tag text={tab.badge.toString()}></Tag>
                    </span>
                  )}
                  {selected && (
                    <motion.div
                      layoutId="tab-indicator"
                      className={clsx(
                        "absolute bottom-[-1px] start-0 end-0 h-1",
                        "bg-flathub-celestial-blue",
                        "z-10",
                      )}
                    />
                  )}
                </>
              )}
            </TabsTab>
          ))}
        </TabsList>
      </LayoutGroup>
      <div>
        {tabs.map((tab, index) => (
          <TabsPanel
            key={index}
            value={String(index)}
            className={clsx(
              tab.replacePadding ?? "p-4",
              "focus:outline-hidden focus-visible:outline-1 focus-visible:outline-flathub-celestial-blue",
            )}
          >
            {tab.content}
          </TabsPanel>
        ))}
      </div>
    </TabGroup>
  )
}

export default Tabs
