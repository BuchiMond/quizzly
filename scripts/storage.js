/* =========================================================
   Quizzly — storage.js
   Data Management Module: saves and loads quiz history from
   localStorage. No account or server needed.
   ========================================================= */

const HISTORY_KEY = 'quizzly_history_v1';
const MAX_ENTRIES = 50;

/** Adds one finished quiz to the history, newest first. */
export function saveResult(entry) {
  const history = getHistory();
  const record = { id: `${Date.now()}`, date: new Date().toISOString(), ...entry };
  history.unshift(record);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, MAX_ENTRIES)));
  return record;
}

/** Returns all saved quiz results, newest first. */
export function getHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Returns the best score (0–100) a user has gotten in a category, or null. */
export function getBestScore(categoryKey) {
  const attempts = getHistory().filter((h) => h.categoryKey === categoryKey && h.total > 0);
  if (!attempts.length) return null;
  return Math.max(...attempts.map((h) => Math.round((h.correct / h.total) * 100)));
}

export function clearHistory() {
  localStorage.removeItem(HISTORY_KEY);
}
