/**
 * Sponsorship prompt: one gentle ask every N finished study rounds.
 *
 * The counter lives in localStorage (not in Progress) so it never touches
 * backups, cross-tab merging or the dataset schema. Each finished round is
 * de-duplicated by session id, so reloading the summary page cannot inflate it.
 */
import { useSyncExternalStore } from "react";

/** Show the prompt once every this many finished rounds. */
export const EVERY = 7;

const KEY = "yaci-folio:sponsor";

interface Record_ {
  rounds: number;
  /** Last counted session id, so a remount never counts the same round twice. */
  last?: string;
  /** Rounds already used for a prompt; keeps it to one prompt per threshold. */
  shown?: number;
}

function read(): Record_ {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Record_) : null;
    if (!v || typeof v.rounds !== "number" || !Number.isFinite(v.rounds)) return { rounds: 0 };
    return { rounds: Math.max(0, Math.round(v.rounds)), last: v.last, shown: v.shown };
  } catch {
    return { rounds: 0 };
  }
}

function write(v: Record_) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* private mode / quota: the prompt simply stays quiet */
  }
}

/** How many rounds the learner has finished so far (for tests and copy). */
export const roundsDone = () => read().rounds;

/**
 * Count one finished round. Returns true when this round is the one that
 * should raise the prompt (exactly every `EVERY` rounds, and never twice for
 * the same threshold).
 */
export function noteRound(sessionId: string): boolean {
  const cur = read();
  if (cur.last === sessionId) return false;
  const rounds = cur.rounds + 1;
  const step = Math.floor(rounds / EVERY);
  const shouldShow = rounds % EVERY === 0 && (cur.shown ?? 0) < step;
  write({ rounds, last: sessionId, shown: shouldShow ? step : cur.shown });
  return shouldShow;
}

/* ---------- open/close state, shared by the page trigger and the footer link ---------- */

let isOpen = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let resume: (() => void) | null = null;

/** Show the prompt. `onClose` lets the caller resume whatever it paused (e.g. the summary). */
export function showSponsor(onClose?: () => void) {
  resume = onClose ?? null;
  isOpen = true;
  emit();
}

export function hideSponsor() {
  isOpen = false;
  emit();
  const fn = resume;
  resume = null;
  fn?.();
}

export function useSponsorOpen() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => isOpen,
    () => isOpen,
  );
}
