import { normalizePuzzleData, type PuzzleData } from "@/lib/shikaku";

export const CURRENT_STORAGE_KEY = "shikaku-solver:current";
export const PREVIOUS_STORAGE_KEY = "shikaku-solver:previous";
export const COMPLETED_STORAGE_KEY = "shikaku-solver:completed";
export const SOLVE_LOG_STORAGE_KEY = "shikaku-solver:solve-log";

export interface SolveLogEntry {
  id: string;
  levelName: string;
  meta: string;
  timeSeconds: number;
  moves: number;
  solvedAt: string;
}

export function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function readStoredSnapshot(key: string): PuzzleData | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return normalizePuzzleData(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeStoredJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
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
