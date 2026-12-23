import {
  ArrowRight,
  Clock,
  Eye,
  Infinity as InfinityIcon,
  Lightbulb,
  Play,
  RotateCcw,
  Shuffle,
  Trash2,
  Undo2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { EndlessDifficulty, GeneratedLevel } from "@/lib/puzzle-generator";
import { formatDuration, type SolveLogEntry } from "@/lib/storage";
import { cn } from "@/lib/utils";

export type PlaySubMode = "play" | "log";

interface PlayPanelProps {
  playSubMode: PlaySubMode;
  difficulty: EndlessDifficulty;
  currentLevel: GeneratedLevel | null;
  solvedCounts: Record<EndlessDifficulty, number>;
  solveLog: SolveLogEntry[];
  placedCount: number;
  totalClues: number;
  coveredCells: number;
  playableArea: number;
  elapsedSeconds: number;
  moves: number;
  isStarted: boolean;
  isSolved: boolean;
  onChangeSubMode: (tab: PlaySubMode) => void;
  onSelectDifficulty: (diff: EndlessDifficulty) => void;
  onStartGame: () => void;
  onNextPuzzle: () => void;
  onUndo: () => void;
  onReset: () => void;
  onHint: () => void;
  onReveal: () => void;
  onClearLog: () => void;
}

const DIFFICULTIES: { id: EndlessDifficulty; label: string; hint: string }[] = [
  { id: "easy", label: "Easy", hint: "5×7 – 6×7" },
  { id: "medium", label: "Medium", hint: "8×9 – 9×9" },
  { id: "hard", label: "Hard", hint: "10×11 – 12×10" },
  { id: "very-hard", label: "Very Hard", hint: "11×14 – 12×15" },
];

export function PlayPanel({
  playSubMode,
  difficulty,
  currentLevel,
  solvedCounts,
  solveLog,
  placedCount,
  totalClues,
  coveredCells,
  playableArea,
  elapsedSeconds,
  moves,
  isStarted,
  isSolved,
  onChangeSubMode,
  onSelectDifficulty,
  onStartGame,
  onNextPuzzle,
  onUndo,
  onReset,
  onHint,
  onReveal,
  onClearLog,
}: PlayPanelProps) {
  return (
    <div className="flex flex-col gap-3.5">
      <div
        className="grid grid-cols-2 gap-1.5"
        role="tablist"
        aria-label="Play sections"
      >
        <Button
          type="button"
          size="sm"
          role="tab"
          aria-selected={playSubMode === "play"}
          variant={playSubMode === "play" ? "secondary" : "ghost"}
          onClick={() => onChangeSubMode("play")}
        >
          <InfinityIcon className="size-3.5" />
          Infinite play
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
            <div className="flex max-h-[260px] flex-col gap-1.5 overflow-y-auto pr-1">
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
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold" id="difficulty-label">
              Pick difficulty
            </span>
            <div
              className="grid grid-cols-2 gap-1.5"
              role="group"
              aria-labelledby="difficulty-label"
            >
              {DIFFICULTIES.map((d) => {
                const isSelected = difficulty === d.id;
                const count = solvedCounts[d.id] ?? 0;
                return (
                  <Button
                    key={d.id}
                    type="button"
                    size="sm"
                    variant={isSelected ? "default" : "outline"}
                    className="h-auto flex-col items-start gap-0.5 px-2.5 py-1.5"
                    aria-pressed={isSelected}
                    onClick={() => onSelectDifficulty(d.id)}
                  >
                    <span className="text-xs font-bold">{d.label}</span>
                    <span className="text-[10px] opacity-80 tabular-nums">
                      {count > 0 ? `${count} solved · ${d.hint}` : d.hint}
                    </span>
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-xs font-bold">
                {currentLevel ? currentLevel.name : "Generating..."}
              </span>
              {currentLevel && (
                <Badge variant="secondary">{currentLevel.meta}</Badge>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 shrink-0 px-2 text-xs"
              onClick={onNextPuzzle}
              title="Generate a brand new puzzle"
            >
              <Shuffle className="size-3.5" />
              New
            </Button>
          </div>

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
              {!isStarted && !isSolved && (
                <span className="text-[11px] font-medium text-muted-foreground">
                  ({elapsedSeconds > 0 || moves > 0 ? "Paused" : "Ready"})
                </span>
              )}
              <span className="text-muted-foreground">·</span>
              <span>
                {moves} move{moves === 1 ? "" : "s"}
              </span>
            </span>
          </div>

          {!isStarted && !isSolved && (
            <Button
              type="button"
              size="sm"
              variant="default"
              disabled={!currentLevel}
              onClick={onStartGame}
            >
              <Play className="size-3.5 fill-current" />
              {elapsedSeconds > 0 || moves > 0 ? "Resume game" : "Start game"}
            </Button>
          )}

          {isSolved && (
            <Button
              type="button"
              size="sm"
              variant="default"
              onClick={onNextPuzzle}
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
              disabled={!isStarted || placedCount === 0}
              onClick={onUndo}
            >
              <Undo2 className="size-3.5" />
              Undo
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!isStarted && moves === 0 && elapsedSeconds === 0}
              onClick={onReset}
            >
              <RotateCcw className="size-3.5" />
              Reset level
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!isStarted || isSolved}
              onClick={onHint}
            >
              <Lightbulb className="size-3.5" />
              Hint
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!isStarted || isSolved}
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
