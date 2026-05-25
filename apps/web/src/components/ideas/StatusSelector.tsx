import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { IDEA_STATUS_OPTIONS, type IdeaStatus } from '@/constants/ideaStatus';

interface StatusSelectorProps {
  status: IdeaStatus;
  onStatusChange: (status: IdeaStatus) => void;
  disabled?: boolean;
}

export function StatusSelector({ status, onStatusChange, disabled }: StatusSelectorProps) {
  return (
    <Select value={status} onValueChange={onStatusChange} disabled={disabled}>
      <SelectTrigger className="w-[140px] h-7 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {IDEA_STATUS_OPTIONS.map(option => (
          <SelectItem key={option.value} value={option.value} className="text-xs">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
