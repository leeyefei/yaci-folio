import type { Atlas, WordRef } from "../atlas/types";
import { MEDIA } from "../atlas/types";
import { classifySpelling } from "../lib/spelling-errors";
import { hashSeed, normalize, shuffle } from "../lib/text";
import { isMastered, review, Rating, type Grade } from "./srs";
import { bumpDay, dayKey, REVLOG_MAX, store, type ActiveSession, type Progress, type QuizKind, type Settings, type Step } from "./store";

export function dueIds(p: Progress, now = Date.now()) {
  const known = p.known?.length ? new Set(p.known) : null;
  const leech = leechIds(p);
  return Object.entries(p.cards)
    .filter(([id, c]) => c.due <= now && !known?.has(id) && !leech.has(id))
    .sort((a, b) => a[1].due - b[1].due)
    .map(([id]) => id);
}

/** Recognition must be this stable (days) before the word may be asked for in production. */
export const PROD_UNLOCK_STABILITY = 7;
/** Cards that keep lapsing stop occupying the daily queue and move to the hard-word box. */
export const LEECH_LAPSES = 4;
/** How many production steps a single session may contain, so load never explodes. */
const PROD_PER_SESSION = 12;
/** Full-sentence dictation is the slowest task here; a few per session is plenty. */
export const DICT_PER_SESSION = 4;
/** Share of stable cards that come back as a whole-sentence dictation. */
const DICT_CHANCE = 10;

/**
 * Words stuck in a lapse loop: four or more failures and still not stably learned.
 * Pulling them out of the daily queue is what stops the "same ten words forever" feeling.
 */
export function leechIds(p: Progress): Set<string> {
  const out = new Set<string>();
  for (const [id, c] of Object.entries(p.cards)) {
    if (c.lapses >= LEECH_LAPSES && (c.st !== 2 || c.s < PROD_UNLOCK_STABILITY)) out.add(id);
  }
  return out;
}

/** Words the hard-word box may feed into a dedicated practice session. */
export function takeLeeches(p: Progress, limit = 10): string[] {
  return [...leechIds(p)].slice(0, limit);
}

export function newToday(p: Progress, now = Date.now()) {
  return p.days[dayKey(new Date(now))]?.n ?? 0;
}

/** Next unseen words along the learning path, starting at the learner's level. */
export function nextNew(atlas: Atlas, p: Progress, settings: Settings, count: number) {
  const out: string[] = [];
  const picked = new Set<string>();
  const known = p.known?.length ? new Set(p.known) : null;
  const pass = (from: number) => {
    for (const w of atlas.words) {
      if (out.length >= count) return;
      if (w.cefr < from || p.cards[w.id] || known?.has(w.id) || picked.has(w.id)) continue;
      picked.add(w.id);
      out.push(w.id);
    }
  };
  pass(settings.startLevel);
  if (out.length < count) pass(0);
  return out;
}

export function todayPlan(atlas: Atlas, p: Progress, s: Settings, now = Date.now()) {
  const due = dueIds(p, now).filter((id) => atlas.byId.has(id));
  const newLeft = Math.max(0, s.dailyNew - newToday(p, now));
  const fresh = nextNew(atlas, p, s, newLeft);
  return { due, fresh, minutes: Math.max(1, Math.round(due.length * 0.25 + fresh.length * 0.9)) };
}

function quizKind(ref: WordRef, p: Progress, s: Settings, salt: number): QuizKind {
  const c = p.cards[ref.id];
  const hasImg = !!(ref.media & MEDIA.img);
  const roll = hashSeed(ref.id + salt) % 100;
  // A word that is already recognition-stable occasionally gets asked the way the
  // exam asks it: a synonym swap or a fixed collocation (see lib/extended.ts).
  if (c && c.s >= 3 && hashSeed(`${ref.id}:${salt}:ext`) % 100 < 18) return "extend";
  // A word recognised stably for a week, with its example sentence recorded, is
  // ready for the real study habit: hear the sentence, write the sentence.
  if (c && c.s >= PROD_UNLOCK_STABILITY && ref.media & MEDIA.ex && hashSeed(`${ref.id}:${salt}:dict`) % 100 < DICT_CHANCE)
    return "dictation";
  if (!c || c.s < 2) {
    if (hasImg && roll < 45) return "picture";
    return roll < 80 ? "meaning" : "listen";
  }
  if (s.spell && (c.s >= 4 || roll < 35)) return roll < 75 ? "spell" : hasImg ? "picture" : "listen";
  return roll < 50 ? "listen" : hasImg ? "picture" : "meaning";
}

/** Distinct meaning segments of a zh gloss (senses and sub-meanings), with pos tags stripped. */
function senses(zh: string): Set<string> {
  return new Set(zh.split(/[｜|；;，,]/).map((s) => normalize(s.trim().replace(/^[a-z.]+\s*/, ""))).filter(Boolean));
}

/** Distractors that look plausible: same level, similar spelling or length, different meaning. */
export function distractors(atlas: Atlas, ref: WordRef, kind: QuizKind, seed: number) {
  const target = normalize(ref.word);
  const refSenses = senses(ref.zh);
  const scored: [number, WordRef][] = [];
  const pool = atlas.words;
  const start = Math.max(0, ref.order - 400);
  for (let i = start; i < Math.min(pool.length, ref.order + 400); i++) {
    const w = pool[i];
    if (w.id === ref.id || normalize(w.word) === target) continue;
    if ([...senses(w.zh)].some((s) => refSenses.has(s))) continue; // shares a meaning with the answer
    let score = hashSeed(w.id + seed) % 100;
    if (kind === "listen" || kind === "picture") {
      if (w.word[0]?.toLowerCase() === target[0]) score += 120;
      score += Math.max(0, 60 - Math.abs(w.word.length - target.length) * 20);
    } else {
      if (w.cefr === ref.cefr) score += 40;
      if (w.zh.split(" ")[0] === ref.zh.split(" ")[0]) score += 60; // same part of speech
    }
    scored.push([score, w]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  const seen = new Set<string>();
  const picks: string[] = [];
  for (const [, w] of scored) {
    const keys = kind === "meaning" ? [...senses(w.zh)] : [normalize(w.word)];
    if (keys.some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k));
    picks.push(w.id);
    if (picks.length === 3) break;
  }
  return shuffle([ref.id, ...picks], seed);
}

export function buildSession(
  atlas: Atlas,
  p: Progress,
  s: Settings,
  opts?: { ids?: string[]; reviewOnly?: boolean; newOnly?: boolean },
): ActiveSession {
  const seed = Date.now();
  const plan = todayPlan(atlas, p, s);
  const validIds = opts?.ids?.filter((id) => atlas.byId.has(id));
  const reviewIds = validIds ? validIds.filter((id) => p.cards[id]) : opts?.newOnly ? [] : plan.due.slice(0, 120);
  const newIds = validIds ? validIds.filter((id) => !p.cards[id]) : opts?.reviewOnly ? [] : plan.fresh;
  const steps: Step[] = [];
  let dictations = 0;
  const quiz = (id: string, salt: number): Step => {
    const ref = atlas.byId.get(id)!;
    let kind = quizKind(ref, p, s, seed + salt);
    // Cap the slowest task: past the budget, ask the same word an easier way.
    if (kind === "dictation") {
      if (dictations >= DICT_PER_SESSION) kind = "meaning";
      else dictations++;
    }
    const typed = kind === "spell" || kind === "produce" || kind === "extend" || kind === "dictation";
    return { id, kind, options: typed ? undefined : distractors(atlas, ref, kind, seed + salt) };
  };
  // Reviews first while attention is fresh, then new words in small groups:
  // meet five, then recall those five in a different order.
  reviewIds.forEach((id, i) => steps.push(quiz(id, i)));
  // Production queue: words already recognised stably get asked the other way round
  // (meaning -> spelling it back). Capped so a long absence never doubles the day.
  if (!opts?.newOnly) {
    const now = Date.now();
    const prodIds = (validIds ?? Object.keys(p.cards))
      .filter((id) => atlas.byId.has(id) && (p.cards[id]?.s ?? 0) >= PROD_UNLOCK_STABILITY)
      .sort((a, b) => (p.pcards?.[a]?.due ?? 0) - (p.pcards?.[b]?.due ?? 0))
      .filter((id) => (p.pcards?.[id]?.due ?? 0) <= now)
      .slice(0, PROD_PER_SESSION);
    prodIds.forEach((id) => steps.push({ id, kind: "produce" }));
  }
  for (let g = 0; g < newIds.length; g += 5) {
    const group = newIds.slice(g, g + 5);
    group.forEach((id) => steps.push({ id, kind: "intro" }));
    shuffle(group, seed + g).forEach((id, i) => steps.push(quiz(id, 1000 + g + i)));
  }
  return { id: `s${seed}`, started: seed, steps, index: 0, graded: {}, newIds, reviewIds };
}

/** How many words the learner can recognise vs. actually produce. */
export const productionCount = (p: Progress) => Object.values(p.pcards ?? {}).filter(isMastered).length;

/**
 * When spelling quizzes are disabled, rewrite remaining un-answered "spell" steps
 * in an active session into non-spell quizzes so the toggle takes effect live.
 */
export function applySpellSetting(atlas: Atlas, p: Progress, s: Settings): Progress {
  if (s.spell || !p.session || p.session.finished) return p;
  const sess = p.session;
  const startIdx = sess.pending ? sess.index + 1 : sess.index;
  let changed = false;
  const steps = sess.steps.map((step, i): Step => {
    if (i < startIdx || step.kind !== "spell") return step;
    const ref = atlas.byId.get(step.id);
    if (!ref) return step;
    changed = true;
    const seed = sess.started + i + 7919;
    const kind = quizKind(ref, p, { ...s, spell: false }, seed);
    return step.retry
      ? { id: step.id, kind, retry: true, options: distractors(atlas, ref, kind, seed) }
      : { id: step.id, kind, options: distractors(atlas, ref, kind, seed) };
  });
  return changed ? { ...p, session: { ...sess, steps } } : p;
}

/**
 * Drop steps referencing words removed from the atlas and keep session indices valid.
 * Returns null when no valid steps remain.
 */
export function sanitizeSession(atlas: Atlas, sess: ActiveSession): ActiveSession | null {
  if (!sess.steps.length) return null;
  const origIndex = Math.max(0, Math.min(sess.index, sess.steps.length));
  const hasInvalidStep = sess.steps.some((step) => !atlas.byId.has(step.id));
  const hasInvalidOption = sess.steps.some((step) => step.kind !== "intro" && step.options?.some((id) => !atlas.byId.has(id)));
  if (!hasInvalidStep && !hasInvalidOption) {
    return origIndex === sess.index ? sess : { ...sess, index: origIndex };
  }

  const currentStepDropped = origIndex < sess.steps.length && !atlas.byId.has(sess.steps[origIndex].id);
  const steps: Step[] = [];
  let index = 0;
  for (let i = 0; i < sess.steps.length; i++) {
    const step = sess.steps[i];
    const ref = atlas.byId.get(step.id);
    if (!ref) continue;
    if (i < origIndex) index++;
    if (step.kind !== "intro" && step.options && step.options.some((id) => !atlas.byId.has(id))) {
      steps.push({ ...step, options: distractors(atlas, ref, step.kind, sess.started + i) });
    } else {
      steps.push(step);
    }
  }
  if (!steps.length) return null;

  const finished = index >= steps.length ? (sess.finished ?? Date.now()) : sess.finished;
  const pending = currentStepDropped || index >= steps.length ? undefined : sess.pending;
  const newIds = sess.newIds.filter((id) => atlas.byId.has(id));
  const reviewIds = sess.reviewIds.filter((id) => atlas.byId.has(id));
  return { ...sess, steps, index, pending, finished, newIds, reviewIds };
}

/** Written answers take longer than picking one; both groups get their own pace baseline. */
const PACED_KINDS = new Set<QuizKind>(["spell", "produce", "dictation"]);

/** Cold-start pace (ms) used until the learner has enough of their own data. */
const DEFAULT_PACE: Record<"pick" | "write", number> = { pick: 5200, write: 13000 };

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
};

/**
 * Personal pace baseline: the median answer latency of the learner's last answers,
 * split into "pick one" and "write it" groups. Replaces the old hard-coded秒数 so a
 * slow-but-correct beginner is not punished as if they were an expert.
 */
export function personalBaseline(p: Progress): { pick: number; write: number } {
  const pick: number[] = [];
  const write: number[] = [];
  const log = p.revlog ?? [];
  for (let i = log.length - 1; i >= 0 && (pick.length < 40 || write.length < 40); i--) {
    const r = log[i];
    if (!r.ms || !r.k) continue;
    if (r.g === Rating.Again) continue; // failures say nothing about fluent pace
    (PACED_KINDS.has(r.k) ? write : pick).push(Math.min(60000, r.ms));
  }
  return {
    pick: pick.length >= 8 ? median(pick) : DEFAULT_PACE.pick,
    write: write.length >= 8 ? median(write) : DEFAULT_PACE.write,
  };
}

export function gradeFor(kind: QuizKind, correct: boolean, ms: number, hinted: boolean, baseline?: { pick: number; write: number }): Grade {
  if (!correct) return Rating.Again;
  if (hinted) return Rating.Hard;
  const base = baseline ?? DEFAULT_PACE;
  const mid = PACED_KINDS.has(kind) ? base.write : base.pick;
  const fast = Math.max(1200, Math.round(mid * 0.5));
  const slow = Math.max(fast + 1000, Math.round(mid * 1.7));
  if (ms > slow) return Rating.Hard;
  if (ms < fast && PACED_KINDS.has(kind)) return Rating.Easy;
  return Rating.Good;
}

/** Apply an answer. Only the first attempt for a word in a session updates memory and stats. */
export function answer(atlas: Atlas, step: Step & { kind: QuizKind }, correct: boolean, grade: Grade, value: string, ms = 0) {
  const { settings } = store.get();
  store.progress((p) => {
    const sess = p.session;
    if (!sess) return p;
    let next: Progress = { ...p, session: { ...sess, pending: { correct, value } } };
    const first = !(step.id in sess.graded) && !step.retry;
    if (first) {
      const now = Date.now();
      const revlog = [...(next.revlog ?? []), { id: step.id, g: grade, at: now, k: step.kind, ms: Math.round(Math.min(600000, Math.max(0, ms))) }].slice(-REVLOG_MAX);
      const production = step.kind === "produce" || step.kind === "dictation";
      const memory = production
        ? { ...next, pcards: { ...(next.pcards ?? {}), [step.id]: review(next.pcards?.[step.id], grade, now, settings.retention) } }
        : { ...next, cards: { ...next.cards, [step.id]: review(p.cards[step.id], grade, now, settings.retention) } };
      next = {
        ...memory,
        session: { ...next.session!, graded: { ...sess.graded, [step.id]: grade } },
        mistakes: correct ? next.mistakes : [step.id, ...next.mistakes.filter((x) => x !== step.id)].slice(0, 300),
        revlog,
      };
      next = bumpDay(next, { r: 1, c: correct ? 1 : 0, n: sess.newIds.includes(step.id) ? 1 : 0 });
      // A wrong typed answer says something about *how* the learner misspells,
      // not just that they missed: keep the shape of the slip for the diagnosis.
      if (!correct && value && (step.kind === "spell" || step.kind === "produce")) {
        const ref = atlas.byId.get(step.id);
        const kind = ref ? classifySpelling(value, ref.word) : null;
        if (kind) next = { ...next, spellErrors: { ...(next.spellErrors ?? {}), [kind]: (next.spellErrors?.[kind] ?? 0) + 1 } };
      }
    }
    if (!correct) {
      // Practise it again a few steps later in another format; never re-graded.
      const steps = [...next.session!.steps];
      const retries = steps.filter((x) => x.id === step.id && "retry" in x && x.retry).length;
      if (retries < 2) {
        const ref = atlas.byId.get(step.id)!;
        const kind: QuizKind =
          step.kind === "produce" ? "meaning" : step.kind === "meaning" ? (ref.media & MEDIA.img ? "picture" : "listen") : "meaning";
        const at = Math.min(steps.length, sess.index + 4);
        steps.splice(at, 0, { id: step.id, kind, retry: true, options: distractors(atlas, ref, kind, Date.now()) });
        next = { ...next, session: { ...next.session!, steps } };
      }
    }
    return next;
  });
}

/** Move to the next step; `seconds` is time spent on this step, capped so idle tabs don't inflate stats. */
export function advance(seconds: number) {
  store.progress((p) => {
    const s = p.session;
    if (!s) return p;
    const index = s.index + 1;
    const finished = index >= s.steps.length ? Date.now() : undefined;
    const next = bumpDay(p, { t: Math.max(0, Math.min(90, Math.round(seconds))) });
    return { ...next, session: { ...s, index, pending: undefined, finished } };
  });
}

export function sessionStats(s: ActiveSession) {
  const graded = Object.values(s.graded);
  const correct = graded.filter((g) => g !== Rating.Again).length;
  return { total: graded.length, correct, accuracy: graded.length ? Math.round((correct / graded.length) * 100) : 0 };
}

export const masteredCount = (p: Progress) => Object.values(p.cards).filter(isMastered).length;

/**
 * 今日闭环里的作答记分：五关没有 session，但同样要落到卡片、错词本和日志上，
 * 否则“过完五关”只是走过场，记忆里什么都没留下。
 */
export function gradeLoopItem(
  atlas: Atlas,
  id: string,
  /** 朗读（speak）不是词义题，但同样要写进记忆曲线。 */
  kind: QuizKind | "speak",
  correct: boolean,
  value: string,
  ms = 0,
): void {
  const ref = atlas.byId.get(id);
  if (!ref) return;
  const { settings } = store.get();
  const grade = correct ? Rating.Good : Rating.Again;
  store.progress((p) => {
    const now = Date.now();
    const memory = correct
      ? { ...p, cards: { ...p.cards, [id]: review(p.cards[id], grade, now, settings.retention) } }
      : { ...p, cards: { ...p.cards, [id]: review(p.cards[id], Rating.Again, now, settings.retention) } };
    let next: Progress = {
      ...memory,
      mistakes: correct ? p.mistakes : [id, ...p.mistakes.filter((x) => x !== id)].slice(0, 300),
      revlog: [...(p.revlog ?? []), { id, g: grade as Grade, at: now, k: kind as QuizKind, ms: Math.round(Math.min(600000, Math.max(0, ms))) }].slice(-REVLOG_MAX),
    };
    if (!correct && value && (kind === "spell" || kind === "produce" || kind === "dictation")) {
      const slip = classifySpelling(value, ref.word);
      if (slip) next = { ...next, spellErrors: { ...(next.spellErrors ?? {}), [slip]: (next.spellErrors?.[slip] ?? 0) + 1 } };
    }
    return bumpDay(next, { r: 1, c: correct ? 1 : 0 });
  });
}
