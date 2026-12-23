import * as React from "react";
import { Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  BLOCKED,
  MYSTERY,
  REGION_COLORS,
  VIVID_REGION_COLORS,
  containsCell,
  forEachCell,
  makeBoundsRect,
  pickColors,
  rectsOverlap,
  type Rect,
} from "@/lib/shikaku";
import { cn } from "@/lib/utils";

const ARROW_MOVES: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

export interface PlayRectEvaluation {
  hitsBlocked: boolean;
  overlaps: boolean;
  clues: { row: number; col: number; value: number }[];
  area: number;
  valid: boolean;
}

export function evaluatePlayRect(
  rect: Rect,
  boardValues: number[][],
  existingRects: Rect[]
): PlayRectEvaluation {
  let hitsBlocked = false;
  const clues: { row: number; col: number; value: number }[] = [];

  forEachCell(rect, (row, col) => {
    const val = boardValues[row][col];
    if (val === BLOCKED) hitsBlocked = true;
    else if (val > 0 || val === MYSTERY) clues.push({ row, col, value: val });
  });

  const overlaps = existingRects.some((r) => rectsOverlap(rect, r));
  const area = rect.height * rect.width;
  const valid =
    !hitsBlocked &&
    clues.length === 1 &&
    (clues[0].value === MYSTERY || clues[0].value === area);

  return { hitsBlocked, overlaps, clues, area, valid };
}

function rectHitsBlocked(rect: Rect, boardValues: number[][]) {
  for (let row = rect.top; row < rect.top + rect.height; row++) {
    for (let col = rect.left; col < rect.left + rect.width; col++) {
      if (boardValues[row]?.[col] === BLOCKED) return true;
    }
  }
  return false;
}

interface ShikakuBoardProps {
  appMode: "solver" | "play";
  editMode: "clues" | "block";
  highContrast: boolean;
  rows: number;
  cols: number;
  values: number[][];
  solvedRects: Rect[] | null;
  playRects: Rect[];
  isPlaySolved: boolean;
  isPlayStarted?: boolean;
  playLevelLabel?: string;
  playLevelMeta?: string;
  hasPlayProgress?: boolean;
  onStartPlay?: () => void;
  lowConfidenceSet?: Set<string>;
  onCellChange: (row: number, col: number, value: number) => void;
  onSetCellBlocked: (row: number, col: number, shouldBlock: boolean) => void;
  onPlayCommitDrag: (
    startRow: number,
    startCol: number,
    endRow: number,
    endCol: number
  ) => void;
  onPlayRemoveAt: (row: number, col: number) => void;
}

export function ShikakuBoard({
  appMode,
  editMode,
  highContrast,
  rows,
  cols,
  values,
  solvedRects,
  playRects,
  isPlaySolved,
  isPlayStarted = true,
  playLevelLabel,
  playLevelMeta,
  hasPlayProgress = false,
  onStartPlay,
  lowConfidenceSet,
  onCellChange,
  onSetCellBlocked,
  onPlayCommitDrag,
  onPlayRemoveAt,
}: ShikakuBoardProps) {
  const cellsRef = React.useRef<HTMLDivElement>(null);
  const [previewRect, setPreviewRect] = React.useState<Rect | null>(null);

  const dragBlockRef = React.useRef<{
    active: boolean;
    pointerId: number | null;
    block: boolean;
  }>({ active: false, pointerId: null, block: true });

  const playDragRef = React.useRef<{
    active: boolean;
    pointerId: number | null;
    startRow: number;
    startCol: number;
    endRow: number;
    endCol: number;
  }>({
    active: false,
    pointerId: null,
    startRow: 0,
    startCol: 0,
    endRow: 0,
    endCol: 0,
  });

  const latestRef = React.useRef({
    rows,
    cols,
    values,
    onSetCellBlocked,
    onPlayCommitDrag,
  });
  latestRef.current = { rows, cols, values, onSetCellBlocked, onPlayCommitDrag };

  React.useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      if (
        playDragRef.current.active &&
        event.pointerId === playDragRef.current.pointerId
      ) {
        const container = cellsRef.current;
        if (!container) return;
        const box = container.getBoundingClientRect();
        if (box.width <= 0 || box.height <= 0) return;

        const { rows: curRows, cols: curCols, values: curValues } = latestRef.current;
        const clampedX = Math.min(
          box.right - 0.5,
          Math.max(box.left + 0.5, event.clientX)
        );
        const clampedY = Math.min(
          box.bottom - 0.5,
          Math.max(box.top + 0.5, event.clientY)
        );
        const rRaw = Math.min(
          curRows - 1,
          Math.max(0, Math.floor(((clampedY - box.top) / box.height) * curRows))
        );
        const cRaw = Math.min(
          curCols - 1,
          Math.max(0, Math.floor(((clampedX - box.left) / box.width) * curCols))
        );

        const { startRow, startCol, endRow, endCol } = playDragRef.current;
        const candidates: [number, number][] = [
          [rRaw, cRaw],
          [rRaw, endCol],
          [endRow, cRaw],
        ];

        let chosen: [number, number] | null = null;
        for (const [cr, cc] of candidates) {
          if (curValues[cr]?.[cc] === BLOCKED) continue;
          const rect = makeBoundsRect(startRow, startCol, cr, cc);
          if (!rectHitsBlocked(rect, curValues)) {
            chosen = [cr, cc];
            break;
          }
        }

        if (!chosen) return;
        const [nextRow, nextCol] = chosen;
        if (nextRow !== endRow || nextCol !== endCol) {
          playDragRef.current.endRow = nextRow;
          playDragRef.current.endCol = nextCol;
          setPreviewRect(makeBoundsRect(startRow, startCol, nextRow, nextCol));
        }
        return;
      }

      if (
        dragBlockRef.current.active &&
        event.pointerId === dragBlockRef.current.pointerId
      ) {
        const el = document.elementFromPoint(event.clientX, event.clientY);
        const cell = el?.closest?.(".cell") as HTMLElement | null;
        if (!cell || !cellsRef.current?.contains(cell)) return;
        const r = Number(cell.dataset.row);
        const c = Number(cell.dataset.col);
        latestRef.current.onSetCellBlocked(r, c, dragBlockRef.current.block);
      }
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (
        playDragRef.current.active &&
        event.pointerId === playDragRef.current.pointerId
      ) {
        const { startRow, startCol, endRow, endCol } = playDragRef.current;
        playDragRef.current.active = false;
        playDragRef.current.pointerId = null;
        setPreviewRect(null);
        latestRef.current.onPlayCommitDrag(startRow, startCol, endRow, endCol);
        return;
      }

      if (
        dragBlockRef.current.active &&
        event.pointerId === dragBlockRef.current.pointerId
      ) {
        dragBlockRef.current.active = false;
        dragBlockRef.current.pointerId = null;
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, []);

  const focusNextPlayableCell = (
    startRow: number,
    startCol: number,
    stepRow = 0,
    stepCol = 1
  ) => {
    let r = startRow + stepRow;
    let c = startCol + stepCol;
    while (r >= 0 && r < rows && c >= 0 && c < cols) {
      if (values[r]?.[c] !== BLOCKED) {
        const target = cellsRef.current?.children[
          r * cols + c
        ] as HTMLInputElement | null;
        target?.focus();
        return;
      }
      r += stepRow;
      c += stepCol;
    }
  };

  const isPlay = appMode === "play";
  const showPlayGate = isPlay && !isPlayStarted && !isPlaySolved;
  const isBlockMode = !isPlay && editMode === "block";
  const hasCutout = values.some((row) => row.some((val) => val === BLOCKED));
  const isBoardSolved = isPlay ? isPlaySolved : Boolean(solvedRects);

  const displayedRects = isPlay ? playRects : solvedRects ?? [];
  const regionColors = pickColors(
    displayedRects,
    highContrast ? VIVID_REGION_COLORS : REGION_COLORS
  );
  const previewEval =
    isPlay && previewRect
      ? evaluatePlayRect(previewRect, values, playRects)
      : null;

  const isEdge = (r: number, c: number) =>
    r < 0 || c < 0 || r >= rows || c >= cols || values[r]?.[c] === BLOCKED;

  const isCoveredByPlay = (r: number, c: number) =>
    isPlay && playRects.some((rect) => containsCell(rect, r, c));

  const gridTemplateClasses =
    "grid grid-cols-[repeat(var(--cols),var(--cell))] grid-rows-[repeat(var(--rows),var(--cell))]";

  return (
    <div
      className={cn(
        "relative w-fit rounded-md border-4 transition-[background-color,border-color] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)]",
        hasCutout
          ? "border-transparent bg-transparent"
          : "border-foreground bg-[var(--board)]",
        (isBlockMode || isPlay) && "select-none touch-none"
      )}
      style={
        {
          "--cell":
            "clamp(22px, min(calc(var(--board-w, calc(100vw - 24px)) / var(--cols)), calc(var(--board-h-cap, 100svh) / var(--rows))), var(--board-max-cell, 88px))",
          "--rows": rows,
          "--cols": cols,
        } as React.CSSProperties
      }
    >
      <div
        className={cn("pointer-events-none absolute inset-0", gridTemplateClasses)}
        aria-hidden="true"
      >
        {displayedRects.map((rect, idx) => (
          <div
            key={`${rect.top}-${rect.left}-${rect.height}-${rect.width}-${idx}`}
            className={cn(
              "bg-[var(--fill)] shadow-[inset_0_0_0_3px_var(--region-border)] transition-[background-color,box-shadow] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)]",
              isPlay
                ? "animate-[stamp_200ms_cubic-bezier(0.2,0.9,0.3,1.15)_backwards]"
                : "animate-[stamp_360ms_cubic-bezier(0.2,0.9,0.3,1.2)_backwards] [animation-delay:calc(var(--i)*45ms)]"
            )}
            style={
              {
                gridArea: `${rect.top + 1} / ${rect.left + 1} / span ${rect.height} / span ${rect.width}`,
                "--fill": regionColors[idx],
                "--i": idx,
              } as React.CSSProperties
            }
          />
        ))}

        {previewRect && previewEval && (
          <div
            className={cn(
              "relative z-10 flex items-start justify-end p-1 pointer-events-none",
              previewEval.valid
                ? "bg-[rgba(11,122,90,0.25)] shadow-[inset_0_0_0_3px_var(--ok)]"
                : "bg-[rgba(196,43,82,0.22)] shadow-[inset_0_0_0_3px_var(--destructive)]"
            )}
            style={{
              gridArea: `${previewRect.top + 1} / ${previewRect.left + 1} / span ${previewRect.height} / span ${previewRect.width}`,
            }}
          >
            <span className="rounded bg-foreground px-1.5 py-0.5 text-[0.72rem] font-extrabold leading-tight text-background tabular-nums whitespace-nowrap">
              {previewRect.height}×{previewRect.width} = {previewEval.area}
            </span>
          </div>
        )}
      </div>

      <div
        ref={cellsRef}
        className={cn(
          "relative",
          gridTemplateClasses,
          showPlayGate && "pointer-events-none select-none"
        )}
        onContextMenu={(event) => {
          if ((event.target as HTMLElement).closest(".cell")) {
            event.preventDefault();
          }
        }}
        onAuxClick={(event) => {
          if (
            event.button === 1 &&
            (event.target as HTMLElement).closest(".cell")
          ) {
            event.preventDefault();
          }
        }}
      >
        {values.map((rowValues, row) =>
          rowValues.map((val, col) => {
            const isBlocked = val === BLOCKED;
            const isMystery = val === MYSTERY;
            const isCovered = isCoveredByPlay(row, col);
            const isLowConf =
              !isPlay && lowConfidenceSet?.has(`${row},${col}`);

            return (
              <input
                key={`${row}-${col}`}
                className={cn(
                  "cell w-[var(--cell)] h-[var(--cell)] p-0 rounded-none border border-[var(--line)] bg-transparent text-foreground font-extrabold text-[calc(var(--cell)*0.46)] leading-none text-center transition-[background-color,color,border-color,box-shadow] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] focus:outline-none",
                  isPlay || isBlockMode || isBlocked
                    ? "focus:bg-transparent focus:shadow-none"
                    : "focus:bg-[var(--cell-focus-bg)] focus:shadow-[inset_0_0_0_3px_var(--ring)]",
                  hasCutout &&
                    !isBlocked &&
                    !isBoardSolved &&
                    !isCovered &&
                    "bg-[var(--board)]",
                  isPlay && !isBlocked && !isCovered && "cursor-crosshair",
                  isBlockMode && "cursor-crosshair",
                  isBlocked &&
                    !isBlockMode &&
                    cn(
                      "border-transparent bg-transparent text-transparent",
                      isPlay ? "pointer-events-none" : "cursor-pointer"
                    ),
                  isBlocked &&
                    isBlockMode &&
                    "border-[var(--line)] text-transparent [background:repeating-linear-gradient(-45deg,transparent,transparent_5px,var(--line)_5px,var(--line)_6px)]",
                  hasCutout &&
                    !isBoardSolved &&
                    !isBlocked &&
                    isEdge(row - 1, col) &&
                    "border-t-[3px] border-t-foreground",
                  hasCutout &&
                    !isBoardSolved &&
                    !isBlocked &&
                    isEdge(row, col + 1) &&
                    "border-r-[3px] border-r-foreground",
                  hasCutout &&
                    !isBoardSolved &&
                    !isBlocked &&
                    isEdge(row + 1, col) &&
                    "border-b-[3px] border-b-foreground",
                  hasCutout &&
                    !isBoardSolved &&
                    !isBlocked &&
                    isEdge(row, col - 1) &&
                    "border-l-[3px] border-l-foreground",
                  isCovered && "cursor-pointer text-[var(--region-text)]",
                  isBoardSolved &&
                    "border-transparent text-[var(--region-text)]",
                  isLowConf &&
                    "ring-2 ring-inset ring-amber-500/80 bg-amber-500/15"
                )}
                type="text"
                inputMode="text"
                maxLength={3}
                autoComplete="off"
                data-row={row}
                data-col={col}
                readOnly={isPlay || isBlockMode || isBlocked}
                tabIndex={isPlay || (!isBlockMode && isBlocked) ? -1 : 0}
                value={
                  isBlocked || showPlayGate
                    ? ""
                    : isMystery
                      ? "?"
                      : val > 0
                        ? String(val)
                        : ""
                }
                aria-label={`Row ${row + 1}, column ${col + 1}${isBlocked ? " (blocked)" : isMystery ? " (mystery clue)" : ""}`}
                onFocus={(event) => {
                  if (!event.currentTarget.readOnly) {
                    event.currentTarget.select();
                  }
                }}
                onPointerDown={(event) => {
                  if (isPlay) {
                    if (showPlayGate || isBlocked) return;
                    if (event.button === 2) {
                      event.preventDefault();
                      onPlayRemoveAt(row, col);
                      return;
                    }
                    if (event.button !== 0 && event.pointerType === "mouse") {
                      return;
                    }
                    event.preventDefault();
                    playDragRef.current = {
                      active: true,
                      pointerId: event.pointerId,
                      startRow: row,
                      startCol: col,
                      endRow: row,
                      endCol: col,
                    };
                    setPreviewRect(makeBoundsRect(row, col, row, col));
                    return;
                  }

                  const isBlockGesture = isBlockMode
                    ? event.button === 0 || event.pointerType !== "mouse"
                    : event.shiftKey ||
                      event.ctrlKey ||
                      event.metaKey ||
                      event.button === 1 ||
                      event.button === 2;

                  if (!isBlockGesture) return;
                  event.preventDefault();
                  const shouldBlock = !isBlocked;
                  dragBlockRef.current = {
                    active: true,
                    pointerId: event.pointerId,
                    block: shouldBlock,
                  };
                  onSetCellBlocked(row, col, shouldBlock);
                }}
                onChange={(event) => {
                  if (isPlay || isBlockMode || isBlocked) return;
                  const raw = event.currentTarget.value;
                  if (/[#xX-]/.test(raw)) {
                    onSetCellBlocked(row, col, true);
                    focusNextPlayableCell(row, col, 0, 1);
                    return;
                  }
                  if (raw.includes("?")) {
                    onCellChange(row, col, MYSTERY);
                    focusNextPlayableCell(row, col, 0, 1);
                    return;
                  }
                  const digits = raw.replace(/\D/g, "").replace(/^0+/, "");
                  onCellChange(row, col, Number(digits) || 0);
                }}
                onKeyDown={(event) => {
                  if (isPlay) return;
                  if (
                    editMode === "clues" &&
                    (event.key === "#" ||
                      event.key === "x" ||
                      event.key === "X" ||
                      event.key === "-")
                  ) {
                    event.preventDefault();
                    onSetCellBlocked(row, col, !isBlocked);
                    if (!isBlocked) focusNextPlayableCell(row, col, 0, 1);
                    return;
                  }
                  if (editMode === "clues" && !isBlocked && event.key === "?") {
                    event.preventDefault();
                    onCellChange(row, col, MYSTERY);
                    focusNextPlayableCell(row, col, 0, 1);
                    return;
                  }

                  const move = ARROW_MOVES[event.key];
                  if (!move) return;
                  event.preventDefault();

                  if (isBlockMode) {
                    const nr = row + move[0];
                    const nc = col + move[1];
                    if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) return;
                    const target = cellsRef.current?.children[
                      nr * cols + nc
                    ] as HTMLInputElement | null;
                    target?.focus();
                  } else {
                    focusNextPlayableCell(row, col, move[0], move[1]);
                  }
                }}
              />
            );
          })
        )}
      </div>

      {showPlayGate && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2.5 rounded-md bg-background/80 p-4 text-center backdrop-blur-[3px]">
          <Badge variant="secondary">Play mode</Badge>
          <div className="flex flex-col items-center gap-0.5">
            <span className="text-base font-extrabold tracking-tight">
              {playLevelLabel || "Generating puzzle..."}
            </span>
            {playLevelMeta && (
              <span className="text-xs text-muted-foreground">
                {playLevelMeta}
              </span>
            )}
          </div>
          <Button
            type="button"
            size="sm"
            variant="default"
            disabled={!playLevelLabel}
            onClick={() => onStartPlay?.()}
          >
            <Play className="size-3.5 fill-current" />
            {hasPlayProgress ? "Resume game" : "Start game"}
          </Button>
        </div>
      )}
    </div>
  );
}
