/** localStorage wrapped so the game works when storage is blocked or full. */

export function loadJSON<T>(key: string, parse: (v: unknown) => T | null): T | null {
  try {
    const s = localStorage.getItem(key);
    return s === null ? null : parse(JSON.parse(s));
  } catch {
    return null;
  }
}

export function saveJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable: carry on without it.
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}
