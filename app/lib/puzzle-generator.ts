import {
  buildLevelValues,
  findCandidates,
  forEachCell,
  makeGrid,
  type Clue,
  type PlayLevel,
  type Rect,
} from "./shikaku";

export type EndlessDifficulty = "easy" | "medium" | "hard" | "very-hard";

interface DifficultyPreset {
  label: string;
  variants: {
    rows: number;
    cols: number;
    blocked: [number, number][];
    minArea: number;
    maxArea: number;
  }[];
}

const DIFFICULTY_PRESETS: Record<EndlessDifficulty, DifficultyPreset> = {
  easy: {
    label: "Easy",
    variants: [
      { rows: 6, cols: 6, blocked: [], minArea: 2, maxArea: 6 },
      { rows: 5, cols: 7, blocked: [], minArea: 2, maxArea: 6 },
      { rows: 7, cols: 5, blocked: [], minArea: 2, maxArea: 6 },
      { rows: 6, cols: 7, blocked: [], minArea: 2, maxArea: 7 },
      { rows: 7, cols: 6, blocked: [], minArea: 2, maxArea: 7 },
    ],
  },
  medium: {
    label: "Medium",
    variants: [
      { rows: 8, cols: 9, blocked: [], minArea: 2, maxArea: 12 },
      { rows: 9, cols: 8, blocked: [], minArea: 2, maxArea: 12 },
      { rows: 9, cols: 9, blocked: [], minArea: 2, maxArea: 12 },
      { rows: 8, cols: 10, blocked: [], minArea: 2, maxArea: 12 },
      { rows: 7, cols: 10, blocked: [], minArea: 2, maxArea: 11 },
    ],
  },
  hard: {
    label: "Hard",
    variants: [
      {
        rows: 10,
        cols: 12,
        blocked: [
          [0, 5],
          [0, 6],
          [9, 5],
          [9, 6],
        ],
        minArea: 2,
        maxArea: 16,
      },
      {
        rows: 10,
        cols: 11,
        blocked: [
          [0, 0],
          [0, 10],
          [9, 0],
          [9, 10],
        ],
        minArea: 2,
        maxArea: 16,
      },
      { rows: 11, cols: 11, blocked: [], minArea: 2, maxArea: 16 },
      {
        rows: 10,
        cols: 12,
        blocked: [
          [4, 5],
          [4, 6],
          [5, 5],
          [5, 6],
        ],
        minArea: 2,
        maxArea: 16,
      },
      { rows: 12, cols: 10, blocked: [], minArea: 2, maxArea: 16 },
    ],
  },
  "very-hard": {
    label: "Very Hard",
    variants: [
      {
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
        minArea: 2,
        maxArea: 20,
      },
      {
        rows: 11,
        cols: 14,
        blocked: [
          [0, 0],
          [0, 1],
          [10, 12],
          [10, 13],
          [5, 6],
          [5, 7],
        ],
        minArea: 2,
        maxArea: 20,
      },
      {
        rows: 12,
        cols: 13,
        blocked: [
          [0, 6],
          [1, 6],
          [10, 6],
          [11, 6],
        ],
        minArea: 2,
        maxArea: 20,
      },
      {
        rows: 13,
        cols: 13,
        blocked: [
          [0, 0],
          [0, 12],
          [12, 0],
          [12, 12],
          [6, 6],
        ],
        minArea: 2,
        maxArea: 20,
      },
      {
        rows: 12,
        cols: 15,
        blocked: [
          [0, 7],
          [1, 7],
          [10, 7],
          [11, 7],
          [5, 0],
          [6, 0],
          [5, 14],
          [6, 14],
        ],
        minArea: 2,
        maxArea: 21,
      },
    ],
  },
};

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function countSolutionsFast(
  clues: Clue[],
  rows: number,
  cols: number,
  blockedGrid: boolean[][],
  maxNodes = 6000
): { solutions: number; nodes: number } {
  const candidates = clues.map((c) =>
    findCandidates(c, clues, rows, cols, blockedGrid)
  );
  if (candidates.some((c) => c.length === 0)) {
    return { solutions: 0, nodes: 0 };
  }

  const taken = makeGrid(rows, cols, false);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (blockedGrid[r][c]) taken[r][c] = true;
    }
  }

  const placed = new Array<Rect | null>(clues.length).fill(null);
  let solutions = 0;
  let nodes = 0;

  const isFree = (rect: Rect) => {
    let ok = true;
    forEachCell(rect, (r, c) => {
      if (taken[r][c]) ok = false;
    });
    return ok;
  };

  const setTaken = (rect: Rect, val: boolean) =>
    forEachCell(rect, (r, c) => {
      taken[r][c] = val;
    });

  const hasUnreachable = (reachable: boolean[][]) => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!taken[r][c] && !reachable[r][c]) return true;
      }
    }
    return false;
  };

  function search() {
    nodes++;
    if (nodes > maxNodes) {
      solutions = 2;
      return;
    }
    const reachable = makeGrid(rows, cols, false);
    let bestIdx = -1;
    let bestOpts: Rect[] | null = null;

    for (let i = 0; i < clues.length; i++) {
      if (placed[i]) continue;
      const opts = candidates[i].filter(isFree);
      if (opts.length === 0) return;
      opts.forEach((rect) =>
        forEachCell(rect, (r, c) => {
          reachable[r][c] = true;
        })
      );
      if (bestOpts === null || opts.length < bestOpts.length) {
        bestIdx = i;
        bestOpts = opts;
      }
    }

    if (bestOpts === null) {
      if (!hasUnreachable(makeGrid(rows, cols, false))) solutions++;
      return;
    }
    if (hasUnreachable(reachable)) return;

    for (const rect of bestOpts) {
      setTaken(rect, true);
      placed[bestIdx] = rect;
      search();
      setTaken(rect, false);
      placed[bestIdx] = null;
      if (solutions >= 2) return;
    }
  }

  search();
  return { solutions, nodes };
}

function generateTiling(
  rows: number,
  cols: number,
  minArea: number,
  maxArea: number,
  blockedGrid: boolean[][],
  rng: () => number
): Rect[] {
  const grid = makeGrid(rows, cols, -1);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (blockedGrid[r][c]) grid[r][c] = -2;
    }
  }

  const rects: Rect[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] !== -1) continue;
      const options: Rect[] = [];

      for (let h = 1; h <= rows - r; h++) {
        for (let w = 1; w <= cols - c; w++) {
          const area = h * w;
          if (area > maxArea) break;
          let ok = true;
          for (let rr = r; rr < r + h && ok; rr++) {
            for (let cc = c; cc < c + w; cc++) {
              if (grid[rr][cc] !== -1) {
                ok = false;
                break;
              }
            }
          }
          if (!ok) break;
          if (area >= minArea) options.push({ top: r, left: c, height: h, width: w });
        }
      }

      if (options.length === 0) {
        options.push({ top: r, left: c, height: 1, width: 1 });
      }

      options.sort((a, b) => {
        const sa =
          (a.height * a.width >= 4 ? 10 : 0) +
          (a.height > 1 && a.width > 1 ? 5 : 0) +
          rng() * 12;
        const sb =
          (b.height * b.width >= 4 ? 10 : 0) +
          (b.height > 1 && b.width > 1 ? 5 : 0) +
          rng() * 12;
        return sb - sa;
      });

      const chosen = options[0];
      rects.push(chosen);
      forEachCell(chosen, (rr, cc) => {
        grid[rr][cc] = rects.length;
      });
    }
  }

  return rects;
}

export interface GeneratedLevel extends PlayLevel {
  number: number;
  difficulty: EndlessDifficulty;
}

export function generateEndlessLevel(
  levelNumber: number,
  difficulty: EndlessDifficulty,
  seed = Date.now() ^ (levelNumber * 2654435761)
): GeneratedLevel {
  const preset = DIFFICULTY_PRESETS[difficulty];
  const rng = makeRng(seed);
  const variant = preset.variants[(levelNumber - 1 + Math.floor(rng() * preset.variants.length)) % preset.variants.length];

  const { rows, cols, blocked, minArea, maxArea } = variant;
  const blockedGrid = makeGrid(rows, cols, false);
  blocked.forEach(([r, c]) => {
    blockedGrid[r][c] = true;
  });

  const meta =
    blocked.length > 0 ? `${rows}×${cols} cutout` : `${rows}×${cols}`;

  for (let attempt = 0; attempt < 160; attempt++) {
    const rects = generateTiling(rows, cols, minArea, maxArea, blockedGrid, rng);
    if (rects.filter((r) => r.height * r.width === 1).length > 1) continue;

    for (let clueTry = 0; clueTry < 4; clueTry++) {
      const clues: Clue[] = rects.map((rect) => ({
        row: rect.top + Math.floor(rng() * rect.height),
        col: rect.left + Math.floor(rng() * rect.width),
        value: rect.height * rect.width,
      }));
      const res = countSolutionsFast(clues, rows, cols, blockedGrid, 6000);
      if (res.solutions === 1) {
        return {
          id: "easy",
          number: levelNumber,
          difficulty,
          name: `${preset.label} · #${levelNumber}`,
          meta,
          rows,
          cols,
          blocked,
          clues: clues.map((c) => [c.row, c.col, c.value]),
        };
      }
    }
  }

  // Fallback to a guaranteed solvable tiling if max attempts hit (rare).
  const fallbackRects = generateTiling(rows, cols, minArea, maxArea, blockedGrid, rng);
  return {
    id: "easy",
    number: levelNumber,
    difficulty,
    name: `${preset.label} · #${levelNumber}`,
    meta,
    rows,
    cols,
    blocked,
    clues: fallbackRects.map((rect) => [
      rect.top + Math.floor(rect.height / 2),
      rect.left + Math.floor(rect.width / 2),
      rect.height * rect.width,
    ]),
  };
}

export function getLevelValues(level: Pick<PlayLevel, "rows" | "cols" | "blocked" | "clues">) {
  return buildLevelValues({
    id: "easy",
    name: "",
    meta: "",
    ...level,
  });
}
