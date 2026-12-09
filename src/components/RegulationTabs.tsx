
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
  onValueChange?: (value: string) => void;
}

export function RegulationTabs({ tabs, defaultValue, className = "", onValueChange }: RegulationTabsProps) {
  return (
    <Tabs defaultValue={defaultValue || tabs[0]?.value} onValueChange={onValueChange} className={`h-full flex flex-col min-w-0 ${className}`}>
      <div className="border-b border-border px-6 py-2">
        <TabsList className="inline-flex h-9 w-auto justify-start gap-1 rounded-[10px] bg-muted p-1">
          {tabs.map((tab) => (
            <TabsTrigger 
              key={tab.value}
              value={tab.value} 
              className="h-7 rounded-[8px] px-3 text-sm text-muted-foreground transition-colors hover:text-foreground data-[state=active]:bg-card data-[state=active]:font-medium data-[state=active]:text-foreground data-[state=active]:shadow-sm"
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      
      <div className="flex-1 min-w-0 overflow-auto overflow-x-hidden">
        {tabs.map((tab) => (
          <TabsContent 
            key={tab.value}
            value={tab.value} 
            className="p-3 space-y-4 h-full m-0 min-w-0"
          >
            {tab.content}
          </TabsContent>
        ))}
      </div>
    </Tabs>
  );
}
