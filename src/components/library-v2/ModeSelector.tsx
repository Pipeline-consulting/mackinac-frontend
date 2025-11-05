import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface ModeSelectorProps {
  selectedMode: 'combined' | 'mac' | 'mcl';
  onChange: (mode: 'combined' | 'mac' | 'mcl') => void;
}

export function ModeSelector({ selectedMode, onChange }: ModeSelectorProps) {
  return (
    <Tabs 
      value={selectedMode} 
      onValueChange={(value) => onChange(value as 'combined' | 'mac' | 'mcl')}
    >
      <TabsList className="h-12 bg-transparent border-b-0 w-auto p-0 rounded-none">
        <TabsTrigger 
          value="combined"
          className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-shakespeare-500 rounded-none px-4 py-3 h-12"
        >
          All Sources
        </TabsTrigger>
        <TabsTrigger 
          value="mac"
          className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-shakespeare-500 rounded-none px-4 py-3 h-12"
        >
          Admin Code
        </TabsTrigger>
        <TabsTrigger 
          value="mcl"
          className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-shakespeare-500 rounded-none px-4 py-3 h-12"
        >
          Compiled Laws
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
