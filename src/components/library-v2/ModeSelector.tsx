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
      className="w-full max-w-[420px]"
    >
      <TabsList className="grid w-full grid-cols-3 h-auto p-1 gap-1 rounded-md bg-muted/70">
        <TabsTrigger 
          value="recent"
          className="h-10 px-2 text-xs sm:text-sm leading-tight text-center whitespace-normal data-[state=active]:text-foreground data-[state=active]:bg-background data-[state=active]:shadow-sm"
        >
          <span className="sm:hidden">Recent</span>
          <span className="hidden sm:inline">Recently Viewed</span>
        </TabsTrigger>
        <TabsTrigger 
          value="mac"
          className="h-10 px-2 text-xs sm:text-sm leading-tight text-center whitespace-normal data-[state=active]:text-foreground data-[state=active]:bg-background data-[state=active]:shadow-sm"
        >
          Admin Code
        </TabsTrigger>
        <TabsTrigger 
          value="mcl"
          className="h-10 px-2 text-xs sm:text-sm leading-tight text-center whitespace-normal data-[state=active]:text-foreground data-[state=active]:bg-background data-[state=active]:shadow-sm"
        >
          <span className="sm:hidden">Compiled</span>
          <span className="hidden sm:inline">Compiled Laws</span>
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
