import {
  Tabs as TabGroup,
  TabsList,
  TabsContent,
  TabsTrigger,
} from "@/components/ui/tabs"
import { FunctionComponent, type JSX } from "react"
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
    <div className={appCardBase}>
      <TabGroup>
        <LayoutGroup
          id={tabsIdentifier + "-" + tabs.map((tab) => tab.name).join("-")}
        >
          <TabsList variant="underline">
            {tabs.map((tab, index) => (
              <TabsTrigger
                key={index}
                value={String(index)}
                variant="underline"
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
                        className="absolute -bottom-px inset-x-0 h-0.5 bg-primary"
                      />
                    )}
                  </>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </LayoutGroup>
        <div>
          {tabs.map((tab, index) => (
            <TabsContent key={index} value={String(index)} className="mt-0">
              <div className={tab.replacePadding ?? "p-4"}>{tab.content}</div>
            </TabsContent>
          ))}
        </div>
      </TabGroup>
    </div>
  )
}

export default Tabs
