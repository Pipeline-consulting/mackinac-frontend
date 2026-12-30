
import React from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useNewUI } from "@/hooks/useNewUI";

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
  const { enabled: newUI } = useNewUI();
  return (
    <Tabs defaultValue={defaultValue || tabs[0]?.value} onValueChange={onValueChange} className={`h-full flex flex-col min-w-0 ${className}`}>
      <div className={newUI ? "border-b border-border px-6 py-2" : "border-b"}>
        <TabsList className={newUI ? "inline-flex h-9 w-auto justify-start gap-1 rounded-[10px] bg-muted p-1" : "flex w-full justify-start space-x-8 px-4 h-16 bg-transparent"}>
          {tabs.map((tab) => (
            <TabsTrigger 
              key={tab.value}
              value={tab.value} 
              className={newUI
                ? "h-7 rounded-[8px] px-3 text-sm text-muted-foreground transition-colors hover:text-foreground data-[state=active]:bg-card data-[state=active]:font-medium data-[state=active]:text-foreground data-[state=active]:shadow-sm"
                : "px-2 py-6 data-[state=active]:shadow-none relative h-16 data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-shakespeare-500 rounded-none text-mine-shaft-500 hover:text-mine-shaft-800 hover:bg-mine-shaft-50 transition-all duration-200"}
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
