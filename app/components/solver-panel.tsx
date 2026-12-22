import { Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_SIZE, MIN_SIZE, type PuzzleData } from "@/lib/shikaku";
import { cn } from "@/lib/utils";

interface SolverPanelProps {
  rows: number;
  cols: number;
  editMode: "clues" | "block";
  totalClues: number;
  mysteryCount: number;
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
  mysteryCount,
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
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold" id="rows-label">
            Rows
          </span>
          <div
            className="flex items-center gap-1.5"
            role="group"
            aria-labelledby="rows-label"
          >
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8"
              disabled={rows <= MIN_SIZE}
              onClick={() => onChangeSize(-1, 0)}
              aria-label="Fewer rows"
            >
              <Minus className="size-3.5" />
            </Button>
            <output
              className="min-w-[2.2ch] text-center text-lg font-extrabold tabular-nums"
              aria-live="polite"
            >
              {rows}
            </output>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8"
              disabled={rows >= MAX_SIZE}
              onClick={() => onChangeSize(1, 0)}
              aria-label="More rows"
            >
              <Plus className="size-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold" id="cols-label">
            Columns
          </span>
          <div
            className="flex items-center gap-1.5"
            role="group"
            aria-labelledby="cols-label"
          >
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8"
              disabled={cols <= MIN_SIZE}
              onClick={() => onChangeSize(0, -1)}
              aria-label="Fewer columns"
            >
              <Minus className="size-3.5" />
            </Button>
            <output
              className="min-w-[2.2ch] text-center text-lg font-extrabold tabular-nums"
              aria-live="polite"
            >
              {cols}
            </output>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8"
              disabled={cols >= MAX_SIZE}
              onClick={() => onChangeSize(0, 1)}
              aria-label="More columns"
            >
              <Plus className="size-3.5" />
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div
          className="grid grid-cols-2 gap-2"
          role="group"
          aria-label="Edit mode"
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
        <p className="text-[11px] text-muted-foreground leading-tight">
          {editMode === "block"
            ? "Click or drag across cells to block or unblock cutouts."
            : "Shift/Ctrl/middle/right-click or type # to block, ? for mystery clues."}
        </p>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p
          className={cn(
            "text-xs tabular-nums text-muted-foreground transition-colors duration-350",
            playableCells > 0 &&
              (mysteryCount > 0
                ? totalClues + mysteryCount <= playableCells
                : totalClues === playableCells) &&
              "font-semibold text-[var(--ok)]"
          )}
        >
          {(() => {
            const clueSummary =
              mysteryCount > 0 ? `${totalClues} + ${mysteryCount} ?` : `${totalClues}`;
            return blockedCells > 0
              ? `${clueSummary} / ${playableCells} playable (${blockedCells} blocked)`
              : `Clues: ${clueSummary} / ${playableCells} cells`;
          })()}
        </p>
        <p className="text-[11px] text-muted-foreground" aria-live="polite">
          {autosaveNote}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <Button type="submit" size="sm" variant="default">
            Solve
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!previousSummary}
            title={
              previousSummary
                ? `Load previous (${previousSummary.rows}×${previousSummary.cols} · ${previousSummary.clueCount} clues)`
                : "No previous board saved"
            }
            onClick={onLoadPrevious}
          >
            {previousSummary
              ? `Load prev (${previousSummary.rows}×${previousSummary.cols})`
              : "Load previous"}
          </Button>
        </div>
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
