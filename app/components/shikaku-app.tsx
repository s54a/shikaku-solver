import * as React from "react";
import { Contrast, Moon, Sun } from "lucide-react";
import { DataIoPanel } from "@/components/data-io-panel";
import { PlayPanel, type PlaySubMode } from "@/components/play-panel";
import { ScreenshotOcrCard } from "@/components/screenshot-ocr-card";
import { ShikakuBoard, evaluatePlayRect } from "@/components/shikaku-board";
import { SolverPanel } from "@/components/solver-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useTheme } from "@/hooks/use-theme";
import {
  generateEndlessLevel,
  getLevelValues,
  type EndlessDifficulty,
  type GeneratedLevel,
} from "@/lib/puzzle-generator";
import { extractPuzzleFromImage } from "@/lib/screenshot-ocr";
import {
  BLOCKED,
  LEVEL_39,
  MAX_SIZE,
  MIN_SIZE,
  PLAY_LEVELS,
  buildBlockedGrid,
  buildLevelValues,
  collectClues,
  containsCell,
  countPlayableCells,
  createSnapshot,
  hasAnyBoardData,
  hasDroppedData,
  makeBoundsRect,
  makeGrid,
  normalizePuzzleData,
  parsePuzzleInput,
  rectsOverlap,
  resizeValues,
  solvePuzzle,
  sumOfClues,
  type CuratedLevelId,
  type PuzzleData,
  type Rect,
} from "@/lib/shikaku";
import {
  COMPLETED_STORAGE_KEY,
  CURRENT_STORAGE_KEY,
  PREVIOUS_STORAGE_KEY,
  SOLVE_LOG_STORAGE_KEY,
  formatDuration,
  readStoredJson,
  readStoredSnapshot,
  writeStoredJson,
  type SolveLogEntry,
} from "@/lib/storage";
import { cn } from "@/lib/utils";

interface StatusMessage {
  kind: "" | "error" | "success";
  text: string;
}

const CURATED_ORDER: CuratedLevelId[] = [
  "easy",
  "warmup",
  "medium",
  "hard",
  "very-hard",
];

export function ShikakuApp() {
  const { theme, toggleTheme, highContrast, toggleContrast } = useTheme();
  const [appMode, setAppMode] = React.useState<"solver" | "play">("solver");
  const [editMode, setEditMode] = React.useState<"clues" | "block">("clues");
  const [toolTab, setToolTab] = React.useState<"ocr" | "io">("ocr");

  const [rows, setRows] = React.useState(11);
  const [cols, setCols] = React.useState(11);
  const [values, setValues] = React.useState<number[][]>(() =>
    makeGrid(11, 11, 0)
  );
  const [solvedRects, setSolvedRects] = React.useState<Rect[] | null>(null);
  const [previousSummary, setPreviousSummary] =
    React.useState<PuzzleData | null>(null);
  const [autosaveNote, setAutosaveNote] = React.useState("Auto-save enabled");
  const [lowConfidenceCells, setLowConfidenceCells] = React.useState<
    Set<string>
  >(() => new Set());

  const [ocrBusy, setOcrBusy] = React.useState(false);
  const [ocrPreviewUrl, setOcrPreviewUrl] = React.useState<string | null>(null);

  // Play mode state (Curated + Infinite + Timer + Solve Log)
  const [playSubMode, setPlaySubMode] = React.useState<PlaySubMode>("levels");
  const [playLevelId, setPlayLevelId] =
    React.useState<CuratedLevelId>("easy");
  const [endlessDifficulty, setEndlessDifficulty] =
    React.useState<EndlessDifficulty>("medium");
  const [endlessNumber, setEndlessNumber] = React.useState(1);
  const [endlessLevel, setEndlessLevel] =
    React.useState<GeneratedLevel | null>(null);

  const [playRectsMap, setPlayRectsMap] = React.useState<
    Record<string, Rect[]>
  >({});
  const [playMovesMap, setPlayMovesMap] = React.useState<
    Record<string, number>
  >({});
  const [playTimeMap, setPlayTimeMap] = React.useState<Record<string, number>>(
    {}
  );
  const [playRevealedMap, setPlayRevealedMap] = React.useState<
    Record<string, boolean>
  >({});
  const [completedLevels, setCompletedLevels] = React.useState<
    Record<string, boolean>
  >({});
  const [solveLog, setSolveLog] = React.useState<SolveLogEntry[]>([]);

  const [status, setStatus] = React.useState<StatusMessage>({
    kind: "",
    text: "",
  });

  React.useEffect(() => {
    const savedCurrent = readStoredSnapshot(CURRENT_STORAGE_KEY);
    if (savedCurrent) {
      setRows(savedCurrent.rows);
      setCols(savedCurrent.cols);
      setValues(savedCurrent.values);
      setAutosaveNote("Restored auto-saved board");
    }
    setPreviousSummary(readStoredSnapshot(PREVIOUS_STORAGE_KEY));
    setCompletedLevels(readStoredJson(COMPLETED_STORAGE_KEY, {}));
    setSolveLog(readStoredJson(SOLVE_LOG_STORAGE_KEY, []));
  }, []);

  React.useEffect(() => {
    return () => {
      if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl);
    };
  }, [ocrPreviewUrl]);

  // Ensure an Endless level exists as soon as Infinite tab is selected
  React.useEffect(() => {
    if (playSubMode === "infinite" && !endlessLevel) {
      setEndlessLevel(generateEndlessLevel(endlessNumber, endlessDifficulty));
    }
  }, [playSubMode, endlessLevel, endlessNumber, endlessDifficulty]);

  const setStatusMessage = React.useCallback(
    (kind: "" | "error" | "success", text: string) => {
      setStatus({ kind, text });
    },
    []
  );

  const persistCurrent = (
    nextRows: number,
    nextCols: number,
    nextValues: number[][],
    note = "Auto-saved locally"
  ) => {
    if (
      writeStoredJson(
        CURRENT_STORAGE_KEY,
        createSnapshot(nextRows, nextCols, nextValues)
      )
    ) {
      setAutosaveNote(note);
    }
  };

  const archiveAsPrevious = (
    currRows: number,
    currCols: number,
    currValues: number[][]
  ) => {
    if (!hasAnyBoardData(currValues)) return;
    const snap = createSnapshot(currRows, currCols, currValues);
    if (writeStoredJson(PREVIOUS_STORAGE_KEY, snap)) {
      setPreviousSummary(normalizePuzzleData(snap));
    }
  };

  const applySolverPuzzle = (
    puzzle: Pick<PuzzleData, "rows" | "cols" | "values">,
    {
      savePrevious = false,
      note = "Auto-saved locally",
      lowConf = [] as [number, number][],
    } = {}
  ) => {
    if (savePrevious) archiveAsPrevious(rows, cols, values);
    const nextValues = puzzle.values.map((r) => [...r]);
    setRows(puzzle.rows);
    setCols(puzzle.cols);
    setValues(nextValues);
    setSolvedRects(null);
    setLowConfidenceCells(new Set(lowConf.map(([r, c]) => `${r},${c}`)));
    persistCurrent(puzzle.rows, puzzle.cols, nextValues, note);
  };

  const handleImageBlob = React.useCallback(
    async (blob: Blob, sourceLabel: string) => {
      if (ocrBusy) return;
      setOcrBusy(true);
      setAppMode("solver");
      setStatus({ kind: "", text: `Processing ${sourceLabel}...` });

      const previewUrl = URL.createObjectURL(blob);
      setOcrPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return previewUrl;
      });

      try {
        const result = await extractPuzzleFromImage(blob, (progressText) => {
          setStatus({ kind: "", text: progressText });
        });

        applySolverPuzzle(result, {
          savePrevious: true,
          note: `Imported from ${sourceLabel}`,
          lowConf: result.lowConfidenceCells,
        });

        const playable = countPlayableCells(
          result.rows,
          result.cols,
          result.values
        );
        const total = sumOfClues(collectClues(result.values));
        const blockedPart =
          result.blockedCount > 0 ? `, ${result.blockedCount} blocked` : "";
        const checksumNote =
          total === playable
            ? " Checksum matches — ready to solve!"
            : ` Clues sum to ${total}/${playable}; verify any highlighted cells.`;

        setStatus({
          kind: total === playable ? "success" : "",
          text: `Extracted ${result.rows}×${result.cols} board (${result.clueCount} clues${blockedPart}).${checksumNote}`,
        });
      } catch (err) {
        setStatus({
          kind: "error",
          text:
            err instanceof Error
              ? err.message
              : "Could not extract board from screenshot.",
        });
      } finally {
        setOcrBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ocrBusy, rows, cols, values]
  );

  React.useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      if (document.activeElement?.tagName === "TEXTAREA") return;
      const items = event.clipboardData?.items;
      if (!items) return;

      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (blob) {
            event.preventDefault();
            void handleImageBlob(blob, "pasted screenshot");
            return;
          }
        }
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [handleImageBlob]);

  const handleCellChange = (row: number, col: number, value: number) => {
    const next = values.map((r, rIdx) =>
      rIdx === row ? r.map((v, cIdx) => (cIdx === col ? value : v)) : r
    );
    setValues(next);
    setSolvedRects(null);
    setLowConfidenceCells((prev) => {
      if (!prev.has(`${row},${col}`)) return prev;
      const copy = new Set(prev);
      copy.delete(`${row},${col}`);
      return copy;
    });
    setStatus({ kind: "", text: "" });
    persistCurrent(rows, cols, next);
  };

  const handleSetCellBlocked = (
    row: number,
    col: number,
    shouldBlock: boolean
  ) => {
    const targetVal = shouldBlock ? BLOCKED : 0;
    if (values[row]?.[col] === targetVal) return;
    const next = values.map((r, rIdx) =>
      rIdx === row ? r.map((v, cIdx) => (cIdx === col ? targetVal : v)) : r
    );
    setValues(next);
    setSolvedRects(null);
    setStatus({ kind: "", text: "" });
    persistCurrent(rows, cols, next);
  };

  const handleChangeSize = (rowDelta: number, colDelta: number) => {
    const newRows = Math.min(MAX_SIZE, Math.max(MIN_SIZE, rows + rowDelta));
    const newCols = Math.min(MAX_SIZE, Math.max(MIN_SIZE, cols + colDelta));
    if (newRows === rows && newCols === cols) return;

    if (hasDroppedData(values, newRows, newCols)) {
      archiveAsPrevious(rows, cols, values);
    }

    const resized = resizeValues(values, newRows, newCols);
    setRows(newRows);
    setCols(newCols);
    setValues(resized);
    setSolvedRects(null);
    setLowConfidenceCells(new Set());
    setStatus({ kind: "", text: "" });
    persistCurrent(newRows, newCols, resized);
  };

  const handleSolveSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (appMode !== "solver") return;

    const clues = collectClues(values);
    const total = sumOfClues(clues);
    const playable = countPlayableCells(rows, cols, values);

    if (playable === 0) {
      setStatus({
        kind: "error",
        text: "All cells are blocked. Unblock some cells before solving.",
      });
      return;
    }
    if (clues.length === 0) {
      setStatus({
        kind: "error",
        text: "Add at least one clue before solving.",
      });
      return;
    }
    if (total !== playable) {
      setStatus({
        kind: "error",
        text: `The clues add up to ${total}, but this board has ${playable} playable cells. Re-check the numbers or blocked cells.`,
      });
      return;
    }

    const solution = solvePuzzle(clues, rows, cols, buildBlockedGrid(values));
    if (!solution) {
      setStatus({
        kind: "error",
        text: "No arrangement fits these clues. One number or blocked cell is probably misplaced.",
      });
      return;
    }

    setSolvedRects(solution);
    setLowConfidenceCells(new Set());
    setStatus({
      kind: "success",
      text: `Solved with ${solution.length} rectangles.`,
    });
  };

  const handleLoadPrevious = () => {
    const prev = readStoredSnapshot(PREVIOUS_STORAGE_KEY);
    if (!prev) return;
    const currentSnap = hasAnyBoardData(values)
      ? createSnapshot(rows, cols, values)
      : null;
    applySolverPuzzle(prev, {
      savePrevious: false,
      note: "Restored previous puzzle",
    });
    if (currentSnap && writeStoredJson(PREVIOUS_STORAGE_KEY, currentSnap)) {
      setPreviousSummary(normalizePuzzleData(currentSnap));
    }
    const blockedPart =
      prev.blockedCount > 0 ? `, ${prev.blockedCount} blocked` : "";
    setStatus({
      kind: "success",
      text: `Loaded previous ${prev.rows}×${prev.cols} board (${prev.clueCount} clues${blockedPart}).`,
    });
  };

  const handleLoadExample = () => {
    const exampleValues = makeGrid(LEVEL_39.rows, LEVEL_39.cols, 0);
    LEVEL_39.clues.forEach(([r, c, v]) => {
      exampleValues[r][c] = v;
    });
    applySolverPuzzle(
      { rows: LEVEL_39.rows, cols: LEVEL_39.cols, values: exampleValues },
      { savePrevious: true, note: "Loaded Level 39 example" }
    );
    setStatus({
      kind: "",
      text: `Loaded Level 39 example (${LEVEL_39.rows}×${LEVEL_39.cols}).`,
    });
  };

  const handleClearBoard = () => {
    const hadData = hasAnyBoardData(values);
    if (hadData) archiveAsPrevious(rows, cols, values);
    const blank = makeGrid(rows, cols, 0);
    setValues(blank);
    setSolvedRects(null);
    setLowConfidenceCells(new Set());
    persistCurrent(rows, cols, blank, "Board cleared (auto-saved)");
    setStatus({
      kind: "",
      text: hadData ? "Board cleared. Use Load previous to restore it." : "",
    });
  };

  const handleImportRawText = (rawText: string, sourceLabel: string) => {
    try {
      const puzzle = parsePuzzleInput(rawText);
      applySolverPuzzle(puzzle, {
        savePrevious: true,
        note: `Imported from ${sourceLabel}`,
      });
      const blockedPart =
        puzzle.blockedCount > 0 ? `, ${puzzle.blockedCount} blocked` : "";
      setStatus({
        kind: "success",
        text: `Imported ${puzzle.rows}×${puzzle.cols} puzzle (${puzzle.clueCount} clues${blockedPart}) from ${sourceLabel}.`,
      });
      return true;
    } catch (err) {
      setStatus({
        kind: "error",
        text:
          err instanceof Error ? err.message : "Could not parse puzzle data.",
      });
      return false;
    }
  };

  // ---- Active Play Puzzle (Curated vs Infinite) ----
  const isInfiniteActive = playSubMode === "infinite";
  const activePlayPuzzle =
    isInfiniteActive && endlessLevel ? endlessLevel : PLAY_LEVELS[playLevelId];
  const activeSessionKey = isInfiniteActive
    ? `endless:${endlessNumber}:${endlessDifficulty}`
    : `curated:${playLevelId}`;

  const activeLevelValues = React.useMemo(
    () =>
      isInfiniteActive && endlessLevel
        ? getLevelValues(endlessLevel)
        : buildLevelValues(PLAY_LEVELS[playLevelId]),
    [isInfiniteActive, endlessLevel, playLevelId]
  );

  const currentPlayRects = playRectsMap[activeSessionKey] ?? [];
  const currentMoves = playMovesMap[activeSessionKey] ?? 0;
  const currentElapsed = playTimeMap[activeSessionKey] ?? 0;
  const isRevealed = Boolean(playRevealedMap[activeSessionKey]);

  const currentPlayCovered = currentPlayRects.reduce(
    (sum, r) => sum + r.height * r.width,
    0
  );
  const currentPlayableArea =
    activePlayPuzzle.rows * activePlayPuzzle.cols -
    activePlayPuzzle.blocked.length;
  const isPlaySolved =
    currentPlayRects.length === activePlayPuzzle.clues.length &&
    currentPlayCovered === currentPlayableArea;

  // Live timer in Play mode while unsolved and not on Log tab
  React.useEffect(() => {
    if (
      appMode !== "play" ||
      playSubMode === "log" ||
      isPlaySolved ||
      isRevealed
    ) {
      return;
    }
    const timerId = window.setInterval(() => {
      setPlayTimeMap((prev) => ({
        ...prev,
        [activeSessionKey]: (prev[activeSessionKey] ?? 0) + 1,
      }));
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [appMode, playSubMode, isPlaySolved, isRevealed, activeSessionKey]);

  const recordSolve = (
    nextRects: Rect[],
    nextMoves: number,
    secondsSnapshot: number
  ) => {
    const covered = nextRects.reduce((s, r) => s + r.height * r.width, 0);
    if (
      nextRects.length !== activePlayPuzzle.clues.length ||
      covered !== currentPlayableArea
    ) {
      return;
    }

    if (!isInfiniteActive) {
      setCompletedLevels((prev) => {
        const updated = { ...prev, [playLevelId]: true };
        writeStoredJson(COMPLETED_STORAGE_KEY, updated);
        return updated;
      });
    }

    const entry: SolveLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      levelName: activePlayPuzzle.name,
      meta: activePlayPuzzle.meta,
      timeSeconds: secondsSnapshot,
      moves: nextMoves,
      solvedAt: new Date().toISOString(),
    };

    setSolveLog((prev) => {
      const updated = [entry, ...prev].slice(0, 50);
      writeStoredJson(SOLVE_LOG_STORAGE_KEY, updated);
      return updated;
    });

    setStatus({
      kind: "success",
      text: `Solved ${activePlayPuzzle.name} in ${formatDuration(secondsSnapshot)} (${nextMoves} move${nextMoves === 1 ? "" : "s"})!`,
    });
  };

  const handlePlayRemoveAt = (row: number, col: number) => {
    const idx = currentPlayRects.findIndex((r) => containsCell(r, row, col));
    if (idx === -1) return;
    const nextRects = currentPlayRects.filter((_, i) => i !== idx);
    const nextMoves = currentMoves + 1;
    setPlayRectsMap((prev) => ({ ...prev, [activeSessionKey]: nextRects }));
    setPlayMovesMap((prev) => ({ ...prev, [activeSessionKey]: nextMoves }));
    setStatus({ kind: "", text: "Removed rectangle." });
  };

  const handlePlayCommitDrag = (
    startRow: number,
    startCol: number,
    endRow: number,
    endCol: number
  ) => {
    if (startRow === endRow && startCol === endCol) {
      const existingIdx = currentPlayRects.findIndex((r) =>
        containsCell(r, startRow, startCol)
      );
      if (existingIdx !== -1) {
        handlePlayRemoveAt(startRow, startCol);
        return;
      }
      if (activeLevelValues[startRow]?.[startCol] === 1) {
        const rect = { top: startRow, left: startCol, height: 1, width: 1 };
        const kept = currentPlayRects.filter((r) => !rectsOverlap(r, rect));
        const nextRects = [...kept, rect];
        const nextMoves = currentMoves + 1;
        setPlayRectsMap((prev) => ({ ...prev, [activeSessionKey]: nextRects }));
        setPlayMovesMap((prev) => ({ ...prev, [activeSessionKey]: nextMoves }));
        setStatus({ kind: "", text: "" });
        recordSolve(nextRects, nextMoves, currentElapsed);
      }
      return;
    }

    const rect = makeBoundsRect(startRow, startCol, endRow, endCol);
    const evalResult = evaluatePlayRect(
      rect,
      activeLevelValues,
      currentPlayRects
    );

    if (evalResult.hitsBlocked) {
      setStatus({
        kind: "error",
        text: "Rectangles cannot cover blocked cells.",
      });
    } else if (evalResult.clues.length === 0) {
      setStatus({
        kind: "error",
        text: "Each rectangle must cover a clue number.",
      });
    } else if (evalResult.clues.length > 1) {
      setStatus({
        kind: "error",
        text: "A rectangle can only contain one clue number.",
      });
    } else if (!evalResult.valid) {
      setStatus({
        kind: "error",
        text: `Rectangle is ${rect.height}×${rect.width} (${evalResult.area}), but the clue is ${evalResult.clues[0].value}.`,
      });
    } else {
      // Clear any overlapped older rectangles and place the new one
      const kept = currentPlayRects.filter((r) => !rectsOverlap(r, rect));
      const clearedCount = currentPlayRects.length - kept.length;
      const nextRects = [...kept, rect];
      const nextMoves = currentMoves + 1;
      setPlayRectsMap((prev) => ({ ...prev, [activeSessionKey]: nextRects }));
      setPlayMovesMap((prev) => ({ ...prev, [activeSessionKey]: nextMoves }));
      setStatus({
        kind: "",
        text:
          clearedCount > 0
            ? `Replaced ${clearedCount} overlapping rectangle${clearedCount === 1 ? "" : "s"}.`
            : "",
      });
      recordSolve(nextRects, nextMoves, currentElapsed);
    }
  };

  const solveActivePlayLevel = () =>
    solvePuzzle(
      collectClues(activeLevelValues),
      activePlayPuzzle.rows,
      activePlayPuzzle.cols,
      buildBlockedGrid(activeLevelValues)
    );

  const handlePlayHint = () => {
    const solution = solveActivePlayLevel();
    if (!solution) return;
    const sameRect = (a: Rect, b: Rect) =>
      a.top === b.top &&
      a.left === b.left &&
      a.height === b.height &&
      a.width === b.width;
    const missing = solution.find(
      (solRect) => !currentPlayRects.some((placed) => sameRect(placed, solRect))
    );
    if (!missing) return;

    const nextRects = [
      ...currentPlayRects.filter((placed) => !rectsOverlap(placed, missing)),
      missing,
    ];
    const nextMoves = currentMoves + 1;
    setPlayRectsMap((prev) => ({ ...prev, [activeSessionKey]: nextRects }));
    setPlayMovesMap((prev) => ({ ...prev, [activeSessionKey]: nextMoves }));
    setStatus({ kind: "", text: "Placed 1 hint rectangle." });
    recordSolve(nextRects, nextMoves, currentElapsed);
  };

  const handlePlayReveal = () => {
    const solution = solveActivePlayLevel();
    if (!solution) return;
    setPlayRevealedMap((prev) => ({ ...prev, [activeSessionKey]: true }));
    setPlayRectsMap((prev) => ({
      ...prev,
      [activeSessionKey]: solution.map((r) => ({ ...r })),
    }));
    setStatus({
      kind: "success",
      text: `Revealed solution for ${activePlayPuzzle.name}.`,
    });
  };

  const handleGenerateNewEndless = (
    diff: EndlessDifficulty = endlessDifficulty,
    incrementNumber = true
  ) => {
    const nextNum = incrementNumber ? endlessNumber + 1 : endlessNumber;
    const nextPuzzle = generateEndlessLevel(nextNum, diff);
    setEndlessNumber(nextNum);
    setEndlessLevel(nextPuzzle);
    setStatus({
      kind: "",
      text: `Generated ${nextPuzzle.name} (${nextPuzzle.meta}).`,
    });
  };

  const curatedIdx = CURATED_ORDER.indexOf(playLevelId);
  const canGoNext =
    isInfiniteActive ||
    (curatedIdx !== -1 && curatedIdx < CURATED_ORDER.length - 1);

  const handleNextLevel = () => {
    if (isInfiniteActive) {
      handleGenerateNewEndless(endlessDifficulty, true);
      return;
    }
    if (curatedIdx !== -1 && curatedIdx < CURATED_ORDER.length - 1) {
      const nextId = CURATED_ORDER[curatedIdx + 1];
      const nextLvl = PLAY_LEVELS[nextId];
      setPlayLevelId(nextId);
      setStatus({
        kind: "",
        text: `Loaded Level ${curatedIdx + 2} · ${nextLvl.name} (${nextLvl.meta}).`,
      });
    }
  };

  const solverClues = collectClues(values);
  const solverTotal = sumOfClues(solverClues);
  const solverPlayable = countPlayableCells(rows, cols, values);
  const solverBlocked = rows * cols - solverPlayable;

  return (
    <main className="mx-auto flex min-h-screen max-w-[1120px] flex-col justify-center px-5 py-4">
      <header className="mb-1.5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-3xl font-extrabold leading-none tracking-tight sm:text-4xl">
          Shikaku solver
        </h1>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant={highContrast ? "default" : "outline"}
            size="sm"
            onClick={toggleContrast}
            aria-pressed={highContrast}
            aria-label={
              highContrast
                ? "Disable high-contrast vivid colors"
                : "Enable high-contrast vivid colors"
            }
          >
            <Contrast className="size-4" />
            <span>{highContrast ? "Vivid: On" : "Vivid colors"}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleTheme}
            aria-pressed={theme === "dark"}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
          >
            {theme === "dark" ? (
              <Sun className="size-4" />
            ) : (
              <Moon className="size-4" />
            )}
            <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
          </Button>
        </div>
      </header>

      <p className="mb-4 max-w-[64ch] text-sm text-muted-foreground leading-snug transition-colors duration-350">
        {appMode === "play"
          ? "Drag to draw rectangles. Drawing over older boxes replaces them automatically; click a box to remove it."
          : "Type clues, block cutout cells, or press Ctrl+V to paste a game screenshot and auto-fill the board."}
      </p>

      <form
        className="grid items-start gap-6 lg:grid-cols-[auto_350px]"
        onSubmit={handleSolveSubmit}
        noValidate
      >
        <div className="min-w-0 [--board-w:calc(100vw-56px)] lg:[--board-w:calc(min(100vw,1120px)-436px)]">
          <ShikakuBoard
            appMode={appMode}
            editMode={editMode}
            highContrast={highContrast}
            rows={appMode === "play" ? activePlayPuzzle.rows : rows}
            cols={appMode === "play" ? activePlayPuzzle.cols : cols}
            values={appMode === "play" ? activeLevelValues : values}
            solvedRects={solvedRects}
            playRects={currentPlayRects}
            isPlaySolved={isPlaySolved}
            lowConfidenceSet={lowConfidenceCells}
            onCellChange={handleCellChange}
            onSetCellBlocked={handleSetCellBlocked}
            onPlayCommitDrag={handlePlayCommitDrag}
            onPlayRemoveAt={handlePlayRemoveAt}
          />
        </div>

        <Card className="w-full">
          <CardContent className="flex flex-col gap-3.5 p-4">
            <div
              className="grid grid-cols-2 gap-2"
              role="group"
              aria-label="Workspace mode"
            >
              <Button
                type="button"
                size="sm"
                variant={appMode === "solver" ? "default" : "outline"}
                aria-pressed={appMode === "solver"}
                onClick={() => {
                  setAppMode("solver");
                  setStatus({ kind: "", text: "" });
                }}
              >
                Solver
              </Button>
              <Button
                type="button"
                size="sm"
                variant={appMode === "play" ? "default" : "outline"}
                aria-pressed={appMode === "play"}
                onClick={() => {
                  setAppMode("play");
                  setStatus({ kind: "", text: "" });
                }}
              >
                Play
              </Button>
            </div>

            {appMode === "solver" ? (
              <div className="flex flex-col gap-3.5">
                <SolverPanel
                  rows={rows}
                  cols={cols}
                  editMode={editMode}
                  totalClues={solverTotal}
                  playableCells={solverPlayable}
                  blockedCells={solverBlocked}
                  autosaveNote={autosaveNote}
                  previousSummary={previousSummary}
                  onChangeSize={handleChangeSize}
                  onChangeEditMode={setEditMode}
                  onLoadPrevious={handleLoadPrevious}
                  onLoadExample={handleLoadExample}
                  onClearBoard={handleClearBoard}
                />

                <div className="flex flex-col gap-2 border-t border-border pt-3">
                  <div
                    className="grid grid-cols-2 gap-2"
                    role="tablist"
                    aria-label="Puzzle import and export tools"
                  >
                    <Button
                      type="button"
                      size="sm"
                      role="tab"
                      aria-selected={toolTab === "ocr"}
                      variant={toolTab === "ocr" ? "secondary" : "ghost"}
                      onClick={() => setToolTab("ocr")}
                    >
                      Screenshot OCR
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      role="tab"
                      aria-selected={toolTab === "io"}
                      variant={toolTab === "io" ? "secondary" : "ghost"}
                      onClick={() => setToolTab("io")}
                    >
                      Export &amp; import
                    </Button>
                  </div>

                  {toolTab === "ocr" ? (
                    <ScreenshotOcrCard
                      ocrBusy={ocrBusy}
                      previewUrl={ocrPreviewUrl}
                      onImageFile={(blob, label) =>
                        void handleImageBlob(blob, label)
                      }
                      onStatusMessage={setStatusMessage}
                    />
                  ) : (
                    <DataIoPanel
                      rows={rows}
                      cols={cols}
                      values={values}
                      onImportRawText={handleImportRawText}
                      onStatusMessage={setStatusMessage}
                    />
                  )}
                </div>
              </div>
            ) : (
              <PlayPanel
                playSubMode={playSubMode}
                levelId={playLevelId}
                endlessDifficulty={endlessDifficulty}
                endlessLevel={endlessLevel}
                completedLevels={completedLevels}
                solveLog={solveLog}
                placedCount={currentPlayRects.length}
                totalClues={activePlayPuzzle.clues.length}
                coveredCells={currentPlayCovered}
                playableArea={currentPlayableArea}
                elapsedSeconds={currentElapsed}
                moves={currentMoves}
                isSolved={isPlaySolved}
                canGoNext={canGoNext}
                onChangeSubMode={(tab) => {
                  setPlaySubMode(tab);
                  setStatus({ kind: "", text: "" });
                }}
                onSelectLevel={(level, idx) => {
                  setPlayLevelId(level.id);
                  setStatus({
                    kind: "",
                    text: `Loaded Level ${idx + 1} · ${level.name} (${level.meta}).`,
                  });
                }}
                onChangeEndlessDifficulty={(diff) => {
                  setEndlessDifficulty(diff);
                  handleGenerateNewEndless(diff, true);
                }}
                onGenerateNewEndless={() =>
                  handleGenerateNewEndless(endlessDifficulty, true)
                }
                onNextLevel={handleNextLevel}
                onUndo={() => {
                  if (currentPlayRects.length === 0) return;
                  setPlayRectsMap((prev) => ({
                    ...prev,
                    [activeSessionKey]: currentPlayRects.slice(0, -1),
                  }));
                  setPlayMovesMap((prev) => ({
                    ...prev,
                    [activeSessionKey]: currentMoves + 1,
                  }));
                  setStatus({ kind: "", text: "" });
                }}
                onReset={() => {
                  setPlayRectsMap((prev) => ({
                    ...prev,
                    [activeSessionKey]: [],
                  }));
                  setPlayMovesMap((prev) => ({
                    ...prev,
                    [activeSessionKey]: 0,
                  }));
                  setPlayTimeMap((prev) => ({
                    ...prev,
                    [activeSessionKey]: 0,
                  }));
                  setPlayRevealedMap((prev) => ({
                    ...prev,
                    [activeSessionKey]: false,
                  }));
                  setStatus({
                    kind: "",
                    text: `Reset ${activePlayPuzzle.name}.`,
                  });
                }}
                onHint={handlePlayHint}
                onReveal={handlePlayReveal}
                onClearLog={() => {
                  setSolveLog([]);
                  writeStoredJson(SOLVE_LOG_STORAGE_KEY, []);
                  setStatus({ kind: "", text: "Cleared solve history." });
                }}
              />
            )}

            <p
              role="status"
              className={cn(
                "min-h-[2.5em] text-xs leading-snug transition-colors duration-350",
                status.kind === "error" && "text-destructive",
                status.kind === "success" && "font-semibold text-[var(--ok)]"
              )}
            >
              {status.text}
            </p>
          </CardContent>
        </Card>
      </form>
    </main>
  );
}
