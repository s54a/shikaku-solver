import * as React from "react";
import {
  Check,
  ClipboardPaste,
  Copy,
  Download,
  Eye,
  FileText,
  ImagePlus,
  Lightbulb,
  Loader2,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { ShikakuBoard, evaluatePlayRect } from "@/components/shikaku-board";
import { extractPuzzleFromImage } from "@/lib/screenshot-ocr";
import {
  BLOCKED,
  LEVEL_39,
  MAX_SIZE,
  MIN_SIZE,
  PLAY_LEVELS,
  buildBlockedGrid,
  buildLevelValues,
  collectBlocked,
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
  serializePuzzleGridText,
  solvePuzzle,
  sumOfClues,
  type PlayLevel,
  type PuzzleData,
  type Rect,
} from "@/lib/shikaku";
import { cn } from "@/lib/utils";

const THEME_STORAGE_KEY = "shikaku-solver:theme";
const CURRENT_STORAGE_KEY = "shikaku-solver:current";
const PREVIOUS_STORAGE_KEY = "shikaku-solver:previous";
const COMPLETED_STORAGE_KEY = "shikaku-solver:completed";

interface StatusMessage {
  kind: "" | "error" | "success";
  text: string;
}

function readStoredSnapshot(key: string): PuzzleData | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return normalizePuzzleData(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeStoredJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy copy fallback.
    }
  }

  const probe = document.createElement("textarea");
  probe.value = text;
  probe.setAttribute("readonly", "");
  probe.style.position = "fixed";
  probe.style.opacity = "0";
  document.body.appendChild(probe);
  probe.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  document.body.removeChild(probe);
  return copied;
}

export function ShikakuApp() {
  const [theme, setTheme] = React.useState<"light" | "dark">("light");
  const [appMode, setAppMode] = React.useState<"solver" | "play">("solver");
  const [editMode, setEditMode] = React.useState<"clues" | "block">("clues");

  // Solver state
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

  // Text IO & Screenshot OCR UI state
  const [textIoOpen, setTextIoOpen] = React.useState(false);
  const [textIoValue, setTextIoValue] = React.useState("");
  const [ocrBusy, setOcrBusy] = React.useState(false);
  const [ocrPreviewUrl, setOcrPreviewUrl] = React.useState<string | null>(null);
  const [dropActive, setDropActive] = React.useState(false);

  // Play mode state
  const [playLevelId, setPlayLevelId] =
    React.useState<PlayLevel["id"]>("easy");
  const [playRectsByLevel, setPlayRectsByLevel] = React.useState<
    Record<PlayLevel["id"], Rect[]>
  >({
    easy: [],
    medium: [],
    hard: [],
  });
  const [playMovesByLevel, setPlayMovesByLevel] = React.useState<
    Record<PlayLevel["id"], number>
  >({
    easy: 0,
    medium: 0,
    hard: 0,
  });
  const [completedLevels, setCompletedLevels] = React.useState<
    Record<string, boolean>
  >({});

  const [status, setStatus] = React.useState<StatusMessage>({
    kind: "",
    text: "",
  });

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const imageInputRef = React.useRef<HTMLInputElement>(null);
  const textAreaRef = React.useRef<HTMLTextAreaElement>(null);

  // Hydrate theme, auto-saved board, previous snapshot, and completed levels on mount
  React.useEffect(() => {
    const docTheme =
      document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    setTheme(docTheme);

    const savedCurrent = readStoredSnapshot(CURRENT_STORAGE_KEY);
    if (savedCurrent) {
      setRows(savedCurrent.rows);
      setCols(savedCurrent.cols);
      setValues(savedCurrent.values);
      setAutosaveNote("Restored auto-saved board");
    }

    setPreviousSummary(readStoredSnapshot(PREVIOUS_STORAGE_KEY));

    try {
      const raw = localStorage.getItem(COMPLETED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          setCompletedLevels(parsed);
        }
      }
    } catch {
      // Ignore storage errors.
    }
  }, []);

  // Clean up object URL on unmount / change
  React.useEffect(() => {
    return () => {
      if (ocrPreviewUrl) URL.revokeObjectURL(ocrPreviewUrl);
    };
  }, [ocrPreviewUrl]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors.
    }
  };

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
    if (savePrevious) {
      archiveAsPrevious(rows, cols, values);
    }
    const nextValues = puzzle.values.map((r) => [...r]);
    setRows(puzzle.rows);
    setCols(puzzle.cols);
    setValues(nextValues);
    setSolvedRects(null);
    setLowConfidenceCells(
      new Set(lowConf.map(([r, c]) => `${r},${c}`))
    );
    persistCurrent(puzzle.rows, puzzle.cols, nextValues, note);
  };

  // ---- Screenshot OCR ----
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
        const mismatchNote =
          total === playable
            ? " Checksum matches — ready to solve!"
            : ` Clues sum to ${total}/${playable}; verify any highlighted cells.`;

        setStatus({
          kind: total === playable ? "success" : "",
          text: `Extracted ${result.rows}×${result.cols} board (${result.clueCount} clues${blockedPart}).${mismatchNote}`,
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

  // Global Ctrl+V / Cmd+V paste for screenshots
  React.useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === "TEXTAREA") return;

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

  const handlePasteImageButton = async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.clipboard ||
      typeof navigator.clipboard.read !== "function"
    ) {
      setStatus({
        kind: "",
        text: "Press Ctrl+V (or Cmd+V) anywhere on the page to paste a screenshot.",
      });
      return;
    }

    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        const imageType = item.types.find((t) => t.startsWith("image/"));
        if (imageType) {
          const blob = await item.getType(imageType);
          await handleImageBlob(blob, "clipboard image");
          return;
        }
      }
      setStatus({
        kind: "error",
        text: "No image found on clipboard. Copy a screenshot or press Ctrl+V.",
      });
    } catch {
      setStatus({
        kind: "",
        text: "Press Ctrl+V (or Cmd+V) directly on the page to paste your screenshot.",
      });
    }
  };

  // ---- Solver actions ----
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

  const changeSize = (rowDelta: number, colDelta: number) => {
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

    const solution = solvePuzzle(
      clues,
      rows,
      cols,
      buildBlockedGrid(values)
    );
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

  // ---- Export & Import ----
  const importFromRawText = (rawText: string, sourceLabel: string) => {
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

  const handleCopyJson = async () => {
    const json = JSON.stringify(createSnapshot(rows, cols, values), null, 2);
    const ok = await copyTextToClipboard(json);
    if (ok) {
      setStatus({ kind: "success", text: "Copied puzzle JSON to clipboard." });
    } else {
      setTextIoOpen(true);
      setTextIoValue(json);
      setStatus({
        kind: "error",
        text: "Clipboard write is blocked—copy the JSON from the text box below.",
      });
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
    setStatus({ kind: "success", text: `Downloaded ${filename}.` });
  };

  const handlePasteTextClipboard = async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.clipboard?.readText
    ) {
      setTextIoOpen(true);
      setTextIoValue("");
      setTimeout(() => textAreaRef.current?.focus(), 0);
      setStatus({
        kind: "error",
        text: "Clipboard reading is unavailable—paste puzzle text below and click Load text.",
      });
      return;
    }

    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setStatus({ kind: "error", text: "Clipboard is empty." });
        return;
      }
      importFromRawText(text, "clipboard");
    } catch {
      setTextIoOpen(true);
      setTextIoValue("");
      setTimeout(() => textAreaRef.current?.focus(), 0);
      setStatus({
        kind: "error",
        text: "Clipboard permission was denied—paste puzzle text below and click Load text.",
      });
    }
  };

  const handleCopyGridText = async () => {
    const gridText = serializePuzzleGridText(values);
    setTextIoValue(gridText);
    const ok = await copyTextToClipboard(gridText);
    setStatus({
      kind: ok ? "success" : "error",
      text: ok
        ? "Copied grid text to clipboard."
        : "Clipboard write is blocked—copy the grid text from the box.",
    });
  };

  // ---- Play Mode Actions ----
  const currentLevel = PLAY_LEVELS[playLevelId];
  const currentLevelValues = React.useMemo(
    () => buildLevelValues(currentLevel),
    [currentLevel]
  );
  const currentPlayRects = playRectsByLevel[playLevelId];
  const currentPlayCovered = currentPlayRects.reduce(
    (sum, r) => sum + r.height * r.width,
    0
  );
  const currentPlayableArea =
    currentLevel.rows * currentLevel.cols - currentLevel.blocked.length;
  const isPlaySolved =
    currentPlayRects.length === currentLevel.clues.length &&
    currentPlayCovered === currentPlayableArea;

  const markPlaySolvedIfComplete = (nextRects: Rect[], nextMoves: number) => {
    const covered = nextRects.reduce((s, r) => s + r.height * r.width, 0);
    if (
      nextRects.length === currentLevel.clues.length &&
      covered === currentPlayableArea
    ) {
      setCompletedLevels((prev) => {
        const updated = { ...prev, [currentLevel.id]: true };
        writeStoredJson(COMPLETED_STORAGE_KEY, updated);
        return updated;
      });
      setStatus({
        kind: "success",
        text: `Solved ${currentLevel.name} in ${nextMoves} move${nextMoves === 1 ? "" : "s"}!`,
      });
    }
  };

  const handlePlayRemoveAt = (row: number, col: number) => {
    const idx = currentPlayRects.findIndex((r) => containsCell(r, row, col));
    if (idx === -1) return;
    const nextRects = currentPlayRects.filter((_, i) => i !== idx);
    const nextMoves = playMovesByLevel[playLevelId] + 1;
    setPlayRectsByLevel((prev) => ({ ...prev, [playLevelId]: nextRects }));
    setPlayMovesByLevel((prev) => ({ ...prev, [playLevelId]: nextMoves }));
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
      if (currentLevelValues[startRow]?.[startCol] === 1) {
        const nextRects = [
          ...currentPlayRects,
          { top: startRow, left: startCol, height: 1, width: 1 },
        ];
        const nextMoves = playMovesByLevel[playLevelId] + 1;
        setPlayRectsByLevel((prev) => ({ ...prev, [playLevelId]: nextRects }));
        setPlayMovesByLevel((prev) => ({ ...prev, [playLevelId]: nextMoves }));
        setStatus({ kind: "", text: "" });
        markPlaySolvedIfComplete(nextRects, nextMoves);
      }
      return;
    }

    const rect = makeBoundsRect(startRow, startCol, endRow, endCol);
    const evalResult = evaluatePlayRect(
      rect,
      currentLevelValues,
      currentPlayRects
    );

    if (evalResult.hitsBlocked) {
      setStatus({
        kind: "error",
        text: "Rectangles cannot cover blocked cells.",
      });
    } else if (evalResult.overlaps) {
      setStatus({
        kind: "error",
        text: "Rectangles cannot overlap. Click an existing rectangle to remove it.",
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
      const nextRects = [...currentPlayRects, rect];
      const nextMoves = playMovesByLevel[playLevelId] + 1;
      setPlayRectsByLevel((prev) => ({ ...prev, [playLevelId]: nextRects }));
      setPlayMovesByLevel((prev) => ({ ...prev, [playLevelId]: nextMoves }));
      setStatus({ kind: "", text: "" });
      markPlaySolvedIfComplete(nextRects, nextMoves);
    }
  };

  const solveActivePlayLevel = () => {
    const clues = collectClues(currentLevelValues);
    return solvePuzzle(
      clues,
      currentLevel.rows,
      currentLevel.cols,
      buildBlockedGrid(currentLevelValues)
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
    const nextMoves = playMovesByLevel[playLevelId] + 1;
    setPlayRectsByLevel((prev) => ({ ...prev, [playLevelId]: nextRects }));
    setPlayMovesByLevel((prev) => ({ ...prev, [playLevelId]: nextMoves }));
    setStatus({ kind: "", text: "Placed 1 hint rectangle." });
    markPlaySolvedIfComplete(nextRects, nextMoves);
  };

  const handlePlayReveal = () => {
    const solution = solveActivePlayLevel();
    if (!solution) return;
    setPlayRectsByLevel((prev) => ({
      ...prev,
      [playLevelId]: solution.map((r) => ({ ...r })),
    }));
    setStatus({
      kind: "success",
      text: `Revealed solution for ${currentLevel.name}.`,
    });
  };

  // Active board metrics
  const solverClues = collectClues(values);
  const solverTotal = sumOfClues(solverClues);
  const solverPlayable = countPlayableCells(rows, cols, values);
  const solverBlocked = rows * cols - solverPlayable;

  const activeRows = appMode === "play" ? currentLevel.rows : rows;
  const activeCols = appMode === "play" ? currentLevel.cols : cols;
  const activeValues = appMode === "play" ? currentLevelValues : values;

  return (
    <main className="mx-auto max-w-[1080px] px-5 py-8 pb-16">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="m-0 text-4xl font-extrabold leading-none tracking-tight sm:text-5xl">
            Shikaku solver
          </h1>
        </div>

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
          {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
        </Button>
      </header>

      <p className="mb-8 max-w-[56ch] text-muted-foreground leading-relaxed theme-surface">
        {appMode === "play"
          ? "Drag across cells to draw rectangles matching each clue. Click a placed rectangle to remove it."
          : "Type clues, block cutout cells, or press Ctrl+V to paste a game screenshot and auto-fill the board."}
      </p>

      <form
        className="grid items-start gap-8 lg:grid-cols-[auto_minmax(300px,360px)]"
        onSubmit={handleSolveSubmit}
        noValidate
      >
        <div className="overflow-x-auto pb-2">
          <ShikakuBoard
            appMode={appMode}
            editMode={editMode}
            rows={activeRows}
            cols={activeCols}
            values={activeValues}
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
          <CardContent className="flex flex-col gap-5 pt-4">
            {/* Workspace mode switch */}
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
              <div className="flex flex-col gap-5">
                {/* Dimensions */}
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
                        onClick={() => changeSize(-1, 0)}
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
                        onClick={() => changeSize(1, 0)}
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
                        onClick={() => changeSize(0, -1)}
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
                        onClick={() => changeSize(0, 1)}
                        aria-label="More columns"
                      >
                        <Plus className="size-4" />
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Edit mode */}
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
                      onClick={() => setEditMode("clues")}
                    >
                      Enter clues
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={editMode === "block" ? "default" : "outline"}
                      aria-pressed={editMode === "block"}
                      onClick={() => setEditMode("block")}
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

                {/* Totals + autosave */}
                <div className="flex flex-col gap-1">
                  <p
                    className={cn(
                      "text-sm tabular-nums text-muted-foreground theme-surface",
                      solverPlayable > 0 &&
                        solverTotal === solverPlayable &&
                        "font-semibold text-[var(--ok)]"
                    )}
                  >
                    {solverBlocked > 0
                      ? `Clues add up to ${solverTotal} of ${solverPlayable} playable cells (${solverBlocked} blocked).`
                      : `Clues add up to ${solverTotal} of ${solverPlayable} cells.`}
                  </p>
                  <p
                    className="text-xs text-muted-foreground"
                    aria-live="polite"
                  >
                    {autosaveNote}
                  </p>
                </div>

                {/* Primary Solver Actions */}
                <div className="flex flex-col gap-2">
                  <Button type="submit" variant="default">
                    Solve
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!previousSummary}
                    onClick={handleLoadPrevious}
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
                      onClick={handleLoadExample}
                    >
                      Load example
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleClearBoard}
                    >
                      <Trash2 className="size-3.5" />
                      Clear board
                    </Button>
                  </div>
                </div>

                {/* Screenshot OCR Import */}
                <div
                  className={cn(
                    "theme-surface flex flex-col gap-2 rounded-lg border-2 border-dashed p-3",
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
                      void handleImageBlob(file, file.name);
                    }
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">
                      Screenshot OCR
                    </span>
                    <Badge variant="secondary">Offline WASM</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground leading-snug">
                    Paste a game screenshot (<kbd className="font-mono font-semibold">Ctrl+V</kbd>) or drop an image to auto-fill the grid.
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
                    hidden
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      if (file) void handleImageBlob(file, file.name);
                    }}
                  />
                  {ocrPreviewUrl && (
                    <div className="mt-1 flex items-center gap-2">
                      <img
                        src={ocrPreviewUrl}
                        alt="Uploaded puzzle screenshot preview"
                        className="h-14 w-auto rounded border border-border object-contain"
                      />
                      <span className="text-xs text-muted-foreground">
                        Amber cells (if any) had lower OCR confidence.
                      </span>
                    </div>
                  )}
                </div>

                {/* Export & Import */}
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-semibold">
                    Export &amp; import
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleCopyJson}
                    >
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
                          JSON.stringify(
                            createSnapshot(rows, cols, values),
                            null,
                            2
                          )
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
                        importFromRawText(content, file.name);
                      } catch {
                        setStatus({
                          kind: "error",
                          text: `Failed to read ${file.name}.`,
                        });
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
                          onClick={() => importFromRawText(textIoValue, "text")}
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
              </div>
            ) : (
              /* Play Mode Panel */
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
                    {(Object.values(PLAY_LEVELS) as PlayLevel[]).map(
                      (level, idx) => {
                        const isSelected = playLevelId === level.id;
                        const isDone = Boolean(completedLevels[level.id]);
                        return (
                          <Button
                            key={level.id}
                            type="button"
                            size="sm"
                            variant={isSelected ? "default" : "outline"}
                            className="justify-between w-full"
                            aria-pressed={isSelected}
                            onClick={() => {
                              setPlayLevelId(level.id);
                              setStatus({
                                kind: "",
                                text: `Loaded Level ${idx + 1} · ${level.name} (${level.meta}).`,
                              });
                            }}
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
                      }
                    )}
                  </div>
                </div>

                <p
                  className={cn(
                    "text-sm tabular-nums text-muted-foreground theme-surface",
                    isPlaySolved && "font-semibold text-[var(--ok)]"
                  )}
                >
                  Placed {currentPlayRects.length} of{" "}
                  {currentLevel.clues.length} rectangles · {currentPlayCovered}{" "}
                  / {currentPlayableArea} cells.
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={currentPlayRects.length === 0}
                    onClick={() => {
                      if (currentPlayRects.length === 0) return;
                      setPlayRectsByLevel((prev) => ({
                        ...prev,
                        [playLevelId]: prev[playLevelId].slice(0, -1),
                      }));
                      setPlayMovesByLevel((prev) => ({
                        ...prev,
                        [playLevelId]: prev[playLevelId] + 1,
                      }));
                      setStatus({ kind: "", text: "" });
                    }}
                  >
                    <Undo2 className="size-3.5" />
                    Undo
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPlayRectsByLevel((prev) => ({
                        ...prev,
                        [playLevelId]: [],
                      }));
                      setPlayMovesByLevel((prev) => ({
                        ...prev,
                        [playLevelId]: 0,
                      }));
                      setStatus({
                        kind: "",
                        text: `Reset ${currentLevel.name}.`,
                      });
                    }}
                  >
                    <RotateCcw className="size-3.5" />
                    Reset level
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handlePlayHint}
                  >
                    <Lightbulb className="size-3.5" />
                    Hint
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handlePlayReveal}
                  >
                    <Eye className="size-3.5" />
                    Reveal
                  </Button>
                </div>
              </div>
            )}

            {/* Shared status line */}
            <p
              role="status"
              className={cn(
                "min-h-[3.5em] text-sm leading-snug theme-surface",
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
