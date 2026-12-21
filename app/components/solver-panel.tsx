import { Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_SIZE, MIN_SIZE, type PuzzleData } from "@/lib/shikaku";
import { cn } from "@/lib/utils";

interface SolverPanelProps {
  rows: number;
  cols: number;
  editMode: "clues" | "block";
  totalClues: number;
  playableCells: number;
  blockedCells: number;
  autosaveNote: string;
  previousSummary: PuzzleData | null;
  onChangeSize: (rowDelta: number, colDelta: number) => void;
  onChangeEditMode: (mode: "clues" | "block") => void;
  onLoadPrevious: () => void;
  onLoadExample: () => void;
  onClearBoard: () => void;
}

export function SolverPanel({
  rows,
  cols,
  editMode,
  totalClues,
  playableCells,
  blockedCells,
  autosaveNote,
  previousSummary,
  onChangeSize,
  onChangeEditMode,
  onLoadPrevious,
  onLoadExample,
  onClearBoard,
}: SolverPanelProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-5">
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold" id="rows-label">
            Rows
          </span>
          <div
            className="flex items-center gap-2"
            role="group"
            aria-labelledby="rows-label"
          >
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={rows <= MIN_SIZE}
              onClick={() => onChangeSize(-1, 0)}
              aria-label="Fewer rows"
            >
              <Minus className="size-4" />
            </Button>
            <output
              className="min-w-[2.5ch] text-center text-xl font-extrabold tabular-nums"
              aria-live="polite"
            >
              {rows}
            </output>
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={rows >= MAX_SIZE}
              onClick={() => onChangeSize(1, 0)}
              aria-label="More rows"
            >
              <Plus className="size-4" />
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold" id="cols-label">
            Columns
          </span>
          <div
            className="flex items-center gap-2"
            role="group"
            aria-labelledby="cols-label"
          >
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={cols <= MIN_SIZE}
              onClick={() => onChangeSize(0, -1)}
              aria-label="Fewer columns"
            >
              <Minus className="size-4" />
            </Button>
            <output
              className="min-w-[2.5ch] text-center text-xl font-extrabold tabular-nums"
              aria-live="polite"
            >
              {cols}
            </output>
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={cols >= MAX_SIZE}
              onClick={() => onChangeSize(0, 1)}
              aria-label="More columns"
            >
              <Plus className="size-4" />
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold" id="edit-mode-label">
          Edit mode
        </span>
        <div
          className="grid grid-cols-2 gap-2"
          role="group"
          aria-labelledby="edit-mode-label"
        >
          <Button
            type="button"
            size="sm"
            variant={editMode === "clues" ? "default" : "outline"}
            aria-pressed={editMode === "clues"}
            onClick={() => onChangeEditMode("clues")}
          >
            Enter clues
          </Button>
          <Button
            type="button"
            size="sm"
            variant={editMode === "block" ? "default" : "outline"}
            aria-pressed={editMode === "block"}
            onClick={() => onChangeEditMode("block")}
          >
            Block cells
          </Button>
        </div>
        <p className="text-xs text-muted-foreground leading-snug">
          {editMode === "block"
            ? "Click or drag across cells to block or unblock cutouts."
            : "Shift/Ctrl/middle/right-click or type # to block cells."}
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <p
          className={cn(
            "text-sm tabular-nums text-muted-foreground transition-colors duration-350",
            playableCells > 0 &&
              totalClues === playableCells &&
              "font-semibold text-[var(--ok)]"
          )}
        >
          {blockedCells > 0
            ? `Clues add up to ${totalClues} of ${playableCells} playable cells (${blockedCells} blocked).`
            : `Clues add up to ${totalClues} of ${playableCells} cells.`}
        </p>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {autosaveNote}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Button type="submit" variant="default">
          Solve
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!previousSummary}
          onClick={onLoadPrevious}
        >
          {previousSummary
            ? `Load previous (${previousSummary.rows}×${previousSummary.cols} · ${previousSummary.clueCount} clues${previousSummary.blockedCount > 0 ? ` · ${previousSummary.blockedCount} blocked` : ""})`
            : "Load previous"}
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onLoadExample}
          >
            Load example
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onClearBoard}
          >
            <Trash2 className="size-3.5" />
            Clear board
          </Button>
        </div>
      </div>
    </div>
  );
}
