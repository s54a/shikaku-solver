import {
  BLOCKED,
  MAX_SIZE,
  MIN_SIZE,
  MYSTERY,
  collectBlocked,
  collectClues,
  collectMysteries,
  makeGrid,
  type PuzzleData,
} from "./shikaku";
import { normalizeCellPatch, recognizeClueDigits } from "./digit-ocr";

export interface DetectedCellBox {
  row: number;
  col: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface DetectedBoardLayout {
  rows: number;
  cols: number;
  innerLeft: number;
  innerTop: number;
  cellWidth: number;
  cellHeight: number;
  blocked: boolean[][];
  clueCells: DetectedCellBox[];
}

export interface OcrPuzzleResult extends PuzzleData {
  lowConfidenceCells: [number, number][];
}

function lum(r: number, g: number, b: number) {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function rgbDist(
  a: [number, number, number],
  b: [number, number, number]
) {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
}

function medianRgb(pixels: [number, number, number][]): [number, number, number] {
  if (pixels.length === 0) return [0, 0, 0];
  const rs = pixels.map((p) => p[0]).sort((a, b) => a - b);
  const gs = pixels.map((p) => p[1]).sort((a, b) => a - b);
  const bs = pixels.map((p) => p[2]).sort((a, b) => a - b);
  const mid = Math.floor(pixels.length / 2);
  return [rs[mid], gs[mid], bs[mid]];
}

function findInset(profile: number[], fromEnd: boolean) {
  const n = profile.length;
  const span = Math.min(96, Math.max(8, Math.floor(n / 16)));
  const start = fromEnd ? n - span : 2;
  const end = fromEnd ? n - 2 : span;

  let maxVal = 0;
  for (let i = start; i < end; i++) {
    if (profile[i] > maxVal) maxVal = profile[i];
  }

  const peaks: number[] = [];
  for (let i = start; i < end; i++) {
    if (
      profile[i] > maxVal * 0.45 &&
      profile[i] >= profile[i - 1] &&
      profile[i] >= profile[i + 1]
    ) {
      peaks.push(i);
    }
  }

  if (peaks.length === 0) return fromEnd ? n - 1 : 0;
  return fromEnd ? peaks[0] : peaks[peaks.length - 1];
}

function estimateFrameColor(
  data: Uint8ClampedArray,
  width: number,
  box: { left: number; top: number; right: number; bottom: number },
  innerLeft: number,
  innerTop: number,
  innerRight: number,
  innerBottom: number,
  bg: [number, number, number]
): [number, number, number] | null {
  const samples: [number, number, number][] = [];
  const pushIfNonBg = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    const rgb: [number, number, number] = [data[i], data[i + 1], data[i + 2]];
    if (rgbDist(rgb, bg) > 25) samples.push(rgb);
  };

  const marginTop = innerTop - box.top;
  const marginBottom = box.bottom - innerBottom;
  const marginLeft = innerLeft - box.left;
  const marginRight = box.right - innerRight;

  if (marginTop >= 6) {
    const y0 = box.top + Math.floor(marginTop * 0.35);
    const y1 = box.top + Math.ceil(marginTop * 0.65);
    const x0 = innerLeft + Math.floor((innerRight - innerLeft) * 0.2);
    const x1 = innerLeft + Math.floor((innerRight - innerLeft) * 0.8);
    const stepX = Math.max(4, Math.floor((x1 - x0) / 20));
    for (let y = y0; y <= y1; y += 2) {
      for (let x = x0; x <= x1; x += stepX) pushIfNonBg(x, y);
    }
  }
  if (marginBottom >= 6) {
    const y0 = innerBottom + Math.floor(marginBottom * 0.35);
    const y1 = innerBottom + Math.ceil(marginBottom * 0.65);
    const x0 = innerLeft + Math.floor((innerRight - innerLeft) * 0.2);
    const x1 = innerLeft + Math.floor((innerRight - innerLeft) * 0.8);
    const stepX = Math.max(4, Math.floor((x1 - x0) / 20));
    for (let y = y0; y <= y1; y += 2) {
      for (let x = x0; x <= x1; x += stepX) pushIfNonBg(x, y);
    }
  }
  if (marginLeft >= 6) {
    const x0 = box.left + Math.floor(marginLeft * 0.35);
    const x1 = box.left + Math.ceil(marginLeft * 0.65);
    const y0 = innerTop + Math.floor((innerBottom - innerTop) * 0.2);
    const y1 = innerTop + Math.floor((innerBottom - innerTop) * 0.8);
    const stepY = Math.max(4, Math.floor((y1 - y0) / 20));
    for (let x = x0; x <= x1; x += 2) {
      for (let y = y0; y <= y1; y += stepY) pushIfNonBg(x, y);
    }
  }
  if (marginRight >= 6) {
    const x0 = innerRight + Math.floor(marginRight * 0.35);
    const x1 = innerRight + Math.ceil(marginRight * 0.65);
    const y0 = innerTop + Math.floor((innerBottom - innerTop) * 0.2);
    const y1 = innerTop + Math.floor((innerBottom - innerTop) * 0.8);
    const stepY = Math.max(4, Math.floor((y1 - y0) / 20));
    for (let x = x0; x <= x1; x += 2) {
      for (let y = y0; y <= y1; y += stepY) pushIfNonBg(x, y);
    }
  }

  return samples.length >= 20 ? medianRgb(samples) : null;
}

function hasFourCellBorders(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  bg: [number, number, number]
) {
  const mx0 = Math.round(x0 + (x1 - x0) * 0.25);
  const mx1 = Math.round(x0 + (x1 - x0) * 0.75);
  const my0 = Math.round(y0 + (y1 - y0) * 0.25);
  const my1 = Math.round(y0 + (y1 - y0) * 0.75);

  const hasHorizBorder = (cy: number) => {
    let diffCount = 0;
    let total = 0;
    for (let dy = -5; dy <= 5; dy++) {
      const y = Math.max(0, Math.min(height - 1, cy + dy));
      let rowDiff = false;
      for (let x = mx0; x <= mx1; x += 2) {
        const i = (y * width + x) * 4;
        if (rgbDist([data[i], data[i + 1], data[i + 2]], bg) > 20) {
          rowDiff = true;
          break;
        }
      }
      total++;
      if (rowDiff) diffCount++;
    }
    return total > 0 && diffCount >= 1;
  };

  const hasVertBorder = (cx: number) => {
    let diffCount = 0;
    let total = 0;
    for (let dx = -5; dx <= 5; dx++) {
      const x = Math.max(0, Math.min(width - 1, cx + dx));
      let colDiff = false;
      for (let y = my0; y <= my1; y += 2) {
        const i = (y * width + x) * 4;
        if (rgbDist([data[i], data[i + 1], data[i + 2]], bg) > 20) {
          colDiff = true;
          break;
        }
      }
      total++;
      if (colDiff) diffCount++;
    }
    return total > 0 && diffCount >= 1;
  };

  return (
    hasHorizBorder(y0) &&
    hasHorizBorder(y1) &&
    hasVertBorder(x0) &&
    hasVertBorder(x1)
  );
}

function estimateOuterBg(
  data: Uint8ClampedArray,
  width: number,
  height: number
): [number, number, number] {
  const samples: [number, number, number][] = [];
  const xLeft = Math.min(2, width - 1);
  const xRight = Math.max(0, width - 3);
  const yStart = Math.floor(height * 0.2);
  const yEnd = Math.floor(height * 0.8);
  const step = Math.max(4, Math.floor((yEnd - yStart) / 40));

  for (let y = yStart; y < yEnd; y += step) {
    const iL = (y * width + xLeft) * 4;
    const iR = (y * width + xRight) * 4;
    samples.push([data[iL], data[iL + 1], data[iL + 2]]);
    samples.push([data[iR], data[iR + 1], data[iR + 2]]);
  }
  return medianRgb(samples);
}

function findBoardBoundingBox(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  bg: [number, number, number]
) {
  const rowBounds: [number, number, number][] = [];

  for (let y = 0; y < height; y++) {
    let firstX = -1;
    let lastX = -1;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const d =
        Math.abs(data[idx] - bg[0]) +
        Math.abs(data[idx + 1] - bg[1]) +
        Math.abs(data[idx + 2] - bg[2]);
      if (d > 25) {
        if (firstX === -1) firstX = x;
        lastX = x;
      }
    }
    if (firstX !== -1 && lastX - firstX > width * 0.4) {
      rowBounds.push([y, firstX, lastX]);
    }
  }

  const groups: [number, number, number][][] = [];
  for (const item of rowBounds) {
    const lastGroup = groups[groups.length - 1];
    if (!lastGroup || item[0] - lastGroup[lastGroup.length - 1][0] > 6) {
      groups.push([item]);
    } else {
      lastGroup.push(item);
    }
  }

  if (groups.length === 0) {
    return { left: 0, top: 0, right: width - 1, bottom: height - 1 };
  }

  let bestGroup = groups[0];
  for (const g of groups) {
    if (g.length > bestGroup.length) bestGroup = g;
  }

  if (bestGroup.length < Math.max(40, height * 0.12)) {
    return { left: 0, top: 0, right: width - 1, bottom: height - 1 };
  }

  let left = width - 1;
  let right = 0;
  for (const [, x0, x1] of bestGroup) {
    if (x0 < left) left = x0;
    if (x1 > right) right = x1;
  }

  return {
    left,
    top: bestGroup[0][0],
    right,
    bottom: bestGroup[bestGroup.length - 1][0],
  };
}

export function detectBoardFromImageData(
  imageData: ImageData
): DetectedBoardLayout {
  const { data, width, height } = imageData;
  const bg = estimateOuterBg(data, width, height);
  const box = findBoardBoundingBox(data, width, height, bg);

  const boxW = box.right - box.left + 1;
  const boxH = box.bottom - box.top + 1;

  const colEnergy = new Array<number>(boxW).fill(0);
  for (let x = box.left + 1; x < box.right; x++) {
    let sum = 0;
    for (let y = box.top; y <= box.bottom; y++) {
      const i1 = (y * width + x) * 4;
      const i0 = (y * width + x - 1) * 4;
      sum +=
        Math.abs(data[i1] - data[i0]) +
        Math.abs(data[i1 + 1] - data[i0 + 1]) +
        Math.abs(data[i1 + 2] - data[i0 + 2]);
    }
    colEnergy[x - box.left] = sum / boxH;
  }

  const rowEnergy = new Array<number>(boxH).fill(0);
  for (let y = box.top + 1; y < box.bottom; y++) {
    let sum = 0;
    for (let x = box.left; x <= box.right; x++) {
      const i1 = (y * width + x) * 4;
      const i0 = ((y - 1) * width + x) * 4;
      sum +=
        Math.abs(data[i1] - data[i0]) +
        Math.abs(data[i1 + 1] - data[i0 + 1]) +
        Math.abs(data[i1 + 2] - data[i0 + 2]);
    }
    rowEnergy[y - box.top] = sum / boxW;
  }

  const innerLeft = box.left + findInset(colEnergy, false);
  const innerRight = box.left + findInset(colEnergy, true);
  const innerTop = box.top + findInset(rowEnergy, false);
  const innerBottom = box.top + findInset(rowEnergy, true);

  const bw = innerRight - innerLeft;
  const bh = innerBottom - innerTop;
  if (bw < 60 || bh < 60) {
    throw new Error("Could not locate a Shikaku board grid in this image.");
  }

  let bestScore = -Infinity;
  let bestRows = 0;
  let bestCols = 0;

  for (let cols = MIN_SIZE; cols <= MAX_SIZE; cols++) {
    const cw = bw / cols;
    for (let rows = MIN_SIZE; rows <= MAX_SIZE; rows++) {
      const ch = bh / rows;
      const ratioErr = Math.abs(cw - ch) / Math.max(cw, ch);
      if (ratioErr > 0.14) continue;

      const colTol = Math.max(4, Math.min(8, Math.round(cw * 0.08)));
      let cLineSum = 0;
      for (let k = 1; k < cols; k++) {
        const center = Math.round(innerLeft - box.left + k * cw);
        let peak = 0;
        for (let dx = -colTol; dx <= colTol; dx++) {
          const idx = Math.min(colEnergy.length - 1, Math.max(0, center + dx));
          if (colEnergy[idx] > peak) peak = colEnergy[idx];
        }
        cLineSum += peak;
      }
      const cLine = cLineSum / (cols - 1);

      let cMidSum = 0;
      for (let k = 0; k < cols; k++) {
        const idx = Math.min(
          colEnergy.length - 1,
          Math.max(0, Math.round(innerLeft - box.left + (k + 0.5) * cw))
        );
        cMidSum += colEnergy[idx];
      }
      const cMid = cMidSum / cols;

      const rowTol = Math.max(4, Math.min(8, Math.round(ch * 0.08)));
      let rLineSum = 0;
      for (let k = 1; k < rows; k++) {
        const center = Math.round(innerTop - box.top + k * ch);
        let peak = 0;
        for (let dy = -rowTol; dy <= rowTol; dy++) {
          const idx = Math.min(rowEnergy.length - 1, Math.max(0, center + dy));
          if (rowEnergy[idx] > peak) peak = rowEnergy[idx];
        }
        rLineSum += peak;
      }
      const rLine = rLineSum / (rows - 1);

      let rMidSum = 0;
      for (let k = 0; k < rows; k++) {
        const idx = Math.min(
          rowEnergy.length - 1,
          Math.max(0, Math.round(innerTop - box.top + (k + 0.5) * ch))
        );
        rMidSum += rowEnergy[idx];
      }
      const rMid = rMidSum / rows;

      const score = cLine - cMid + (rLine - rMid) - ratioErr * 80;
      if (score > bestScore) {
        bestScore = score;
        bestRows = rows;
        bestCols = cols;
      }
    }
  }

  if (bestRows === 0 || bestCols === 0) {
    throw new Error(
      `Could not detect a ${MIN_SIZE}–${MAX_SIZE} square-cell grid in this screenshot.`
    );
  }

  const cellWidth = bw / bestCols;
  const cellHeight = bh / bestRows;
  const frameColor = estimateFrameColor(
    data,
    width,
    box,
    innerLeft,
    innerTop,
    innerRight,
    innerBottom,
    bg
  );

  // Classify cells: text candidates vs empty vs blocked (supports blank & colored/cutout boards)
  const cellStats: {
    pixels: [number, number, number][];
    med: [number, number, number];
    hasText: boolean;
    fracBg: number;
    fracFrame: number;
    isCutout: boolean;
  }[][] = [];
  const nonBgNonTextMeds: [number, number, number][] = [];

  for (let row = 0; row < bestRows; row++) {
    const rowArr: {
      pixels: [number, number, number][];
      med: [number, number, number];
      hasText: boolean;
      fracBg: number;
      fracFrame: number;
      isCutout: boolean;
    }[] = [];
    for (let col = 0; col < bestCols; col++) {
      const cx0 = Math.round(innerLeft + col * cellWidth + cellWidth * 0.22);
      const cx1 = Math.round(
        innerLeft + (col + 1) * cellWidth - cellWidth * 0.22
      );
      const cy0 = Math.round(innerTop + row * cellHeight + cellHeight * 0.22);
      const cy1 = Math.round(
        innerTop + (row + 1) * cellHeight - cellHeight * 0.22
      );

      const pixels: [number, number, number][] = [];
      for (let y = cy0; y < cy1; y++) {
        for (let x = cx0; x < cx1; x++) {
          const i = (y * width + x) * 4;
          pixels.push([data[i], data[i + 1], data[i + 2]]);
        }
      }

      const wx0 = Math.round(innerLeft + col * cellWidth + cellWidth * 0.1);
      const wx1 = Math.round(
        innerLeft + (col + 1) * cellWidth - cellWidth * 0.1
      );
      const wy0 = Math.round(innerTop + row * cellHeight + cellHeight * 0.1);
      const wy1 = Math.round(
        innerTop + (row + 1) * cellHeight - cellHeight * 0.1
      );
      let bgCount = 0;
      let frameCount = 0;
      let wideTotal = 0;
      for (let y = wy0; y < wy1; y++) {
        for (let x = wx0; x < wx1; x++) {
          const i = (y * width + x) * 4;
          const rgb: [number, number, number] = [
            data[i],
            data[i + 1],
            data[i + 2],
          ];
          if (rgbDist(rgb, bg) < 22) bgCount++;
          if (frameColor && rgbDist(rgb, frameColor) < 45) frameCount++;
          wideTotal++;
        }
      }

      const fracBg = wideTotal > 0 ? bgCount / wideTotal : 0;
      const fracFrame = wideTotal > 0 ? frameCount / wideTotal : 0;
      const isFrameCutout =
        frameColor !== null && fracBg >= 0.18 && fracBg + fracFrame >= 0.62;
      const isBgCutout =
        fracBg >= 0.55 &&
        (frameColor !== null ||
          !hasFourCellBorders(
            data,
            width,
            height,
            Math.round(innerLeft + col * cellWidth),
            Math.round(innerTop + row * cellHeight),
            Math.round(innerLeft + (col + 1) * cellWidth),
            Math.round(innerTop + (row + 1) * cellHeight),
            bg
          ));
      const isCutout = isFrameCutout || isBgCutout;

      const med = medianRgb(pixels);
      const medLum = lum(med[0], med[1], med[2]);
      let fgCount = 0;
      for (const p of pixels) {
        if (Math.abs(lum(p[0], p[1], p[2]) - medLum) > 55) fgCount++;
      }
      const hasText =
        !isFrameCutout && pixels.length > 0 && fgCount / pixels.length >= 0.03;

      if (!hasText && !isFrameCutout && fracBg < 0.5) {
        nonBgNonTextMeds.push(med);
      }

      rowArr.push({
        pixels,
        med,
        hasText,
        fracBg,
        fracFrame,
        isCutout,
      });
    }
    cellStats.push(rowArr);
  }

  const hasDistinctOuterBg = nonBgNonTextMeds.length > 0;
  const tileBg = hasDistinctOuterBg
    ? medianRgb(nonBgNonTextMeds)
    : ([255, 255, 255] as [number, number, number]);
  const uniformTileCount = nonBgNonTextMeds.filter(
    (m) => rgbDist(m, tileBg) <= 28
  ).length;
  const hasUniformBlankTiles =
    hasDistinctOuterBg &&
    rgbDist(tileBg, bg) > 25 &&
    uniformTileCount / nonBgNonTextMeds.length >= 0.75;

  const blocked = makeGrid(bestRows, bestCols, false);
  const clueCells: DetectedCellBox[] = [];

  for (let row = 0; row < bestRows; row++) {
    for (let col = 0; col < bestCols; col++) {
      const stat = cellStats[row][col];
      if (hasDistinctOuterBg && stat.isCutout) {
        blocked[row][col] = true;
      } else if (stat.hasText) {
        clueCells.push({
          row,
          col,
          x0: Math.round(innerLeft + col * cellWidth + cellWidth * 0.12),
          y0: Math.round(innerTop + row * cellHeight + cellHeight * 0.12),
          x1: Math.round(innerLeft + (col + 1) * cellWidth - cellWidth * 0.12),
          y1: Math.round(
            innerTop + (row + 1) * cellHeight - cellHeight * 0.12
          ),
        });
      } else if (
        hasDistinctOuterBg &&
        hasUniformBlankTiles &&
        stat.pixels.length > 0
      ) {
        let nonTileCount = 0;
        for (const p of stat.pixels) {
          if (rgbDist(p, tileBg) > 25) nonTileCount++;
        }
        if (nonTileCount / stat.pixels.length > 0.2) {
          blocked[row][col] = true;
        }
      }
    }
  }

  return {
    rows: bestRows,
    cols: bestCols,
    innerLeft,
    innerTop,
    cellWidth,
    cellHeight,
    blocked,
    clueCells,
  };
}

function buildNormalizedDigitCanvas(
  sourceCanvas: HTMLCanvasElement,
  box: DetectedCellBox
): HTMLCanvasElement {
  const w = Math.max(4, box.x1 - box.x0);
  const h = Math.max(4, box.y1 - box.y0);
  const ctx = sourceCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  const raw = ctx.getImageData(box.x0, box.y0, w, h);
  const grays = new Uint8ClampedArray(w * h);
  const sorted: number[] = [];

  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const g = Math.round(lum(raw.data[p], raw.data[p + 1], raw.data[p + 2]));
    grays[i] = g;
    sorted.push(g);
  }

  sorted.sort((a, b) => a - b);
  const bgL = sorted[Math.floor(sorted.length / 2)];
  const minL = sorted[0];
  const maxL = sorted[sorted.length - 1];
  const lightOnDark = Math.abs(maxL - bgL) > Math.abs(minL - bgL);

  const norm = new Uint8ClampedArray(w * h);
  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const g = grays[idx];
      const out = lightOnDark
        ? Math.max(
            0,
            Math.min(255, Math.round(255 - ((g - bgL) * 255) / Math.max(1, maxL - bgL)))
          )
        : Math.max(
            0,
            Math.min(255, Math.round(((g - minL) * 255) / Math.max(1, bgL - minL)))
          );
      norm[idx] = out;
      if (out < 150) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    minX = 0;
    maxX = w - 1;
    minY = 0;
    maxY = h - 1;
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const cropCanvas = document.createElement("canvas");
  cropCanvas.width = cropW;
  cropCanvas.height = cropH;
  const cropCtx = cropCanvas.getContext("2d")!;
  const cropImg = cropCtx.createImageData(cropW, cropH);

  for (let y = 0; y < cropH; y++) {
    for (let x = 0; x < cropW; x++) {
      const v = norm[(minY + y) * w + (minX + x)];
      const dst = (y * cropW + x) * 4;
      cropImg.data[dst] = v;
      cropImg.data[dst + 1] = v;
      cropImg.data[dst + 2] = v;
      cropImg.data[dst + 3] = 255;
    }
  }
  cropCtx.putImageData(cropImg, 0, 0);

  const targetH = 48;
  const scale = targetH / Math.max(1, cropH);
  const scaledW = Math.max(8, Math.round(cropW * scale));
  const pad = 24;

  const outCanvas = document.createElement("canvas");
  outCanvas.width = scaledW + pad * 2;
  outCanvas.height = targetH + pad * 2;
  const outCtx = outCanvas.getContext("2d")!;
  outCtx.fillStyle = "#ffffff";
  outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";
  outCtx.drawImage(cropCanvas, pad, pad, scaledW, targetH);

  return outCanvas;
}

type TessWorker = import("tesseract.js").Worker;
let sharedWorkerPromise: Promise<TessWorker> | null = null;

async function getOcrWorker(): Promise<TessWorker> {
  if (!sharedWorkerPromise) {
    sharedWorkerPromise = (async () => {
      const { createWorker, PSM } = await import("tesseract.js");
      const worker = await createWorker("eng", 1, {
        workerPath: "/tesseract/worker.min.js",
        corePath: "/tesseract",
        langPath: "/tesseract",
        workerBlobURL: false,
        gzip: true,
      });
      await worker.setParameters({
        tessedit_char_whitelist: "0123456789",
        tessedit_pageseg_mode: PSM.SINGLE_WORD,
      });
      return worker;
    })();
  }
  return sharedWorkerPromise;
}

async function getOcrWorkerWithTimeout(
  timeoutMs = 6000
): Promise<TessWorker> {
  return await Promise.race([
    getOcrWorker(),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("WASM OCR timed out.")), timeoutMs)
    ),
  ]);
}

const MAX_OCR_DIM = 1400;

async function blobToCanvas(blob: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image."));
      el.src = url;
    });
    const rawW = img.naturalWidth || img.width;
    const rawH = img.naturalHeight || img.height;
    const scale = Math.min(1, MAX_OCR_DIM / Math.max(1, rawW, rawH));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(rawW * scale));
    canvas.height = Math.max(1, Math.round(rawH * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas 2D context unavailable.");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function extractPuzzleFromImage(
  blob: Blob,
  onProgress?: (message: string) => void
): Promise<OcrPuzzleResult> {
  onProgress?.("Reading image dimensions & grid...");
  const canvas = await blobToCanvas(blob);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const layout = detectBoardFromImageData(imageData);

  const values = makeGrid(layout.rows, layout.cols, 0);
  for (let r = 0; r < layout.rows; r++) {
    for (let c = 0; c < layout.cols; c++) {
      if (layout.blocked[r][c]) values[r][c] = BLOCKED;
    }
  }

  onProgress?.(
    `Detected ${layout.rows}×${layout.cols} grid. Reading ${layout.clueCells.length} clues...`
  );

  const maxClue = layout.rows * layout.cols;
  const lowConfidenceMap = new Map<string, DetectedCellBox>();

  for (const cell of layout.clueCells) {
    const { norm, w, h } = normalizeCellPatch(imageData, cell);
    const recognized = recognizeClueDigits(norm, w, h);
    const num = recognized.value;

    if (num === MYSTERY) {
      values[cell.row][cell.col] = MYSTERY;
      if (recognized.confidence < 72) {
        lowConfidenceMap.set(`${cell.row},${cell.col}`, cell);
      }
    } else if (num !== null && Number.isInteger(num) && num >= 1 && num <= maxClue) {
      values[cell.row][cell.col] = num;
      if (recognized.confidence < 72) {
        lowConfidenceMap.set(`${cell.row},${cell.col}`, cell);
      }
    } else {
      lowConfidenceMap.set(`${cell.row},${cell.col}`, cell);
    }
  }

  // Optional WASM secondary check only for ambiguous numeric cells when WebAssembly is available.
  // Never blocks or errors on mobile browsers where WASM is disabled or unreliable, and skips '?' clues.
  const numericRefineEntries = Array.from(lowConfidenceMap.entries()).filter(
    ([, cell]) => values[cell.row][cell.col] !== MYSTERY
  );
  if (numericRefineEntries.length > 0 && typeof WebAssembly !== "undefined") {
    try {
      onProgress?.(
        `Refining ${numericRefineEntries.length} low-confidence clue${numericRefineEntries.length === 1 ? "" : "s"}...`
      );
      const worker = await getOcrWorkerWithTimeout();
      for (const [key, cell] of numericRefineEntries) {
        const digitCanvas = buildNormalizedDigitCanvas(canvas, cell);
        const result = await worker.recognize(digitCanvas);
        const digits = result.data.text.replace(/\D/g, "");
        const num = Number.parseInt(digits, 10);
        if (Number.isInteger(num) && num >= 1 && num <= maxClue) {
          values[cell.row][cell.col] = num;
          if (result.data.confidence >= 65) {
            lowConfidenceMap.delete(key);
          }
        }
      }
    } catch {
      // Keep pure-JS OCR results and amber low-confidence highlights.
    }
  }

  const lowConfidenceCells: [number, number][] = Array.from(
    lowConfidenceMap.values()
  ).map((cell) => [cell.row, cell.col]);

  return {
    rows: layout.rows,
    cols: layout.cols,
    values,
    clueCount: collectClues(values).length,
    mysteryCount: collectMysteries(values).length,
    blockedCount: collectBlocked(values).length,
    savedAt: null,
    lowConfidenceCells,
  };
}
