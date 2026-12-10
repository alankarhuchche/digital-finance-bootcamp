// prefs.ts
// What the reader has decided about the page assistant. Kept in this browser only.

const STORAGE_KEY = 'dfl-assistant-v1';

export interface AssistantPrefs {
  /** The assistant has introduced itself once, so it doesn't pop up again. */
  met: boolean;
  /** The reader sent it away. It stays away on every page until they bring it back. */
  hidden: boolean;
  muted: boolean;
}

// Used for the rest of the visit when storage is blocked, as in some private windows.
let unsaved: AssistantPrefs | null = null;

export function readPrefs(): AssistantPrefs {
  if (unsaved) return unsaved;
  let saved: Partial<AssistantPrefs> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    // Corrupt or inaccessible storage reads as a first visit.
  }
  return { met: saved?.met === true, hidden: saved?.hidden === true, muted: saved?.muted === true };
}

export function savePrefs(change: Partial<AssistantPrefs>): void {
  const next = { ...readPrefs(), ...change };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    unsaved = next;
  }
}
