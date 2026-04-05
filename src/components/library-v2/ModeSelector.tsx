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
  return (
    <div className="flex gap-6">
      {tabs.map(tab => (
        <button
          key={tab.value}
          onClick={() => onChange(tab.value)}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
            selectedMode === tab.value
              ? 'border-primary text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <span className="sm:hidden">{tab.shortLabel || tab.label}</span>
          <span className="hidden sm:inline">{tab.label}</span>
        </button>
      ))}
    </div>
  );
}
