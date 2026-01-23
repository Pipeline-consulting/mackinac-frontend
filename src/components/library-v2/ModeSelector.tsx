import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Clock, FileText, Scale } from "lucide-react";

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
      <TabsList className="h-12 bg-transparent border-b-0 w-auto p-0 rounded-none">
        <TabsTrigger 
          value="recent"
          className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-shakespeare-500 rounded-none px-4 py-3 h-12 gap-2"
        >
          <Clock className="h-4 w-4" />
          Recently Viewed
        </TabsTrigger>
        <TabsTrigger 
          value="mac"
          className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-shakespeare-500 rounded-none px-4 py-3 h-12 gap-2"
        >
          <FileText className="h-4 w-4" />
          Admin Code
        </TabsTrigger>
        <TabsTrigger 
          value="mcl"
          className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-shakespeare-500 rounded-none px-4 py-3 h-12 gap-2"
        >
          <Scale className="h-4 w-4" />
          Compiled Laws
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
