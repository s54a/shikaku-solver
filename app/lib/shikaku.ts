export const MIN_SIZE = 4;
export const MAX_SIZE = 15;
export const BLOCKED = -1;
export const MYSTERY = -2;

export const REGION_COLORS = [
  "#ff6b9a",
  "#5b8cff",
  "#ffd23f",
  "#2ec4a6",
  "#ff9a3d",
  "#9b7bff",
  "#7ddf64",
  "#ff7a5c",
] as const;

export const VIVID_REGION_COLORS = [
  "#ff2e7e",
  "#3b76ff",
  "#ffe600",
  "#00e5a8",
  "#ff6b00",
  "#9c5cff",
  "#4ae52e",
  "#00d0ff",
] as const;

export interface Clue {
  row: number;
  col: number;
  value: number;
}

export interface Rect {
  top: number;
  left: number;
  height: number;
  width: number;
}

export interface PuzzleData {
  rows: number;
  cols: number;
  values: number[][];
  clueCount: number;
  mysteryCount: number;
  blockedCount: number;
  savedAt: string | null;
}

export interface PuzzleSnapshot {
  type: "shikaku-puzzle";
  version: 1;
  rows: number;
  cols: number;
  clues: [number, number, number][];
  mysteries?: [number, number][];
  blocked?: [number, number][];
  savedAt: string;
}

export type CuratedLevelId =
  | "easy"
  | "warmup"
  | "medium"
  | "hard"
  | "very-hard";

export interface PlayLevel {
  id: CuratedLevelId;
  name: string;
  meta: string;
  rows: number;
  cols: number;
  blocked: [number, number][];
  clues: [number, number, number][];
}

export const LEVEL_39 = {
  rows: 11,
  cols: 11,
  clues: [
    [0, 0, 6],
    [0, 10, 6],
    [1, 2, 8],
    [2, 3, 2],
    [4, 6, 14],
    [5, 5, 10],
    [5, 10, 21],
    [6, 0, 8],
    [7, 7, 8],
    [8, 3, 18],
    [10, 2, 10],
    [10, 9, 10],
  ] as [number, number, number][],
};

export const PLAY_LEVELS: Record<CuratedLevelId, PlayLevel> = {
  easy: {
    id: "easy",
    name: "Easy",
    meta: "6×6",
    rows: 6,
    cols: 6,
    blocked: [],
    clues: [
      [1, 0, 6],
      [1, 3, 6],
      [1, 5, 4],
      [2, 5, 4],
      [4, 1, 4],
      [3, 3, 6],
      [4, 5, 4],
      [5, 0, 2],
    ],
  },
  warmup: {
    id: "warmup",
    name: "Warmup",
    meta: "7×8",
    rows: 7,
    cols: 8,
    blocked: [],
    clues: [
      [0, 0, 4],
      [0, 2, 4],
      [1, 6, 9],
      [2, 1, 4],
      [2, 3, 6],
      [3, 5, 4],
      [5, 7, 6],
      [4, 0, 3],
      [4, 4, 8],
      [6, 1, 2],
      [6, 3, 6],
    ],
  },
  medium: {
    id: "medium",
    name: "Medium",
    meta: "9×9",
    rows: 9,
    cols: 9,
    blocked: [],
    clues: [
      [0, 2, 9],
      [1, 4, 8],
      [0, 7, 6],
      [3, 3, 6],
      [4, 6, 4],
      [7, 0, 12],
      [6, 2, 4],
      [5, 7, 8],
      [5, 5, 6],
      [8, 4, 6],
      [6, 6, 6],
      [7, 2, 2],
      [8, 8, 4],
    ],
  },
  hard: {
    id: "hard",
    name: "Hard",
    meta: "10×12 cutout",
    rows: 10,
    cols: 12,
    blocked: [
      [0, 5],
      [0, 6],
      [9, 5],
      [9, 6],
    ],
    clues: [
      [0, 0, 4],
      [2, 4, 6],
      [0, 8, 4],
      [0, 10, 9],
      [2, 0, 8],
      [6, 6, 12],
      [3, 7, 8],
      [5, 1, 10],
      [6, 3, 8],
      [5, 9, 12],
      [5, 11, 7],
      [7, 4, 4],
      [6, 7, 4],
      [7, 2, 4],
      [8, 5, 4],
      [9, 0, 4],
      [8, 7, 4],
      [9, 2, 2],
      [9, 10, 2],
    ],
  },
  "very-hard": {
    id: "very-hard",
    name: "Very Hard",
    meta: "12×14 cutout",
    rows: 12,
    cols: 14,
    blocked: [
      [0, 6],
      [0, 7],
      [1, 6],
      [1, 7],
      [10, 6],
      [10, 7],
      [11, 6],
      [11, 7],
    ],
    clues: [
      [0, 3, 6],
      [0, 9, 6],
      [0, 11, 6],
      [2, 2, 16],
      [1, 4, 6],
      [4, 7, 18],
      [4, 12, 16],
      [2, 13, 6],
      [7, 5, 8],
      [5, 0, 6],
      [6, 3, 5],
      [7, 10, 18],
      [8, 12, 4],
      [9, 1, 8],
      [8, 2, 5],
      [9, 6, 8],
      [11, 8, 4],
      [10, 13, 4],
      [11, 5, 6],
      [11, 12, 2],
      [11, 0, 2],
    ],
  },
};

export function forEachCell(
  rect: Rect,
  callback: (row: number, col: number) => void
) {
  for (let row = rect.top; row < rect.top + rect.height; row++) {
    for (let col = rect.left; col < rect.left + rect.width; col++) {
      callback(row, col);
    }
  }
}

export function containsCell(rect: Rect, row: number, col: number) {
  return (
    row >= rect.top &&
    row < rect.top + rect.height &&
    col >= rect.left &&
    col < rect.left + rect.width
  );
}

export function isInsideBoard(rect: Rect, rows: number, cols: number) {
  return (
    rect.top >= 0 &&
    rect.left >= 0 &&
    rect.top + rect.height <= rows &&
    rect.left + rect.width <= cols
  );
}

export function makeGrid<T>(rows: number, cols: number, fillValue: T): T[][] {
  return Array.from({ length: rows }, () => Array<T>(cols).fill(fillValue));
}

export function makeBoundsRect(
  r1: number,
  c1: number,
  r2: number,
  c2: number
): Rect {
  return {
    top: Math.min(r1, r2),
    left: Math.min(c1, c2),
    height: Math.abs(r1 - r2) + 1,
    width: Math.abs(c1 - c2) + 1,
  };
}

export function rectsOverlap(a: Rect, b: Rect) {
  return (
    a.top < b.top + b.height &&
    b.top < a.top + a.height &&
    a.left < b.left + b.width &&
    b.left < a.left + a.width
  );
}

function coversOtherClue(rect: Rect, ownClue: Clue, allClues: Clue[]) {
  return allClues.some(
    (other) => other !== ownClue && containsCell(rect, other.row, other.col)
  );
}

function coversBlockedCell(rect: Rect, blockedGrid: boolean[][] | null) {
  if (!blockedGrid) return false;
  let hitsBlocked = false;
  forEachCell(rect, (row, col) => {
    if (blockedGrid[row][col]) hitsBlocked = true;
  });
  return hitsBlocked;
}

export function findCandidates(
  clue: Clue,
  allClues: Clue[],
  rows: number,
  cols: number,
  blockedGrid: boolean[][] | null = null
): Rect[] {
  const candidates: Rect[] = [];

  for (let height = 1; height <= Math.min(clue.value, rows); height++) {
    if (clue.value % height !== 0) continue;
    const width = clue.value / height;
    if (width > cols) continue;

    for (let top = clue.row - height + 1; top <= clue.row; top++) {
      for (let left = clue.col - width + 1; left <= clue.col; left++) {
        const rect: Rect = { top, left, height, width };
        if (!isInsideBoard(rect, rows, cols)) continue;
        if (coversBlockedCell(rect, blockedGrid)) continue;
        if (coversOtherClue(rect, clue, allClues)) continue;
        candidates.push(rect);
      }
    }
  }

  return candidates;
}

export function findMysteryCandidates(
  clue: Pick<Clue, "row" | "col">,
  allClues: Clue[],
  rows: number,
  cols: number,
  blockedGrid: boolean[][] | null = null,
  maxArea: number = rows * cols
): Rect[] {
  const candidates: Rect[] = [];
  const ownClue: Clue = { row: clue.row, col: clue.col, value: MYSTERY };

  for (let height = 1; height <= rows; height++) {
    for (let width = 1; width <= cols; width++) {
      const area = height * width;
      if (area < 1 || area > maxArea) continue;

      for (let top = clue.row - height + 1; top <= clue.row; top++) {
        for (let left = clue.col - width + 1; left <= clue.col; left++) {
          const rect: Rect = { top, left, height, width };
          if (!isInsideBoard(rect, rows, cols)) continue;
          if (coversBlockedCell(rect, blockedGrid)) continue;
          const coversOther = allClues.some(
            (other) =>
              !(other.row === ownClue.row && other.col === ownClue.col) &&
              containsCell(rect, other.row, other.col)
          );
          if (coversOther) continue;
          candidates.push(rect);
        }
      }
    }
  }

  return candidates;
}

export function solvePuzzle(
  clues: Clue[],
  rows: number,
  cols: number,
  blockedGrid: boolean[][] | null = null,
  mysteries: [number, number][] = []
): Rect[] | null {
  let blockedCount = 0;
  const taken = makeGrid(rows, cols, false);
  if (blockedGrid) {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (blockedGrid[row][col]) {
          taken[row][col] = true;
          blockedCount++;
        }
      }
    }
  }

  const playable = rows * cols - blockedCount;
  const knownSum = sumOfClues(clues);
  const initialMysteryArea = playable - knownSum;
  if (mysteries.length > 0 && initialMysteryArea < mysteries.length) {
    return null;
  }
  if (mysteries.length === 0 && knownSum !== playable) {
    return null;
  }

  const mysteryClues: Clue[] = mysteries.map(([row, col]) => ({
    row,
    col,
    value: MYSTERY,
  }));
  const allClues: Clue[] = [...clues, ...mysteryClues];
  const maxEachMystery =
    mysteries.length > 0 ? initialMysteryArea - (mysteries.length - 1) : 0;

  const candidates: Rect[][] = [
    ...clues.map((clue) =>
      findCandidates(clue, allClues, rows, cols, blockedGrid)
    ),
    ...mysteryClues.map((clue) =>
      findMysteryCandidates(
        clue,
        allClues,
        rows,
        cols,
        blockedGrid,
        maxEachMystery
      )
    ),
  ];

  const totalCount = allClues.length;
  const placed: (Rect | null)[] = new Array(totalCount).fill(null);

  const isFree = (rect: Rect) => {
    let free = true;
    forEachCell(rect, (row, col) => {
      if (taken[row][col]) free = false;
    });
    return free;
  };

  const setTaken = (rect: Rect, value: boolean) =>
    forEachCell(rect, (row, col) => {
      taken[row][col] = value;
    });

  const hasUnreachableCell = (reachable: boolean[][]) => {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (!taken[row][col] && !reachable[row][col]) return true;
      }
    }
    return false;
  };

  function search(remArea: number, remMysteries: number): boolean {
    if (remMysteries > 0 && remArea < remMysteries) return false;
    const reachable = makeGrid(rows, cols, false);
    let bestIndex = -1;
    let bestOptions: Rect[] | null = null;
    const maxAllowedMysteryArea =
      remMysteries > 0 ? remArea - (remMysteries - 1) : 0;

    for (let i = 0; i < totalCount; i++) {
      if (placed[i]) continue;

      const isMystery = i >= clues.length;
      const options = candidates[i].filter(
        (rect) =>
          isFree(rect) &&
          (!isMystery || rect.height * rect.width <= maxAllowedMysteryArea)
      );
      if (options.length === 0) return false;

      options.forEach((rect) =>
        forEachCell(rect, (row, col) => {
          reachable[row][col] = true;
        })
      );

      if (bestOptions === null || options.length < bestOptions.length) {
        bestIndex = i;
        bestOptions = options;
      }
    }

    if (bestOptions === null) {
      return !hasUnreachableCell(makeGrid(rows, cols, false));
    }
    if (hasUnreachableCell(reachable)) return false;

    const isBestMystery = bestIndex >= clues.length;
    for (const rect of bestOptions) {
      const area = rect.height * rect.width;
      setTaken(rect, true);
      placed[bestIndex] = rect;
      if (
        search(
          isBestMystery ? remArea - area : remArea,
          isBestMystery ? remMysteries - 1 : remMysteries
        )
      ) {
        return true;
      }
      setTaken(rect, false);
      placed[bestIndex] = null;
    }

    return false;
  }

  return search(initialMysteryArea, mysteries.length)
    ? (placed as Rect[])
    : null;
}

export function sharesEdge(a: Rect, b: Rect) {
  const overlapRows = a.top < b.top + b.height && b.top < a.top + a.height;
  const overlapCols = a.left < b.left + b.width && b.left < a.left + a.width;
  const touchSide = a.left + a.width === b.left || b.left + b.width === a.left;
  const touchTop = a.top + a.height === b.top || b.top + b.height === a.top;
  return (overlapRows && touchSide) || (overlapCols && touchTop);
}

export function pickColors(
  rects: Rect[],
  palette: readonly string[] = REGION_COLORS
): string[] {
  const colorIndexes: number[] = [];

  rects.forEach((rect, index) => {
    const usedByNeighbours = new Set<number>();
    for (let earlier = 0; earlier < index; earlier++) {
      if (sharesEdge(rect, rects[earlier])) {
        usedByNeighbours.add(colorIndexes[earlier]);
      }
    }

    let colorIndex = 0;
    while (usedByNeighbours.has(colorIndex)) colorIndex++;
    colorIndexes.push(colorIndex);
  });

  return colorIndexes.map((i) => palette[i % palette.length]);
}

export function collectClues(values: number[][]): Clue[] {
  const clues: Clue[] = [];
  values.forEach((rowValues, row) => {
    rowValues.forEach((value, col) => {
      if (value > 0) clues.push({ row, col, value });
    });
  });
  return clues;
}

export function collectMysteries(values: number[][]): [number, number][] {
  const mysteries: [number, number][] = [];
  values.forEach((rowValues, row) => {
    rowValues.forEach((value, col) => {
      if (value === MYSTERY) mysteries.push([row, col]);
    });
  });
  return mysteries;
}

export function collectBlocked(values: number[][]): [number, number][] {
  const blocked: [number, number][] = [];
  values.forEach((rowValues, row) => {
    rowValues.forEach((value, col) => {
      if (value === BLOCKED) blocked.push([row, col]);
    });
  });
  return blocked;
}

export function buildBlockedGrid(values: number[][]): boolean[][] {
  return values.map((rowValues) => rowValues.map((val) => val === BLOCKED));
}

export function countPlayableCells(
  rows: number,
  cols: number,
  values: number[][]
) {
  return rows * cols - collectBlocked(values).length;
}

export function hasAnyBoardData(values: number[][]) {
  return values.some((rowValues) => rowValues.some((val) => val !== 0));
}

export function sumOfClues(clues: Clue[]) {
  return clues.reduce((total, clue) => total + clue.value, 0);
}

export function resizeValues(
  values: number[][],
  newRows: number,
  newCols: number
): number[][] {
  const resized = makeGrid(newRows, newCols, 0);
  const keepRows = Math.min(newRows, values.length);
  const keepCols = Math.min(newCols, values[0]?.length ?? 0);
  for (let row = 0; row < keepRows; row++) {
    for (let col = 0; col < keepCols; col++) {
      resized[row][col] = values[row][col];
    }
  }
  return resized;
}

export function hasDroppedData(
  values: number[][],
  newRows: number,
  newCols: number
) {
  for (let row = 0; row < values.length; row++) {
    for (let col = 0; col < (values[row]?.length ?? 0); col++) {
      if (values[row][col] !== 0 && (row >= newRows || col >= newCols)) {
        return true;
      }
    }
  }
  return false;
}

export function buildLevelValues(level: PlayLevel): number[][] {
  const values = makeGrid(level.rows, level.cols, 0);
  level.blocked.forEach(([row, col]) => {
    values[row][col] = BLOCKED;
  });
  level.clues.forEach(([row, col, value]) => {
    values[row][col] = value;
  });
  return values;
}

export function createSnapshot(
  rows: number,
  cols: number,
  values: number[][]
): PuzzleSnapshot {
  const clues = collectClues(values).map(
    ({ row, col, value }) => [row, col, value] as [number, number, number]
  );
  const mysteries = collectMysteries(values);
  const blocked = collectBlocked(values);
  const snapshot: PuzzleSnapshot = {
    type: "shikaku-puzzle",
    version: 1,
    rows,
    cols,
    clues,
    savedAt: new Date().toISOString(),
  };
  if (mysteries.length > 0) snapshot.mysteries = mysteries;
  if (blocked.length > 0) snapshot.blocked = blocked;
  return snapshot;
}

export function normalizePuzzleData(data: unknown): PuzzleData {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Puzzle data must be a JSON object.");
  }

  const record = data as Record<string, unknown>;
  const rows = Number(record.rows);
  const cols = Number(record.cols);
  if (
    !Number.isInteger(rows) ||
    rows < MIN_SIZE ||
    rows > MAX_SIZE ||
    !Number.isInteger(cols) ||
    cols < MIN_SIZE ||
    cols > MAX_SIZE
  ) {
    throw new Error(
      `Rows and columns must be integers between ${MIN_SIZE} and ${MAX_SIZE}.`
    );
  }

  const values = makeGrid(rows, cols, 0);

  if (record.blocked !== undefined) {
    if (!Array.isArray(record.blocked)) {
      throw new Error("Blocked cells list must be an array.");
    }
    for (const item of record.blocked) {
      const row = Array.isArray(item)
        ? Number(item[0])
        : Number((item as Record<string, unknown>)?.row);
      const col = Array.isArray(item)
        ? Number(item[1])
        : Number((item as Record<string, unknown>)?.col);
      if (
        !Number.isInteger(row) ||
        row < 0 ||
        row >= rows ||
        !Number.isInteger(col) ||
        col < 0 ||
        col >= cols
      ) {
        throw new Error("One or more blocked cells are outside the board.");
      }
      values[row][col] = BLOCKED;
    }
  }

  if (Array.isArray(record.clues)) {
    for (const item of record.clues) {
      const row = Array.isArray(item)
        ? Number(item[0])
        : Number((item as Record<string, unknown>)?.row);
      const col = Array.isArray(item)
        ? Number(item[1])
        : Number((item as Record<string, unknown>)?.col);
      const value = Array.isArray(item)
        ? Number(item[2])
        : Number((item as Record<string, unknown>)?.value);

      if (
        !Number.isInteger(row) ||
        row < 0 ||
        row >= rows ||
        !Number.isInteger(col) ||
        col < 0 ||
        col >= cols ||
        !Number.isInteger(value) ||
        value < 1 ||
        value > rows * cols
      ) {
        throw new Error("One or more clues are invalid or outside the board.");
      }
      if (values[row][col] === BLOCKED) {
        throw new Error(
          `Clue at row ${row + 1}, column ${col + 1} overlaps a blocked cell.`
        );
      }
      values[row][col] = value;
    }
    if (record.mysteries !== undefined) {
      if (!Array.isArray(record.mysteries)) {
        throw new Error("Mystery clues list must be an array.");
      }
      for (const item of record.mysteries) {
        const row = Array.isArray(item)
          ? Number(item[0])
          : Number((item as Record<string, unknown>)?.row);
        const col = Array.isArray(item)
          ? Number(item[1])
          : Number((item as Record<string, unknown>)?.col);
        if (
          !Number.isInteger(row) ||
          row < 0 ||
          row >= rows ||
          !Number.isInteger(col) ||
          col < 0 ||
          col >= cols
        ) {
          throw new Error("One or more mystery clues are outside the board.");
        }
        if (values[row][col] === BLOCKED) {
          throw new Error(
            `Mystery clue at row ${row + 1}, column ${col + 1} overlaps a blocked cell.`
          );
        }
        values[row][col] = MYSTERY;
      }
    }
  } else if (Array.isArray(record.values)) {
    if (record.values.length !== rows) {
      throw new Error("Values grid row count does not match rows.");
    }
    for (let row = 0; row < rows; row++) {
      const line = record.values[row];
      if (!Array.isArray(line) || line.length !== cols) {
        throw new Error("Values grid column count does not match cols.");
      }
      for (let col = 0; col < cols; col++) {
        const val = Number(line[col] || 0);
        if (!Number.isInteger(val) || val < MYSTERY || val > rows * cols) {
          throw new Error("Values grid contains an invalid cell value.");
        }
        values[row][col] = val;
      }
    }
  } else {
    throw new Error("Puzzle JSON must include a clues array or values grid.");
  }

  return {
    rows,
    cols,
    values,
    clueCount: collectClues(values).length,
    mysteryCount: collectMysteries(values).length,
    blockedCount: collectBlocked(values).length,
    savedAt: typeof record.savedAt === "string" ? record.savedAt : null,
  };
}

export function serializePuzzleGridText(values: number[][]) {
  return values
    .map((row) =>
      row
        .map((val) =>
          val === BLOCKED
            ? "#"
            : val === MYSTERY
              ? "?"
              : val > 0
                ? String(val)
                : "."
        )
        .join(" ")
    )
    .join("\n");
}

export function parseGridText(rawText: string): PuzzleData {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < MIN_SIZE || lines.length > MAX_SIZE) {
    throw new Error(
      `Grid text must have between ${MIN_SIZE} and ${MAX_SIZE} rows.`
    );
  }

  const parsedRows = lines.map((line) =>
    line.split(/[\s,|]+/).filter(Boolean)
  );
  const cols = parsedRows[0].length;
  if (cols < MIN_SIZE || cols > MAX_SIZE) {
    throw new Error(
      `Grid text must have between ${MIN_SIZE} and ${MAX_SIZE} columns.`
    );
  }

  const rows = parsedRows.length;
  const values = makeGrid(rows, cols, 0);
  for (let row = 0; row < rows; row++) {
    if (parsedRows[row].length !== cols) {
      throw new Error(
        `Row ${row + 1} has ${parsedRows[row].length} cells, expected ${cols}.`
      );
    }
    for (let col = 0; col < cols; col++) {
      const token = parsedRows[row][col];
      if (token === "." || token === "_" || token === "-" || token === "0") {
        continue;
      }
      if (token === "#" || token === "x" || token === "X") {
        values[row][col] = BLOCKED;
        continue;
      }
      if (token === "?") {
        values[row][col] = MYSTERY;
        continue;
      }
      if (!/^\d+$/.test(token)) {
        throw new Error(
          `Invalid cell token "${token}" at row ${row + 1}, column ${col + 1}.`
        );
      }
      const num = Number(token);
      if (num < 1 || num > rows * cols) {
        throw new Error(
          `Clue ${num} at row ${row + 1}, column ${col + 1} is out of range.`
        );
      }
      values[row][col] = num;
    }
  }

  return {
    rows,
    cols,
    values,
    clueCount: collectClues(values).length,
    mysteryCount: collectMysteries(values).length,
    blockedCount: collectBlocked(values).length,
    savedAt: null,
  };
}

export function parsePuzzleInput(rawText: string): PuzzleData {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) {
    throw new Error("Input is empty. Paste puzzle JSON or grid text first.");
  }

  if (trimmed.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error("Invalid JSON format.");
    }
    return normalizePuzzleData(parsed);
  }

  return parseGridText(trimmed);
}
