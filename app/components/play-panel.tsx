import {
  ArrowRight,
  Check,
  Clock,
  Eye,
  Infinity as InfinityIcon,
  Lightbulb,
  RotateCcw,
  Shuffle,
  Trash2,
  Undo2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { EndlessDifficulty, GeneratedLevel } from "@/lib/puzzle-generator";
import { PLAY_LEVELS, type CuratedLevelId, type PlayLevel } from "@/lib/shikaku";
import { formatDuration, type SolveLogEntry } from "@/lib/storage";
import { cn } from "@/lib/utils";

export type PlaySubMode = "levels" | "infinite" | "log";

interface PlayPanelProps {
  playSubMode: PlaySubMode;
  levelId: CuratedLevelId;
  endlessDifficulty: EndlessDifficulty;
  endlessLevel: GeneratedLevel | null;
  completedLevels: Record<string, boolean>;
  solveLog: SolveLogEntry[];
  placedCount: number;
  totalClues: number;
  coveredCells: number;
  playableArea: number;
  elapsedSeconds: number;
  moves: number;
  isSolved: boolean;
  canGoNext: boolean;
  onChangeSubMode: (tab: PlaySubMode) => void;
  onSelectLevel: (level: PlayLevel, index: number) => void;
  onChangeEndlessDifficulty: (diff: EndlessDifficulty) => void;
  onGenerateNewEndless: () => void;
  onNextLevel: () => void;
  onUndo: () => void;
  onReset: () => void;
  onHint: () => void;
  onReveal: () => void;
  onClearLog: () => void;
}

const ENDLESS_DIFFICULTIES: { id: EndlessDifficulty; label: string }[] = [
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
  { id: "very-hard", label: "Very Hard" },
];

export function PlayPanel({
  playSubMode,
  levelId,
  endlessDifficulty,
  endlessLevel,
  completedLevels,
  solveLog,
  placedCount,
  totalClues,
  coveredCells,
  playableArea,
  elapsedSeconds,
  moves,
  isSolved,
  canGoNext,
  onChangeSubMode,
  onSelectLevel,
  onChangeEndlessDifficulty,
  onGenerateNewEndless,
  onNextLevel,
  onUndo,
  onReset,
  onHint,
  onReveal,
  onClearLog,
}: PlayPanelProps) {
  return (
    <div className="flex flex-col gap-3.5">
      {/* Play sub-tabs */}
      <div
        className="grid grid-cols-3 gap-1.5"
        role="tablist"
        aria-label="Play sections"
      >
        <Button
          type="button"
          size="sm"
          role="tab"
          aria-selected={playSubMode === "levels"}
          variant={playSubMode === "levels" ? "secondary" : "ghost"}
          onClick={() => onChangeSubMode("levels")}
        >
          Levels (5)
        </Button>
        <Button
          type="button"
          size="sm"
          role="tab"
          aria-selected={playSubMode === "infinite"}
          variant={playSubMode === "infinite" ? "secondary" : "ghost"}
          onClick={() => onChangeSubMode("infinite")}
        >
          <InfinityIcon className="size-3.5" />
          Infinite
        </Button>
        <Button
          type="button"
          size="sm"
          role="tab"
          aria-selected={playSubMode === "log"}
          variant={playSubMode === "log" ? "secondary" : "ghost"}
          onClick={() => onChangeSubMode("log")}
        >
          Log ({solveLog.length})
        </Button>
      </div>

      {playSubMode === "levels" && (
        <div
          className="flex flex-col gap-1.5"
          role="group"
          aria-label="Choose level"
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
                className="h-8 w-full justify-between"
                aria-pressed={isSelected}
                onClick={() => onSelectLevel(level, idx)}
              >
                <span>
                  L{idx + 1} · {level.name}
                </span>
                <span className="inline-flex items-center gap-1 text-xs opacity-80 tabular-nums">
                  {level.meta}
                  {isDone && <Check className="size-3.5" />}
                </span>
              </Button>
            );
          })}
        </div>
      )}

      {playSubMode === "infinite" && (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold">
              {endlessLevel ? endlessLevel.name : "Generating..."}
            </span>
            {endlessLevel && (
              <Badge variant="secondary">{endlessLevel.meta}</Badge>
            )}
          </div>

          <div
            className="grid grid-cols-2 gap-1.5"
            role="group"
            aria-label="Infinite difficulty"
          >
            {ENDLESS_DIFFICULTIES.map((diff) => (
              <Button
                key={diff.id}
                type="button"
                size="sm"
                className="h-8"
                variant={endlessDifficulty === diff.id ? "default" : "outline"}
                aria-pressed={endlessDifficulty === diff.id}
                onClick={() => onChangeEndlessDifficulty(diff.id)}
              >
                {diff.label}
              </Button>
            ))}
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onGenerateNewEndless}
          >
            <Shuffle className="size-3.5" />
            Generate new puzzle
          </Button>
        </div>
      )}

      {playSubMode === "log" ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Solve history</span>
            {solveLog.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={onClearLog}
              >
                <Trash2 className="size-3" />
                Clear
              </Button>
            )}
          </div>

          {solveLog.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
              No solves logged yet. Finish a puzzle to record your time and
              moves!
            </p>
          ) : (
            <div className="flex max-h-[250px] flex-col gap-1.5 overflow-y-auto pr-1">
              {solveLog.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold">
                      {entry.levelName}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {entry.meta}
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <div className="font-bold text-[var(--ok)]">
                      {formatDuration(entry.timeSeconds)}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {entry.moves} move{entry.moves === 1 ? "" : "s"}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Live stats */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs tabular-nums">
            <span
              className={cn(
                "text-muted-foreground",
                isSolved && "font-semibold text-[var(--ok)]"
              )}
            >
              {placedCount}/{totalClues} boxes · {coveredCells}/{playableArea}
            </span>
            <span className="inline-flex items-center gap-2 font-semibold">
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" />
                {formatDuration(elapsedSeconds)}
              </span>
              <span className="text-muted-foreground">·</span>
              <span>
                {moves} move{moves === 1 ? "" : "s"}
              </span>
            </span>
          </div>

          {isSolved && canGoNext && (
            <Button
              type="button"
              size="sm"
              variant="default"
              onClick={onNextLevel}
            >
              Next level
              <ArrowRight className="size-3.5" />
            </Button>
          )}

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
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onReset}
            >
              <RotateCcw className="size-3.5" />
              Reset level
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onHint}
            >
              <Lightbulb className="size-3.5" />
              Hint
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onReveal}
            >
              <Eye className="size-3.5" />
              Reveal
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
