import * as React from "react";
import {
  ClipboardPaste,
  Copy,
  Download,
  FileText,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createSnapshot, serializePuzzleGridText } from "@/lib/shikaku";
import { copyTextToClipboard } from "@/lib/storage";

interface DataIoPanelProps {
  rows: number;
  cols: number;
  values: number[][];
  onImportRawText: (rawText: string, sourceLabel: string) => boolean;
  onStatusMessage: (kind: "" | "error" | "success", text: string) => void;
}

export function DataIoPanel({
  rows,
  cols,
  values,
  onImportRawText,
  onStatusMessage,
}: DataIoPanelProps) {
  const [textIoOpen, setTextIoOpen] = React.useState(false);
  const [textIoValue, setTextIoValue] = React.useState("");
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const textAreaRef = React.useRef<HTMLTextAreaElement>(null);

  const handleCopyJson = async () => {
    const json = JSON.stringify(createSnapshot(rows, cols, values), null, 2);
    const ok = await copyTextToClipboard(json);
    if (ok) {
      onStatusMessage("success", "Copied puzzle JSON to clipboard.");
    } else {
      setTextIoOpen(true);
      setTextIoValue(json);
      onStatusMessage(
        "error",
        "Clipboard write is blocked—copy the JSON from the text box below."
      );
    }
  };

  const handleDownloadJson = () => {
    const json = JSON.stringify(createSnapshot(rows, cols, values), null, 2);
    const filename = `shikaku-${rows}x${cols}.json`;
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onStatusMessage("success", `Downloaded ${filename}.`);
  };

  const handlePasteTextClipboard = async () => {
    if (typeof navigator === "undefined" || !navigator.clipboard?.readText) {
      setTextIoOpen(true);
      setTextIoValue("");
      setTimeout(() => textAreaRef.current?.focus(), 0);
      onStatusMessage(
        "error",
        "Clipboard reading is unavailable—paste puzzle text below and click Load text."
      );
      return;
    }

    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        onStatusMessage("error", "Clipboard is empty.");
        return;
      }
      onImportRawText(text, "clipboard");
    } catch {
      setTextIoOpen(true);
      setTextIoValue("");
      setTimeout(() => textAreaRef.current?.focus(), 0);
      onStatusMessage(
        "error",
        "Clipboard permission was denied—paste puzzle text below and click Load text."
      );
    }
  };

  const handleCopyGridText = async () => {
    const gridText = serializePuzzleGridText(values);
    setTextIoValue(gridText);
    const ok = await copyTextToClipboard(gridText);
    onStatusMessage(
      ok ? "success" : "error",
      ok
        ? "Copied grid text to clipboard."
        : "Clipboard write is blocked—copy the grid text from the box."
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold">Export &amp; import</span>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" size="sm" variant="outline" onClick={handleCopyJson}>
          <Copy className="size-3.5" />
          Copy JSON
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleDownloadJson}
        >
          <Download className="size-3.5" />
          Download JSON
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handlePasteTextClipboard}
        >
          <ClipboardPaste className="size-3.5" />
          Paste text
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="size-3.5" />
          Import JSON
        </Button>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-expanded={textIoOpen}
        onClick={() => {
          if (!textIoOpen) {
            setTextIoValue(
              JSON.stringify(createSnapshot(rows, cols, values), null, 2)
            );
          }
          setTextIoOpen((open) => !open);
        }}
      >
        <FileText className="size-3.5" />
        Import / export text
      </Button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json,.txt,text/plain"
        hidden
        onChange={async (event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!file) return;
          try {
            const content = await file.text();
            onImportRawText(content, file.name);
          } catch {
            onStatusMessage("error", `Failed to read ${file.name}.`);
          }
        }}
      />

      {textIoOpen && (
        <div className="mt-1 flex flex-col gap-2">
          <Textarea
            ref={textAreaRef}
            rows={6}
            spellCheck={false}
            aria-label="Puzzle JSON or grid text"
            placeholder='Paste puzzle JSON or grid rows (e.g. "6 . # 2")'
            value={textIoValue}
            onChange={(e) => setTextIoValue(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              size="sm"
              variant="default"
              onClick={() => onImportRawText(textIoValue, "text")}
            >
              Load text
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleCopyGridText}
            >
              Copy grid text
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
