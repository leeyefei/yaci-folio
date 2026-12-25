import type { Atlas, WordRef } from "../atlas/types";
import { MEDIA } from "../atlas/types";

export const CEFR_CODES = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export const CEFR_NAMES = ["入门", "基础", "进阶", "中高", "高级", "精通"] as const;
export const CEFR_IELTS = ["3.5 – 4.5", "4.5 – 5.0", "5.5 – 6.0", "6.5 – 7.0", "7.5 – 8.0", "8.5+"] as const;
export const CEFR_SUMMARIES = [
  "正处在英语词汇启航阶段，先把最常用的核心星辰点亮，进步会非常直观。",
  "日常基础词已有一定积累，稳固高频表达后就能顺畅读懂常见话题。",
  "已跨过基础门槛，正迈向雅思核心词汇区间，坚持积累很快就能突破瓶颈。",
  "具备扎实的中高阶词汇储备，攻克学术高频与同义替换就能冲刺高分。",
  "拥有优秀的高阶英语词汇视野，精炼 C1–C2 学术精词即可向顶尖表现迈进。",
  "词汇深度已达精通水准，足以从容驾驭复杂学术文本与精准地道表达。",
] as const;

export const MAX_LEVEL = CEFR_CODES.length - 1;

/** Words per recognition round; a round decides whether to climb or drop a band. */
export const ROUND_SIZE = 3;
/** Cap on staircase rounds, so the test never drags on even if it keeps swinging. */
export const MAX_ROUNDS = 4;
/** Meaning → English probes at the end, to measure production separately. */
export const PRODUCE_ITEMS = 3;
export const OPTIONS_PER_ITEM = 4;
/** Hard ceiling on questions answered (4 × 3 recognition + 3 production). */
export const PLACEMENT_MAX_ITEMS = MAX_ROUNDS * ROUND_SIZE + PRODUCE_ITEMS;
/** Everyone starts probing at B1: two correct climbs a band, two misses drops one. */
export const START_LEVEL = 2;

export type PlacementStage = "recognize" | "produce" | "done";
export type PlacementKind = "recognize" | "produce";

export interface PlacementQuestion {
  id: string;
  kind: PlacementKind;
  /** English headword (shown for recognition, hidden for production). */
  word: string;
  /** Chinese gloss, always shown. */
  zh: string;
  ipa: string;
  cefr: number;
  /** Recognition only: 4 Chinese glosses, exactly one of which is `zh`. */
  options?: string[];
}

export interface PlacementTrial {
  id: string;
  cefr: number;
  kind: PlacementKind;
  correct: boolean;
}

export interface PlacementState {
  seed: number;
  stage: PlacementStage;
  /** Level being probed for recognition. */
  level: number;
  /** Level whose words get tested for production. */
  prodLevel: number;
  /** Estimated recognition ceiling once the staircase closes; -1 while running. */
  ceiling: number;
  asked: string[];
  trials: PlacementTrial[];
}

export interface LevelScore {
  level: number;
  code: (typeof CEFR_CODES)[number];
  name: (typeof CEFR_NAMES)[number];
  mastery: number;
  count: number;
  know: number;
  fuzzy: number;
  unknown: number;
}

export interface ProductionScore {
  asked: number;
  correct: number;
  /** 0..1 */
  rate: number;
  level: number;
  code: (typeof CEFR_CODES)[number];
}

export interface PlacementResult {
  estimatedVocab: number;
  cefrLevel: number;
  cefrCode: (typeof CEFR_CODES)[number];
  cefrName: (typeof CEFR_NAMES)[number];
  ieltsBand: (typeof CEFR_IELTS)[number];
  summary: (typeof CEFR_SUMMARIES)[number];
  startLevel: number;
  startCode: (typeof CEFR_CODES)[number];
  startName: (typeof CEFR_NAMES)[number];
  overallMastery: number;
  levels: LevelScore[];
  /** End-of-test typing probe: how many words you *recognise* you can also write. */
  production: ProductionScore;
}

/** Relative vocabulary weight per CEFR band (A1..C2), summing to 1.0. */
const BAND_WEIGHTS = [0.1, 0.13, 0.18, 0.24, 0.21, 0.14] as const;

const CLEAN_HEADWORD = /^[A-Za-z]{3,14}$/;
const clampLevel = (n: number) => Math.max(0, Math.min(MAX_LEVEL, n));

const isClean = (w: WordRef) => CLEAN_HEADWORD.test(w.word.trim());
const isIllustrated = (w: WordRef) => (w.media & MEDIA.img) !== 0;

/** FNV-1a: stable across runs, so the same seed always yields the same test. */
function hash(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** 0 = best: illustrated clean headword with IPA and a gloss. */
function tierOf(w: WordRef): number {
  if (isIllustrated(w) && isClean(w) && w.ipa.trim() && w.zh.trim()) return 0;
  if (isIllustrated(w) && isClean(w)) return 1;
  if (isClean(w)) return 2;
  return 3;
}

const POOL_CACHE = new Map<string, WordRef[][]>();

/** Deterministic, tier-ordered word order for each CEFR band. */
function pools(atlas: Atlas, seed: number): WordRef[][] {
  const key = `${atlas.id}#${atlas.words.length}#${seed}`;
  const hit = POOL_CACHE.get(key);
  if (hit) return hit;

  const byLevel: WordRef[][] = Array.from({ length: CEFR_CODES.length }, () => []);
  for (const w of atlas.words) if (w.cefr >= 0 && w.cefr <= MAX_LEVEL) byLevel[w.cefr].push(w);
  for (const pool of byLevel) {
    pool.sort((a, b) => tierOf(a) - tierOf(b) || hash(`${seed}|${a.id}`) - hash(`${seed}|${b.id}`));
  }
  if (POOL_CACHE.size > 8) POOL_CACHE.clear();
  POOL_CACHE.set(key, byLevel);
  return byLevel;
}

/** First unused word of `level`; falls back to the nearest band that still has one. */
function pickWord(atlas: Atlas, level: number, seed: number, asked: string[]): WordRef | null {
  const used = new Set(asked);
  const byLevel = pools(atlas, seed);
  for (let offset = 0; offset <= MAX_LEVEL; offset++) {
    for (const lv of offset === 0 ? [level] : [level + offset, level - offset]) {
      if (lv < 0 || lv > MAX_LEVEL) continue;
      const found = byLevel[lv].find((w) => !used.has(w.id));
      if (found) return found;
    }
  }
  return null;
}

/** Three plausible glosses, shuffled together with the correct one. */
function buildOptions(atlas: Atlas, word: WordRef, seed: number): string[] {
  const byLevel = pools(atlas, seed);
  const correct = word.zh.trim();
  const glosses: string[] = [];
  // Same band first (the fairest distractors), widening only if the band is thin.
  for (let offset = 0; offset <= MAX_LEVEL && glosses.length < OPTIONS_PER_ITEM - 1; offset++) {
    for (const lv of offset === 0 ? [word.cefr] : [word.cefr + offset, word.cefr - offset]) {
      if (lv < 0 || lv > MAX_LEVEL) continue;
      const band = byLevel[lv]
        .filter((w) => w.id !== word.id)
        .sort((a, b) => hash(`${seed}|${word.id}|${a.id}`) - hash(`${seed}|${word.id}|${b.id}`));
      for (const w of band) {
        const zh = w.zh.trim();
        if (!zh || zh === correct || glosses.includes(zh) || zh.length > 60) continue;
        glosses.push(zh);
        if (glosses.length === OPTIONS_PER_ITEM - 1) break;
      }
    }
  }

  // Deterministic shuffle so the answer does not always sit in the same slot.
  return [correct, ...glosses].sort(
    (a, b) => hash(`${seed}|${word.id}|slot|${a}`) - hash(`${seed}|${word.id}|slot|${b}`),
  );
}

export function createPlacement(seed = Date.now()): PlacementState {
  return {
    seed,
    stage: "recognize",
    level: START_LEVEL,
    prodLevel: START_LEVEL,
    ceiling: -1,
    asked: [],
    trials: [],
  };
}

/** The question currently on screen, or null when the test is over. */
export function placementQuestion(atlas: Atlas, state: PlacementState): PlacementQuestion | null {
  if (state.stage === "done") return null;
  const level = state.stage === "produce" ? state.prodLevel : state.level;
  const word = pickWord(atlas, level, state.seed, state.asked);
  if (!word) return null;
  const base: PlacementQuestion = {
    id: word.id,
    kind: state.stage === "produce" ? "produce" : "recognize",
    word: word.word,
    zh: word.zh.trim(),
    ipa: word.ipa,
    cefr: word.cefr,
  };
  if (base.kind === "produce") return base;
  return { ...base, options: buildOptions(atlas, word, state.seed) };
}

/**
 * Record one answer and advance the staircase.
 *
 * Recognition runs in rounds of `ROUND_SIZE`: 2+ correct in a round climbs one
 * band, fewer drops one band. The test closes as soon as the staircase would
 * revisit a band (i.e. it converged), hits either end, or runs `MAX_ROUNDS`.
 * The estimate is the last band passed — the level the learner can actually
 * handle, and where new cards should start.
 */
export function recordPlacement(
  state: PlacementState,
  question: PlacementQuestion,
  correct: boolean,
): PlacementState {
  const next: PlacementState = {
    ...state,
    asked: [...state.asked, question.id],
    trials: [...state.trials, { id: question.id, cefr: question.cefr, kind: question.kind, correct }],
  };

  if (question.kind === "produce") {
    const produced = next.trials.filter((t) => t.kind === "produce").length;
    if (produced >= PRODUCE_ITEMS) return { ...next, stage: "done" };
    return next;
  }

  const rounds = next.trials.filter((t) => t.kind === "recognize");
  if (rounds.length % ROUND_SIZE !== 0) return next; // mid-round, keep going

  const round = rounds.slice(-ROUND_SIZE);
  const passed = round.filter((t) => t.correct).length >= 2;
  const probed = new Set(rounds.map((t) => t.cefr));
  const target = passed ? Math.min(MAX_LEVEL, question.cefr + 1) : Math.max(0, question.cefr - 1);
  const ceiling = clampLevel(passed ? question.cefr : question.cefr - 1);
  const roundsDone = rounds.length / ROUND_SIZE;

  const converged = target === question.cefr || probed.has(target);
  if (converged || roundsDone >= MAX_ROUNDS) {
    return { ...next, stage: "produce", prodLevel: ceiling, ceiling };
  }
  return { ...next, level: target };
}

/** How many questions have been answered so far. */
export const placementProgress = (state: PlacementState) => state.trials.length;

/**
 * Fill unmeasured bands by interpolating between the probed ones, then weight
 * the six bands into a vocabulary estimate, so the number stays smooth instead
 * of jumping between round outcomes.
 */
function smoothMastery(levels: LevelScore[]): number[] {
  const known = levels
    .map((l, i) => ({ i, m: l.count > 0 ? l.mastery : null }))
    .filter((x): x is { i: number; m: number } => x.m !== null);
  const out = new Array<number>(levels.length).fill(0);
  if (!known.length) return out;
  for (let i = 0; i < levels.length; i++) {
    const exact = known.find((k) => k.i === i);
    if (exact) {
      out[i] = exact.m;
      continue;
    }
    const below = [...known].reverse().find((k) => k.i < i);
    const above = known.find((k) => k.i > i);
    if (below && above) out[i] = below.m + ((above.m - below.m) * (i - below.i)) / (above.i - below.i);
    else if (below) out[i] = below.m;
    else if (above) out[i] = above.m;
  }
  return out;
}

export function summarizePlacement(state: PlacementState, totalWords: number): PlacementResult {
  const buckets = Array.from({ length: CEFR_CODES.length }, () => ({ count: 0, correct: 0 }));
  for (const t of state.trials) {
    if (t.kind !== "recognize") continue;
    const b = buckets[clampLevel(t.cefr)];
    b.count += 1;
    if (t.correct) b.correct += 1;
  }

  const levels: LevelScore[] = buckets.map((b, level) => ({
    level,
    code: CEFR_CODES[level],
    name: CEFR_NAMES[level],
    mastery: b.count ? b.correct / b.count : 0,
    count: b.count,
    know: b.correct,
    fuzzy: 0,
    unknown: b.count - b.correct,
  }));

  const mastery = smoothMastery(levels);
  let weighted = 0;
  for (let i = 0; i < levels.length; i++) weighted += mastery[i] * BAND_WEIGHTS[i];
  const overallMastery = mastery.reduce((a, b) => a + b, 0) / levels.length;

  const ceilingWords = totalWords > 0 ? Math.min(8500, Math.max(600, Math.round(totalWords))) : 8500;
  const floor = Math.min(300, Math.max(50, Math.round(ceilingWords * 0.04)));
  const raw = floor + weighted * (ceilingWords - floor);
  const estimatedVocab =
    weighted <= 0
      ? floor
      : weighted >= 1
        ? ceilingWords
        : Math.max(floor, Math.min(ceilingWords, Math.round(raw / 50) * 50));

  const cefrLevel = clampLevel(state.ceiling >= 0 ? state.ceiling : Math.floor(weighted * CEFR_CODES.length));

  const produced = state.trials.filter((t) => t.kind === "produce");
  const correct = produced.filter((t) => t.correct).length;
  const production: ProductionScore = {
    asked: produced.length,
    correct,
    rate: produced.length ? correct / produced.length : 0,
    level: cefrLevel,
    code: CEFR_CODES[cefrLevel],
  };

  return {
    estimatedVocab,
    cefrLevel,
    cefrCode: CEFR_CODES[cefrLevel],
    cefrName: CEFR_NAMES[cefrLevel],
    ieltsBand: CEFR_IELTS[cefrLevel],
    summary: CEFR_SUMMARIES[cefrLevel],
    startLevel: cefrLevel,
    startCode: CEFR_CODES[cefrLevel],
    startName: CEFR_NAMES[cefrLevel],
    overallMastery,
    levels,
    production,
  };
}

/** Case/punctuation-insensitive comparison for the production probe. */
export function matchesHeadword(input: string, headword: string): boolean {
  const norm = (s: string) =>
    s
      .trim()
      .toLowerCase()
      .replace(/[^a-z ]+/g, "")
      .replace(/\s+/g, " ");
  return norm(input) === norm(headword);
}
