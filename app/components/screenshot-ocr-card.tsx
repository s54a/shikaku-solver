import * as React from "react";
import { ClipboardPaste, ImagePlus, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ScreenshotOcrCardProps {
  ocrBusy: boolean;
  previewUrl: string | null;
  onImageFile: (blob: Blob, sourceLabel: string) => void;
  onStatusMessage: (kind: "" | "error" | "success", text: string) => void;
}

export function ScreenshotOcrCard({
  ocrBusy,
  previewUrl,
  onImageFile,
  onStatusMessage,
}: ScreenshotOcrCardProps) {
  const [dropActive, setDropActive] = React.useState(false);
  const imageInputRef = React.useRef<HTMLInputElement>(null);

  const handlePasteImageButton = async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.clipboard ||
      typeof navigator.clipboard.read !== "function"
    ) {
      onStatusMessage(
        "",
        "Press Ctrl+V (or Cmd+V) anywhere on the page to paste a screenshot."
      );
      return;
    }

    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        const imageType = item.types.find((t) => t.startsWith("image/"));
        if (imageType) {
          const blob = await item.getType(imageType);
          onImageFile(blob, "clipboard image");
          return;
        }
      }
      onStatusMessage(
        "error",
        "No image found on clipboard. Copy a screenshot or press Ctrl+V."
      );
    } catch {
      onStatusMessage(
        "",
        "Press Ctrl+V (or Cmd+V) directly on the page to paste your screenshot."
      );
    }
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-lg border-2 border-dashed p-3 transition-colors duration-350",
        dropActive
          ? "border-ring bg-accent/60"
          : "border-border bg-muted/40"
      )}
      onDragOver={(event) => {
        event.preventDefault();
        setDropActive(true);
      }}
      onDragLeave={() => setDropActive(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDropActive(false);
        const file = event.dataTransfer.files?.[0];
        if (file && file.type.startsWith("image/")) {
          onImageFile(file, file.name);
        }
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">Screenshot OCR</span>
        <Badge variant="secondary">Offline OCR</Badge>
      </div>
      <p className="text-xs text-muted-foreground leading-snug">
        Paste a game screenshot (
        <kbd className="font-mono font-semibold">Ctrl+V</kbd>) or drop an image
        to auto-fill the grid.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={ocrBusy}
          onClick={handlePasteImageButton}
        >
          {ocrBusy ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <ClipboardPaste className="size-3.5" />
          )}
          Paste image
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={ocrBusy}
          onClick={() => imageInputRef.current?.click()}
        >
          <ImagePlus className="size-3.5" />
          Upload image
        </Button>
      </div>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) onImageFile(file, file.name);
        }}
      />
      {previewUrl && (
        <div className="mt-1 flex items-center gap-2">
          <img
            src={previewUrl}
            alt="Uploaded puzzle screenshot preview"
            className="h-14 w-auto rounded border border-border object-contain"
          />
          <span className="text-xs text-muted-foreground">
            Amber cells (if any) had lower OCR confidence.
          </span>
        </div>
      )}
    </div>
  );
}
