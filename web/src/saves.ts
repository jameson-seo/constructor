// Saved games. The server hands out a save as text (GET /api/save); the browser keeps
// a few of them in localStorage and can also write one to a file or read one back.
// Nothing here talks to the server.

import type { SaveEntry } from "./types.js";

const KEY = "uwc.saves.v1";
const MAX_SAVES = 12;

export function listSaves(): SaveEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return Array.isArray(raw) ? raw.filter(isSave) : [];
  } catch {
    return [];
  }
}

/** a save as the server expects it back: { save, humans, seed, board } */
export function isSave(x: any): x is SaveEntry {
  return (
    x !== null &&
    typeof x === "object" &&
    typeof x.save === "string" &&
    Array.isArray(x.humans) &&
    x.humans.every((h: unknown) => typeof h === "string") &&
    Number.isInteger(x.seed) &&
    (x.board === "random" || x.board === "classic")
  );
}

/** @returns the new entry, or null if the browser refused to store it */
export function addSave({ save, humans, seed, board, difficulty, summary }: SaveEntry): SaveEntry | null {
  const entry: SaveEntry = { id: Date.now().toString(36), savedAt: new Date().toISOString(), summary, save, humans, seed, board, difficulty };
  try {
    localStorage.setItem(KEY, JSON.stringify([entry, ...listSaves()].slice(0, MAX_SAVES)));
    return entry;
  } catch {
    return null; // storage full or disabled (private window)
  }
}

export function deleteSave(id: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(listSaves().filter((s) => s.id !== id)));
  } catch {
    /* nothing to undo */
  }
}

export function downloadSave(entry: SaveEntry): void {
  const blob = new Blob([JSON.stringify(entry, null, 1)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `constructor-save-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** @returns an entry, or null when the text is not one of our save files */
export function parseSaveFile(text: string): SaveEntry | null {
  try {
    const x = JSON.parse(text);
    return isSave(x) ? x : null;
  } catch {
    return null;
  }
}

export function formatSavedAt(entry: SaveEntry): string {
  const when = new Date(entry.savedAt ?? "");
  return Number.isNaN(when.getTime()) ? "" : when.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

// ----- the automatic save: one slot, rewritten after every move, cleared when a game ends -----
const AUTO_KEY = "uwc.auto.v1";

export function writeAuto(entry: SaveEntry | null): void {
  try {
    if (entry) localStorage.setItem(AUTO_KEY, JSON.stringify({ ...entry, savedAt: new Date().toISOString() }));
    else localStorage.removeItem(AUTO_KEY);
  } catch {
    /* storage full or disabled: the manual save still works */
  }
}

export function readAuto(): SaveEntry | null {
  try {
    const x = JSON.parse(localStorage.getItem(AUTO_KEY) ?? "null");
    return isSave(x) ? x : null;
  } catch {
    return null;
  }
}
