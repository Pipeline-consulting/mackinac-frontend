interface ModeSelectorProps {
  selectedMode: 'combined' | 'mac' | 'mcl';
  onChange: (mode: 'combined' | 'mac' | 'mcl') => void;
}

export function ModeSelector({ selectedMode, onChange }: ModeSelectorProps) {
  return (
    <div className="flex flex-wrap gap-4 mb-6">
      <label className="flex items-center gap-2 cursor-pointer">
        <input 
          type="radio" 
          name="mode" 
          value="combined" 
          checked={selectedMode === 'combined'}
          onChange={() => onChange('combined')}
          className="text-primary cursor-pointer"
        />
        <span className="text-sm font-medium">Search Both Code & Law</span>
      </label>
      <label className="flex items-center gap-2 cursor-pointer">
        <input 
          type="radio" 
          name="mode" 
          value="mac" 
          checked={selectedMode === 'mac'}
          onChange={() => onChange('mac')}
          className="text-primary cursor-pointer"
        />
        <span className="text-sm font-medium">Michigan Administrative Code</span>
      </label>
      <label className="flex items-center gap-2 cursor-pointer">
        <input 
          type="radio" 
          name="mode" 
          value="mcl" 
          checked={selectedMode === 'mcl'}
          onChange={() => onChange('mcl')}
          className="text-primary cursor-pointer"
        />
        <span className="text-sm font-medium">Michigan Compiled Laws</span>
      </label>
    </div>
  );
}
