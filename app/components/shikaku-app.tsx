import * as React from "react";
import { Contrast, Moon, Play, Sun, Wrench } from "lucide-react";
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
  buildBlockedGrid,
  collectClues,
  collectMysteries,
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

const DEFAULT_DIFF_NUMS: Record<EndlessDifficulty, number> = {
  easy: 1,
  medium: 1,
  hard: 1,
  "very-hard": 1,
};

const DEFAULT_SOLVED_COUNTS: Record<EndlessDifficulty, number> = {
  easy: 0,
  medium: 0,
  hard: 0,
  "very-hard": 0,
};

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

  // Infinite Play state per difficulty
  const [playSubMode, setPlaySubMode] = React.useState<PlaySubMode>("play");
  const [difficulty, setDifficulty] = React.useState<EndlessDifficulty>("easy");
  const [levelNumByDiff, setLevelNumByDiff] = React.useState<
    Record<EndlessDifficulty, number>
  >(DEFAULT_DIFF_NUMS);
  const [levelByDiff, setLevelByDiff] = React.useState<
    Partial<Record<EndlessDifficulty, GeneratedLevel>>
  >({});
  const [solvedCounts, setSolvedCounts] = React.useState<
    Record<EndlessDifficulty, number>
  >(DEFAULT_SOLVED_COUNTS);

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
  const [playLoggedMap, setPlayLoggedMap] = React.useState<
    Record<string, boolean>
  >({});
  const [playStartedMap, setPlayStartedMap] = React.useState<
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
    setSolveLog(readStoredJson(SOLVE_LOG_STORAGE_KEY, []));

    const savedCounts = readStoredJson<Record<string, number | boolean>>(
      COMPLETED_STORAGE_KEY,
      {}
    );
    setSolvedCounts({
      easy: Number(savedCounts.easy) || 0,
      medium: Number(savedCounts.medium) || 0,
      hard: Number(savedCounts.hard) || 0,
      "very-hard": Number(savedCounts["very-hard"]) || 0,
    });
  }, []);

  React.useEffect(() => {
    return () => {
      if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl);
    };
  }, [ocrPreviewUrl]);

  // Generate first puzzle for the active difficulty lazily on client
  React.useEffect(() => {
    if (appMode === "play" && !levelByDiff[difficulty]) {
      const num = levelNumByDiff[difficulty];
      const generated = generateEndlessLevel(num, difficulty);
      setLevelByDiff((prev) => ({ ...prev, [difficulty]: generated }));
    }
  }, [appMode, difficulty, levelByDiff, levelNumByDiff]);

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

        const clues = collectClues(result.values);
        const mysteries = collectMysteries(result.values);
        const playable = countPlayableCells(
          result.rows,
          result.cols,
          result.values
        );
        const total = sumOfClues(clues);
        const mysteryPart =
          mysteries.length > 0 ? `, ${mysteries.length} ?` : "";
        const blockedPart =
          result.blockedCount > 0 ? `, ${result.blockedCount} blocked` : "";
        const canSolve =
          playable > 0 &&
          clues.length + mysteries.length > 0 &&
          (mysteries.length > 0
            ? total + mysteries.length <= playable
            : total === playable);

        if (canSolve) {
          const solution = solvePuzzle(
            clues,
            result.rows,
            result.cols,
            buildBlockedGrid(result.values),
            mysteries
          );
          if (solution) {
            setSolvedRects(solution);
            setLowConfidenceCells(new Set());
            const mysteryValues =
              mysteries.length > 0
                ? ` (? = ${solution
                    .slice(clues.length)
                    .map((r) => r.height * r.width)
                    .join(", ")})`
                : "";
            setStatus({
              kind: "success",
              text: `Extracted ${result.rows}×${result.cols} board (${result.clueCount} clues${mysteryPart}${blockedPart}) and solved with ${solution.length} rectangles${mysteryValues}.`,
            });
          } else {
            setStatus({
              kind: "error",
              text: `Extracted ${result.rows}×${result.cols} board (${result.clueCount} clues${mysteryPart}${blockedPart}). No arrangement fits — verify any highlighted cells.`,
            });
          }
        } else {
          setStatus({
            kind: "",
            text: `Extracted ${result.rows}×${result.cols} board (${result.clueCount} clues${mysteryPart}${blockedPart}). Clues sum to ${total}/${playable}; verify any highlighted cells.`,
          });
        }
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
    const mysteries = collectMysteries(values);
    const total = sumOfClues(clues);
    const playable = countPlayableCells(rows, cols, values);

    if (playable === 0) {
      setStatus({
        kind: "error",
        text: "All cells are blocked. Unblock some cells before solving.",
      });
      return;
    }
    if (clues.length + mysteries.length === 0) {
      setStatus({ kind: "error", text: "Add at least one clue before solving." });
      return;
    }
    if (mysteries.length === 0 && total !== playable) {
      setStatus({
        kind: "error",
        text: `The clues add up to ${total}, but this board has ${playable} playable cells. Re-check the numbers or blocked cells.`,
      });
      return;
    }
    if (mysteries.length > 0 && total + mysteries.length > playable) {
      setStatus({
        kind: "error",
        text: `The known clues add up to ${total} with ${mysteries.length} mystery clues, exceeding ${playable} playable cells.`,
      });
      return;
    }

    const solution = solvePuzzle(
      clues,
      rows,
      cols,
      buildBlockedGrid(values),
      mysteries
    );
    if (!solution) {
      setStatus({
        kind: "error",
        text: "No arrangement fits these clues. One number, mystery, or blocked cell is probably misplaced.",
      });
      return;
    }

    setSolvedRects(solution);
    setLowConfidenceCells(new Set());
    const mysteryValues =
      mysteries.length > 0
        ? ` (? = ${solution
            .slice(clues.length)
            .map((r) => r.height * r.width)
            .join(", ")})`
        : "";
    setStatus({
      kind: "success",
      text: `Solved with ${solution.length} rectangles${mysteryValues}.`,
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

  // ---- Active Infinite Play Level ----
  const currentLevel = levelByDiff[difficulty] ?? null;
  const activeLevelNum = levelNumByDiff[difficulty];
  const activeSessionKey = `${difficulty}:${activeLevelNum}`;

  const activeLevelValues = React.useMemo(
    () => (currentLevel ? getLevelValues(currentLevel) : makeGrid(6, 6, 0)),
    [currentLevel]
  );

  const currentPlayRects = playRectsMap[activeSessionKey] ?? [];
  const currentMoves = playMovesMap[activeSessionKey] ?? 0;
  const currentElapsed = playTimeMap[activeSessionKey] ?? 0;
  const isRevealed = Boolean(playRevealedMap[activeSessionKey]);
  const isPlayStarted = Boolean(playStartedMap[activeSessionKey]);

  const currentPlayCovered = currentPlayRects.reduce(
    (sum, r) => sum + r.height * r.width,
    0
  );
  const currentPlayableArea = currentLevel
    ? currentLevel.rows * currentLevel.cols - currentLevel.blocked.length
    : 0;
  const isPlaySolved = Boolean(
    currentLevel &&
      currentPlayRects.length === currentLevel.clues.length &&
      currentPlayCovered === currentPlayableArea
  );

  // Live timer in Play mode only after the player clicks Start / Resume
  React.useEffect(() => {
    if (
      appMode !== "play" ||
      playSubMode === "log" ||
      !currentLevel ||
      !isPlayStarted ||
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
  }, [
    appMode,
    playSubMode,
    currentLevel,
    isPlayStarted,
    isPlaySolved,
    isRevealed,
    activeSessionKey,
  ]);

  const recordSolve = (
    nextRects: Rect[],
    nextMoves: number,
    secondsSnapshot: number
  ) => {
    if (!currentLevel) return;
    const covered = nextRects.reduce((s, r) => s + r.height * r.width, 0);
    if (
      nextRects.length !== currentLevel.clues.length ||
      covered !== currentPlayableArea
    ) {
      return;
    }

    if (!playLoggedMap[activeSessionKey]) {
      setPlayLoggedMap((prev) => ({ ...prev, [activeSessionKey]: true }));
      setSolvedCounts((prev) => {
        const updated = { ...prev, [difficulty]: prev[difficulty] + 1 };
        writeStoredJson(COMPLETED_STORAGE_KEY, updated);
        return updated;
      });

      const entry: SolveLogEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        levelName: currentLevel.name,
        meta: currentLevel.meta,
        timeSeconds: secondsSnapshot,
        moves: nextMoves,
        solvedAt: new Date().toISOString(),
      };

      setSolveLog((prev) => {
        const updated = [entry, ...prev].slice(0, 50);
        writeStoredJson(SOLVE_LOG_STORAGE_KEY, updated);
        return updated;
      });
    }

    setStatus({
      kind: "success",
      text: `Solved ${currentLevel.name} in ${formatDuration(secondsSnapshot)} (${nextMoves} move${nextMoves === 1 ? "" : "s"})!`,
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
    if (!currentLevel) return;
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

  const solveActivePlayLevel = () => {
    if (!currentLevel) return null;
    return solvePuzzle(
      collectClues(activeLevelValues),
      currentLevel.rows,
      currentLevel.cols,
      buildBlockedGrid(activeLevelValues)
    );
  };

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
    if (!currentLevel) return;
    const solution = solveActivePlayLevel();
    if (!solution) return;
    setPlayRevealedMap((prev) => ({ ...prev, [activeSessionKey]: true }));
    setPlayRectsMap((prev) => ({
      ...prev,
      [activeSessionKey]: solution.map((r) => ({ ...r })),
    }));
    setStatus({
      kind: "success",
      text: `Revealed solution for ${currentLevel.name}.`,
    });
  };

  const handleStartPlay = () => {
    if (!currentLevel) return;
    setPlayStartedMap((prev) => ({ ...prev, [activeSessionKey]: true }));
    setStatus({
      kind: "",
      text: `Started ${currentLevel.name} (${currentLevel.meta}).`,
    });
  };

  const handleNextPuzzle = () => {
    const nextNum = activeLevelNum + 1;
    const nextPuzzle = generateEndlessLevel(nextNum, difficulty);
    const nextKey = `${difficulty}:${nextNum}`;
    const shouldAutoStart = isPlayStarted || isPlaySolved || isRevealed;
    setLevelNumByDiff((prev) => ({ ...prev, [difficulty]: nextNum }));
    setLevelByDiff((prev) => ({ ...prev, [difficulty]: nextPuzzle }));
    if (shouldAutoStart) {
      setPlayStartedMap((prev) => ({ ...prev, [nextKey]: true }));
    }
    setStatus({
      kind: "",
      text: shouldAutoStart
        ? `Started ${nextPuzzle.name} (${nextPuzzle.meta}).`
        : `Ready: ${nextPuzzle.name} (${nextPuzzle.meta}). Press Start game to begin.`,
    });
  };

  const handleSelectDifficulty = (nextDiff: EndlessDifficulty) => {
    setDifficulty(nextDiff);
    if (!levelByDiff[nextDiff]) {
      const num = levelNumByDiff[nextDiff];
      const nextPuzzle = generateEndlessLevel(num, nextDiff);
      setLevelByDiff((prev) => ({ ...prev, [nextDiff]: nextPuzzle }));
      setStatus({
        kind: "",
        text: `Selected ${nextPuzzle.name} (${nextPuzzle.meta}). Press Start game when ready.`,
      });
    } else {
      const existing = levelByDiff[nextDiff]!;
      const nextKey = `${nextDiff}:${levelNumByDiff[nextDiff]}`;
      const started = Boolean(playStartedMap[nextKey]);
      setStatus({
        kind: "",
        text: started
          ? `Switched to ${existing.name} (${existing.meta}).`
          : `Selected ${existing.name} (${existing.meta}). Press Start game when ready.`,
      });
    }
  };

  const solverClues = collectClues(values);
  const solverMysteries = collectMysteries(values);
  const solverTotal = sumOfClues(solverClues);
  const solverPlayable = countPlayableCells(rows, cols, values);
  const solverBlocked = rows * cols - solverPlayable;

  return (
    <main className="mx-auto flex min-h-screen max-w-[1120px] flex-col justify-start px-3 py-3 sm:px-5 sm:py-4 lg:justify-center">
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
          ? "Pick any difficulty for endless unique puzzles. Drag over older boxes to replace them; click a box to remove it."
          : "Type clues, block cutout cells, or press Ctrl+V to paste a game screenshot and auto-fill the board."}
      </p>

      <form
        className="grid items-start gap-4 sm:gap-6 lg:grid-cols-[auto_350px]"
        onSubmit={handleSolveSubmit}
        noValidate
      >
        <div className="mx-auto min-w-0 lg:mx-0 [--board-w:calc(100vw-32px)] [--board-max-cell:60px] [--board-h-cap:100svh] lg:[--board-w:calc(min(100vw,1120px)-436px)] lg:[--board-max-cell:48px] lg:[--board-h-cap:calc(100dvh-165px)]">
          <ShikakuBoard
            appMode={appMode}
            editMode={editMode}
            highContrast={highContrast}
            rows={appMode === "play" && currentLevel ? currentLevel.rows : rows}
            cols={appMode === "play" && currentLevel ? currentLevel.cols : cols}
            values={appMode === "play" ? activeLevelValues : values}
            solvedRects={solvedRects}
            playRects={currentPlayRects}
            isPlaySolved={isPlaySolved}
            isPlayStarted={isPlayStarted}
            playLevelLabel={currentLevel?.name}
            playLevelMeta={currentLevel?.meta}
            hasPlayProgress={currentElapsed > 0 || currentMoves > 0}
            onStartPlay={handleStartPlay}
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
                  if (appMode === "play" && isPlayStarted && !isPlaySolved && !isRevealed) {
                    setPlayStartedMap((prev) => ({
                      ...prev,
                      [activeSessionKey]: false,
                    }));
                  }
                  setAppMode("solver");
                  setStatus({ kind: "", text: "" });
                }}
              >
                <Wrench className="size-3.5" />
                Solver
              </Button>
              <Button
                type="button"
                size="sm"
                variant={appMode === "play" ? "default" : "outline"}
                aria-pressed={appMode === "play"}
                onClick={() => {
                  if (!levelByDiff[difficulty]) {
                    const num = levelNumByDiff[difficulty];
                    const generated = generateEndlessLevel(num, difficulty);
                    setLevelByDiff((prev) => ({
                      ...prev,
                      [difficulty]: generated,
                    }));
                  }
                  setAppMode("play");
                  setStatus({
                    kind: "",
                    text: isPlayStarted
                      ? "Play mode active."
                      : "Play mode ready — pick a difficulty and press Start game.",
                  });
                }}
              >
                <Play className="size-3.5 fill-current" />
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
                  mysteryCount={solverMysteries.length}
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
                difficulty={difficulty}
                currentLevel={currentLevel}
                solvedCounts={solvedCounts}
                solveLog={solveLog}
                placedCount={currentPlayRects.length}
                totalClues={currentLevel ? currentLevel.clues.length : 0}
                coveredCells={currentPlayCovered}
                playableArea={currentPlayableArea}
                elapsedSeconds={currentElapsed}
                moves={currentMoves}
                isStarted={isPlayStarted}
                isSolved={isPlaySolved}
                onChangeSubMode={(tab) => {
                  setPlaySubMode(tab);
                  setStatus({ kind: "", text: "" });
                }}
                onSelectDifficulty={handleSelectDifficulty}
                onStartGame={handleStartPlay}
                onNextPuzzle={handleNextPuzzle}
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
                  if (!currentLevel) return;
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
                    text: `Reset ${currentLevel.name}.`,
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
