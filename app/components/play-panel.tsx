import { Check, Eye, Lightbulb, RotateCcw, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PLAY_LEVELS, type PlayLevel } from "@/lib/shikaku";
import { cn } from "@/lib/utils";

interface PlayPanelProps {
  levelId: PlayLevel["id"];
  completedLevels: Record<string, boolean>;
  placedCount: number;
  totalClues: number;
  coveredCells: number;
  playableArea: number;
  isSolved: boolean;
  onSelectLevel: (level: PlayLevel, index: number) => void;
  onUndo: () => void;
  onReset: () => void;
  onHint: () => void;
  onReveal: () => void;
}

export function PlayPanel({
  levelId,
  completedLevels,
  placedCount,
  totalClues,
  coveredCells,
  playableArea,
  isSolved,
  onSelectLevel,
  onUndo,
  onReset,
  onHint,
  onReveal,
}: PlayPanelProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold" id="level-label">
          Choose level
        </span>
        <div
          className="flex flex-col gap-2"
          role="group"
          aria-labelledby="level-label"
        >
          {(Object.values(PLAY_LEVELS) as PlayLevel[]).map((level, idx) => {
            const isSelected = levelId === level.id;
            const isDone = Boolean(completedLevels[level.id]);
            return (
              <Button
                key={level.id}
                type="button"
                size="sm"
                variant={isSelected ? "default" : "outline"}
                className="w-full justify-between"
                aria-pressed={isSelected}
                onClick={() => onSelectLevel(level, idx)}
              >
                <span>
                  Level {idx + 1} · {level.name}
                </span>
                <span className="inline-flex items-center gap-1 text-xs opacity-80 tabular-nums">
                  {level.meta}
                  {isDone && <Check className="size-3.5" />}
                </span>
              </Button>
            );
          })}
        </div>
      </div>

      <p
        className={cn(
          "text-sm tabular-nums text-muted-foreground transition-colors duration-350",
          isSolved && "font-semibold text-[var(--ok)]"
        )}
      >
        Placed {placedCount} of {totalClues} rectangles · {coveredCells} /{" "}
        {playableArea} cells.
      </p>

      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={placedCount === 0}
          onClick={onUndo}
        >
          <Undo2 className="size-3.5" />
          Undo
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onReset}>
          <RotateCcw className="size-3.5" />
          Reset level
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onHint}>
          <Lightbulb className="size-3.5" />
          Hint
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onReveal}>
          <Eye className="size-3.5" />
          Reveal
        </Button>
      </div>
    </div>
  );
}
