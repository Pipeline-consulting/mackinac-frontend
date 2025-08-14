import React from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

interface TabItem {
  value: string;
  label: string;
  content: React.ReactNode;
}

interface RegulationTabsProps {
  tabs: TabItem[];
  defaultValue?: string;
  className?: string;
}

export function RegulationTabs({ tabs, defaultValue, className = "" }: RegulationTabsProps) {
  return (
    <Tabs defaultValue={defaultValue || tabs[0]?.value} className={`h-full flex flex-col ${className}`}>
      <div className="border-b">
        <TabsList className="flex w-full justify-start space-x-8 px-4 h-12 bg-transparent">
          {tabs.map((tab) => (
            <TabsTrigger 
              key={tab.value}
              value={tab.value} 
              className="px-2 py-5 data-[state=active]:shadow-none relative h-12 data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-shakespeare-500 rounded-none text-mine-shaft-500 hover:text-mine-shaft-800 hover:bg-mine-shaft-50 transition-all duration-200"
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      
      <div className="flex-1 overflow-auto">
        {tabs.map((tab) => (
          <TabsContent 
            key={tab.value}
            value={tab.value} 
            className="px-6 pt-0 pb-8 space-y-4 h-full m-0"
          >
            {tab.content}
          </TabsContent>
        ))}
      </div>
    </Tabs>
  );
}