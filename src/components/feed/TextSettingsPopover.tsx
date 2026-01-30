import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Type, Minus, Plus } from "lucide-react";

interface TextSettingsPopoverProps {
  fontSize: number;
  fontFamily: string;
  lineHeight: number;
  onFontSizeChange: (size: number) => void;
  onFontFamilyChange: (family: string) => void;
  onLineHeightChange: (height: number) => void;
}

const FONT_OPTIONS = [
  { value: "Georgia, serif", label: "Georgia" },
  { value: "'Times New Roman', Times, serif", label: "Times New Roman" },
  { value: "Merriweather, Georgia, serif", label: "Merriweather" },
  { value: "system-ui, sans-serif", label: "System UI" },
  { value: "Inter, sans-serif", label: "Inter" },
];

const MIN_FONT_SIZE = 12;
const MAX_FONT_SIZE = 24;
const MIN_LINE_HEIGHT = 1.2;
const MAX_LINE_HEIGHT = 2.4;
const LINE_HEIGHT_STEP = 0.2;

export function TextSettingsPopover({
  fontSize,
  fontFamily,
  lineHeight,
  onFontSizeChange,
  onFontFamilyChange,
  onLineHeightChange,
}: TextSettingsPopoverProps) {
  const handleFontSizeDecrease = () => {
    if (fontSize > MIN_FONT_SIZE) {
      onFontSizeChange(fontSize - 1);
    }
  };

  const handleFontSizeIncrease = () => {
    if (fontSize < MAX_FONT_SIZE) {
      onFontSizeChange(fontSize + 1);
    }
  };

  const handleLineHeightDecrease = () => {
    const newValue = Math.round((lineHeight - LINE_HEIGHT_STEP) * 10) / 10;
    if (newValue >= MIN_LINE_HEIGHT) {
      onLineHeightChange(newValue);
    }
  };

  const handleLineHeightIncrease = () => {
    const newValue = Math.round((lineHeight + LINE_HEIGHT_STEP) * 10) / 10;
    if (newValue <= MAX_LINE_HEIGHT) {
      onLineHeightChange(newValue);
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-9 px-3 gap-1.5"
          title="Text settings"
        >
          <Type className="h-4 w-4" />
          <span className="hidden sm:inline text-xs">Text</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64" align="end">
        <div className="space-y-4">
          <h4 className="font-medium text-sm">Text Settings</h4>

          {/* Font Size */}
          <div className="space-y-2">
            <label className="text-xs text-muted-foreground">Font Size</label>
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={handleFontSizeDecrease}
                disabled={fontSize <= MIN_FONT_SIZE}
              >
                <Minus className="h-3 w-3" />
              </Button>
              <span className="text-sm font-medium min-w-[48px] text-center">
                {fontSize}px
              </span>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={handleFontSizeIncrease}
                disabled={fontSize >= MAX_FONT_SIZE}
              >
                <Plus className="h-3 w-3" />
              </Button>
            </div>
          </div>

          {/* Font Family */}
          <div className="space-y-2">
            <label className="text-xs text-muted-foreground">Font</label>
            <Select value={fontFamily} onValueChange={onFontFamilyChange}>
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FONT_OPTIONS.map((font) => (
                  <SelectItem key={font.value} value={font.value}>
                    <span style={{ fontFamily: font.value }}>{font.label}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Line Spacing */}
          <div className="space-y-2">
            <label className="text-xs text-muted-foreground">Line Spacing</label>
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={handleLineHeightDecrease}
                disabled={lineHeight <= MIN_LINE_HEIGHT}
              >
                <Minus className="h-3 w-3" />
              </Button>
              <span className="text-sm font-medium min-w-[48px] text-center">
                {lineHeight.toFixed(1)}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={handleLineHeightIncrease}
                disabled={lineHeight >= MAX_LINE_HEIGHT}
              >
                <Plus className="h-3 w-3" />
              </Button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
