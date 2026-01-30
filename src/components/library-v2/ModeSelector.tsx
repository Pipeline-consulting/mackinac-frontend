import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type LibraryMode = 'recent' | 'mac' | 'mcl';

interface ModeSelectorProps {
  selectedMode: LibraryMode;
  onChange: (mode: LibraryMode) => void;
}

export function ModeSelector({ selectedMode, onChange }: ModeSelectorProps) {
  return (
    <Tabs 
      value={selectedMode} 
      onValueChange={(value) => onChange(value as LibraryMode)}
    >
      <TabsList className="h-10 bg-transparent border-b-0 w-auto p-0 rounded-none gap-0">
        <TabsTrigger 
          value="recent"
          className="border-b-2 border-border data-[state=active]:border-shakespeare-500 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-shakespeare-600 hover:bg-muted/50 rounded-none px-3 py-2 h-10 text-sm font-medium"
        >
          Recently Viewed
        </TabsTrigger>
        <TabsTrigger 
          value="mac"
          className="border-b-2 border-border data-[state=active]:border-shakespeare-500 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-shakespeare-600 hover:bg-muted/50 rounded-none px-3 py-2 h-10 text-sm font-medium"
        >
          Admin Code
        </TabsTrigger>
        <TabsTrigger 
          value="mcl"
          className="border-b-2 border-border data-[state=active]:border-shakespeare-500 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-shakespeare-600 hover:bg-muted/50 rounded-none px-3 py-2 h-10 text-sm font-medium"
        >
          Compiled Laws
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
