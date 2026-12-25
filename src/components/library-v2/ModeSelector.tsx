import { useNewUI } from "@/hooks/useNewUI";

export type LibraryMode = 'recent' | 'mac' | 'mcl';

interface ModeSelectorProps {
  selectedMode: LibraryMode;
  onChange: (mode: LibraryMode) => void;
}

const tabs: { value: LibraryMode; label: string; shortLabel?: string }[] = [
  { value: 'recent', label: 'Recently Viewed', shortLabel: 'Recent' },
  { value: 'mac', label: 'Admin Code' },
  { value: 'mcl', label: 'Compiled Laws', shortLabel: 'Compiled' },
];

export function ModeSelector({ selectedMode, onChange }: ModeSelectorProps) {
  const { enabled: newUI } = useNewUI();
  return (
    <div className={newUI ? "inline-flex h-10 items-center rounded-[10px] bg-muted p-1" : "flex gap-6"}>
      {tabs.map(tab => (
        <button
          key={tab.value}
          onClick={() => onChange(tab.value)}
          aria-pressed={selectedMode === tab.value}
          className={
            newUI
              ? `h-8 rounded-[8px] px-3 text-sm font-medium transition-colors ${
                  selectedMode === tab.value
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`
              : `pb-3 text-sm font-medium border-b-2 transition-colors ${
                  selectedMode === tab.value
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`
          }
        >
          <span className="sm:hidden">{tab.shortLabel || tab.label}</span>
          <span className="hidden sm:inline">{tab.label}</span>
        </button>
      ))}
    </div>
  );
}
