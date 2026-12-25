import type { Atlas, WordRef } from "../atlas/types";
import type { CardState } from "../store/srs";
import { retrievability } from "../store/srs";
import type { Progress, RevLogEntry, Settings } from "../store/store";
import { hashSeed, normalize } from "./text";

/**
 * Numbers a self-learner can actually act on. Everything here is derived from the
 * progress the app already keeps — no extra instrumentation, no accounts, no server.
 */

const DAY = 86_400_000;

/** How long the current memory would survive: 4 buckets, the way people think about it. */
export interface StabilityBuckets {
  week: number;
  month: number;
  quarter: number;
  long: number;
}

export function stabilityBuckets(cards: Record<string, CardState>): StabilityBuckets {
  const out: StabilityBuckets = { week: 0, month: 0, quarter: 0, long: 0 };
  for (const c of Object.values(cards)) {
    if (c.s < 7) out.week++;
    else if (c.s < 30) out.month++;
    else if (c.s < 90) out.quarter++;
    else out.long++;
  }
  return out;
}

/** Average chance of recall at 1 / 3 / 7 / 14 / 30 days from now, if nothing is reviewed. */
export const CURVE_DAYS = [1, 3, 7, 14, 30] as const;

export function retentionCurve(cards: Record<string, CardState>, now = Date.now()): { day: number; p: number }[] {
  const list = Object.values(cards);
  return CURVE_DAYS.map((day) => {
    if (!list.length) return { day, p: 0 };
    const at = now + day * DAY;
    const sum = list.reduce((acc, c) => acc + retrievability(c, at), 0);
    return { day, p: sum / list.length };
  });
}

/** Where the learner is now, e.g. "还有 62% 会认" — the headline of the forgetting curve. */
export const curveHeadline = (curve: { day: number; p: number }[]) => curve.find((x) => x.day === 7)?.p ?? 0;

export interface PaceWeek {
  /** Week label, e.g. "本周" or "3 周前". */
  label: string;
  pick: number;
  write: number;
  n: number;
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
};

const WRITE_KINDS = new Set(["spell", "produce", "dictation"]);

/**
 * Answer speed per week, split into "pick one" and "write it" — the same split the
 * scoring baseline uses. Falling numbers mean the words are becoming automatic.
 */
export function paceTrend(revlog: RevLogEntry[] = [], now = Date.now(), weeks = 4): PaceWeek[] {
  const out: PaceWeek[] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const from = now - (w + 1) * 7 * DAY;
    const to = now - w * 7 * DAY;
    const rows = revlog.filter((r) => r.at >= from && r.at < to && (r.ms ?? 0) > 0);
    const pick = rows.filter((r) => !WRITE_KINDS.has(r.k ?? "")).map((r) => r.ms ?? 0);
    const write = rows.filter((r) => WRITE_KINDS.has(r.k ?? "")).map((r) => r.ms ?? 0);
    out.push({ label: w === 0 ? "本周" : `${w} 周前`, pick: median(pick), write: median(write), n: rows.length });
  }
  return out;
}

/** Which part of the day the learner actually does the work — and does it well. */
export interface BusyWindow {
  label: string;
  n: number;
  share: number;
  accuracy: number;
}

export function busyWindow(revlog: RevLogEntry[] = []): BusyWindow | null {
  if (!revlog.length) return null;
  const windows: [string, number, number][] = [
    ["清晨 5–9", 5, 9],
    ["上午 9–12", 9, 12],
    ["下午 12–18", 12, 18],
    ["夜晚 18–24", 18, 24],
    ["深夜 0–5", 0, 5],
  ];
  let best: { label: string; n: number; ok: number } | null = null;
  for (const [label, from, to] of windows) {
    const rows = revlog.filter((r) => {
      const h = new Date(r.at).getHours();
      return from <= to ? h >= from && h < to : h >= from || h < to;
    });
    const ok = rows.filter((r) => r.g !== 1).length;
    if (rows.length && (!best || rows.length > best.n)) best = { label, n: rows.length, ok };
  }
  if (!best) return null;
  return { label: best.label, n: best.n, share: best.n / revlog.length, accuracy: best.ok / best.n };
}

export interface LeakWord {
  id: string;
  lapses: number;
  s: number;
  /** Odds of recall right now, 0..1. */
  now: number;
}

/** Words already slipping: failed twice or more, still not stable. Worst first. */
export function leakWords(cards: Record<string, CardState>, now = Date.now(), limit = 10): LeakWord[] {
  return Object.entries(cards)
    .filter(([, c]) => c.lapses >= 2 && c.s < 30)
    .map(([id, c]) => ({ id, lapses: c.lapses, s: c.s, now: retrievability(c, now) }))
    .sort((a, b) => b.lapses - a.lapses || a.s - b.s)
    .slice(0, limit);
}

/**
 * A weekly 20-word sample: spread across the CEFR bands the learner has touched, so
 * the score is about memory rather than about which band happened to be drawn.
 */
export function weeklySample(atlas: Atlas, p: Progress, seed: number, size = 20): string[] {
  const learned = Object.keys(p.cards).filter((id) => atlas.byId.has(id));
  const pool = learned.length >= size ? learned : [...learned, ...atlas.words.slice(0, 400).map((w) => w.id).filter((id) => !p.cards[id])];
  const bands = new Map<number, string[]>();
  for (const id of pool) {
    const lv = atlas.byId.get(id)!.cefr;
    const list = bands.get(lv) ?? [];
    list.push(id);
    bands.set(lv, list);
  }
  const levels = [...bands.keys()].sort((a, b) => a - b);
  const out: string[] = [];
  const seen = new Set<string>();
  // Round-robin across bands, so even a big level cannot crowd out the others.
  for (let round = 0; out.length < size && round < size; round++) {
    for (const lv of levels) {
      if (out.length >= size) break;
      const list = bands.get(lv)!;
      const pick = list.sort((a, b) => (hashSeed(`${seed}:${a}`) - hashSeed(`${seed}:${b}`)) || a.localeCompare(b))[round % list.length];
      if (!pick || seen.has(pick)) continue;
      seen.add(pick);
      out.push(pick);
    }
  }
  return out;
}

/** Four clean options for the weekly check: the right gloss plus three same-band decoys. */
export function sampleOptions(atlas: Atlas, ref: WordRef, seed: number): string[] {
  const correct = ref.zh.trim();
  const seen = new Set([normalize(correct)]);
  const picked: string[] = [];
  const order = atlas.words
    .filter((w) => w.id !== ref.id && w.cefr === ref.cefr)
    .sort((a, b) => (hashSeed(`${seed}:${ref.id}:${a.id}`) - hashSeed(`${seed}:${ref.id}:${b.id}`)) || a.id.localeCompare(b.id));
  for (const w of [...order, ...atlas.words.filter((x) => x.id !== ref.id && x.cefr !== ref.cefr)]) {
    const zh = w.zh.trim();
    if (!zh || seen.has(normalize(zh))) continue;
    seen.add(normalize(zh));
    picked.push(zh);
    if (picked.length === 3) break;
  }
  return [correct, ...picked].sort(
    (a, b) => (hashSeed(`${seed}:${ref.id}:slot:${a}`) - hashSeed(`${seed}:${ref.id}:slot:${b}`)) || a.localeCompare(b),
  );
}

/** Words needed to reach a target CEFR band, and when the exam is. */
export interface ExamPlan {
  daysLeft: number;
  /** Words in the dictionary up to the target band. */
  targetWords: number;
  learned: number;
  remaining: number;
  /** New words per day the remaining time demands, clamped to what is human. */
  perDay: number;
  /** What the deadline actually asks for, before clamping — may be impossible. */
  needed: number;
  /** Share of the target reachable if the learner really does `perDay` every day. */
  reach: number;
  /** 0..1 share of the target already lit. */
  coverage: number;
  phase: "learn" | "review" | "exam-week";
}

export function examPlan(atlas: Atlas, p: Progress, settings: Settings, now = Date.now()): ExamPlan | null {
  const exam = settings.exam;
  if (!exam?.date) return null;
  const at = Date.parse(`${exam.date}T00:00:00`);
  if (!Number.isFinite(at)) return null;
  const daysLeft = Math.max(0, Math.ceil((at - now) / DAY));
  const level = Math.max(0, Math.min(5, exam.level ?? 5));
  const targetWords = atlas.words.filter((w) => w.cefr <= level).length;
  const learned = Object.keys(p.cards).filter((id) => {
    const ref = atlas.byId.get(id);
    return ref && ref.cefr <= level;
  }).length;
  const remaining = Math.max(0, targetWords - learned);
  const needed = daysLeft > 0 ? Math.ceil(remaining / daysLeft) : remaining;
  const perDay = daysLeft > 0 ? Math.max(3, Math.min(60, needed)) : 0;
  const reach = targetWords ? Math.min(1, (learned + perDay * daysLeft) / targetWords) : 0;
  const phase: ExamPlan["phase"] = daysLeft <= 7 ? "exam-week" : remaining === 0 ? "review" : "learn";
  return { daysLeft, targetWords, learned, remaining, perDay, needed, reach, coverage: targetWords ? learned / targetWords : 0, phase };
}

/** Tomorrow's load, so "how much is coming" stops being a surprise. */
export function tomorrowLoad(p: Progress, now = Date.now()) {
  const from = new Date(now);
  from.setHours(24, 0, 0, 0);
  const to = from.getTime() + DAY;
  let n = 0;
  for (const c of Object.values(p.cards)) if (c.due >= from.getTime() && c.due < to) n++;
  return n;
}
