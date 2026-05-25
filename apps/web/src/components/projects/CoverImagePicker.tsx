import { useRef } from "react";
import { ImagePlus, X, Check, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const DEFAULT_COVERS = [
  "/covers/cover-1.avif",
  "/covers/cover-2.avif",
  "/covers/cover-3.avif",
  "/covers/cover-4.avif",
  "/covers/cover-5.avif",
  "/covers/cover-6.avif",
  "/covers/cover-7.avif",
  "/covers/cover-8.avif",
];

interface CoverImagePickerProps {
  selectedPreview: string | null;
  onSelectDefault: (url: string) => void;
  onSelectCustom: (file: File, previewUrl: string) => void;
  onRemove: () => void;
  isCustomUpload: boolean;
}

export function CoverImagePicker({
  selectedPreview,
  onSelectDefault,
  onSelectCustom,
  onRemove,
  isCustomUpload,
}: CoverImagePickerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        return;
      }
      onSelectCustom(file, URL.createObjectURL(file));
    }
  };

  const isDefaultSelected = (url: string) => {
    return selectedPreview === url && !isCustomUpload;
  };

  return (
    <div className="space-y-3">
      {/* Selected preview */}
      {selectedPreview && (
        <div className="relative">
          <img
            src={selectedPreview}
            alt="Cover preview"
            className="w-full h-32 object-cover rounded-lg"
          />
          <Button
            type="button"
            variant="destructive"
            size="icon"
            className="absolute top-2 right-2 h-7 w-7"
            onClick={onRemove}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Thumbnail gallery */}
      <div className="grid grid-cols-4 gap-2">
        {DEFAULT_COVERS.map((url) => (
          <button
            key={url}
            type="button"
            onClick={() => onSelectDefault(url)}
            className={cn(
              "relative aspect-video rounded-md overflow-hidden border-2 transition-all hover:opacity-90",
              isDefaultSelected(url)
                ? "border-primary ring-2 ring-primary/20"
                : "border-transparent hover:border-muted-foreground/30"
            )}
          >
            <img
              src={url}
              alt="Cover option"
              className="w-full h-full object-cover"
            />
            {isDefaultSelected(url) && (
              <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                <Check className="h-4 w-4 text-primary-foreground bg-primary rounded-full p-0.5" />
              </div>
            )}
          </button>
        ))}
      </div>

      {/* Custom upload button */}
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="w-full h-10 border-2 border-dashed border-border rounded-lg flex items-center justify-center gap-2 hover:bg-muted/50 transition-colors text-sm text-muted-foreground"
      >
        <Upload className="h-4 w-4" />
        <span>Upload custom image</span>
      </button>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelect}
        className="hidden"
      />
    </div>
  );
}
