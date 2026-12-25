import type { Atlas, Entry, WordRef } from "../atlas/types";
import { hashSeed, normalize, shuffle, splitPair } from "./text";

/**
 * "Use it in the wild" questions, built from the entry that the quiz has already
 * loaded — no extra data files, no extra requests:
 *
 * - synonym:     which of these four words means the same as the headword?
 * - collocation: this Chinese phrase — which fixed English collocation is it?
 * - gloss:       last resort for entries with no usable synonyms or collocations —
 *                the Chinese sense, pick the word that carries it.
 *
 * Both keep every option a real word or a real collocation from this dictionary,
 * so the learner never has to guess at invented English.
 */
export interface ExtendedQuiz {
  variant: "synonym" | "collocation" | "gloss";
  /** Headword for a synonym swap; the Chinese cue for collocation and gloss. */
  prompt: string;
  options: string[];
  sol: string;
}

const CLEAN_WORD = /^[a-z][a-z'-]{2,23}$/;

/** "n. 图书馆；藏书室" -> {图书馆, 藏书室} */
function sensesOf(zh: string) {
  return new Set(
    zh
      .split(/[｜|；;，,]/)
      .map((s) => normalize(s.replace(/^[a-z]+\.?\s*/i, "")))
      .filter(Boolean),
  );
}

function entrySenses(entry: Entry) {
  const out = new Set<string>();
  for (const s of entry.senses ?? []) for (const x of sensesOf(s.zh)) out.add(x);
  return out;
}

const overlaps = (a: Set<string>, b: Set<string>) => {
  for (const x of a) if (b.has(x)) return true;
  return false;
};

function synonymQuiz(atlas: Atlas, entry: Entry, seed: string): ExtendedQuiz | null {
  const own = entrySenses(entry);
  const candidates: WordRef[] = [];
  const synonymKeys = new Set<string>();
  for (const raw of entry.syn ?? []) {
    const key = normalize(raw);
    const ref = atlas.byWord.get(key);
    if (!ref || ref.id === entry.id || !CLEAN_WORD.test(key)) continue;
    candidates.push(ref);
    synonymKeys.add(key);
  }
  if (!candidates.length) return null;

  const answer = candidates[hashSeed(`${seed}:syn`) % candidates.length];
  const answerKey = normalize(answer.word);

  // Distractors: same band, close in length, and not a synonym or near-synonym of
  // the headword (their Chinese senses must not overlap the entry's).
  const scored: [number, WordRef][] = [];
  const from = Math.max(0, answer.order - 600);
  const to = Math.min(atlas.words.length, answer.order + 600);
  for (let i = from; i < to; i++) {
    const w = atlas.words[i];
    if (w.id === entry.id || w.id === answer.id) continue;
    const key = normalize(w.word);
    if (key === answerKey || synonymKeys.has(key) || !CLEAN_WORD.test(key)) continue;
    if (overlaps(sensesOf(w.zh), own)) continue;
    let score = hashSeed(`${seed}:${w.id}`) % 100;
    if (w.cefr === answer.cefr) score += 45;
    score += Math.max(0, 40 - Math.abs(w.word.length - answer.word.length) * 12);
    scored.push([score, w]);
  }
  scored.sort((a, b) => b[0] - a[0]);

  const picked: string[] = [];
  const seen = new Set<string>([answerKey]);
  for (const [, w] of scored) {
    const key = normalize(w.word);
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(w.word);
    if (picked.length === 3) break;
  }
  if (picked.length < 3) return null;

  return {
    variant: "synonym",
    prompt: entry.w,
    options: shuffle([answer.word, ...picked], hashSeed(`${seed}:syn:opt`)),
    sol: answer.word,
  };
}

function collocationQuiz(entry: Entry, seed: string): ExtendedQuiz | null {
  const pairs = (entry.col ?? [])
    .map(splitPair)
    .filter((p) => p.en && p.zh && p.en.length <= 48);
  if (pairs.length < 4) return null;

  const ordered = [...pairs].sort((a, b) => hashSeed(`${seed}:${a.en}`) - hashSeed(`${seed}:${b.en}`));
  const target = ordered[0];
  const others: string[] = [];
  const seenZh = new Set([target.zh]);
  for (const p of ordered.slice(1)) {
    if (others.length === 3) break;
    if (p.en === target.en || seenZh.has(p.zh)) continue;
    seenZh.add(p.zh);
    others.push(p.en);
  }
  if (others.length < 3) return null;

  return {
    variant: "collocation",
    prompt: target.zh,
    options: shuffle([target.en, ...others], hashSeed(`${seed}:col:opt`)),
    sol: target.en,
  };
}

/**
 * Last resort: no usable synonyms and too few collocations. Ask the plainest
 * question there is — the Chinese sense, then pick the word that carries it —
 * still with four real words from this dictionary as options.
 */
function glossQuiz(atlas: Atlas, entry: Entry, seed: string): ExtendedQuiz | null {
  const own = entrySenses(entry);
  const gloss = [...own][0] ?? normalize(entry.senses?.[0]?.zh ?? "");
  if (!gloss) return null;

  const scored: [number, WordRef][] = [];
  const from = Math.max(0, (atlas.byId.get(entry.id)?.order ?? 0) - 600);
  const to = Math.min(atlas.words.length, from + 1200);
  for (let i = from; i < to; i++) {
    const w = atlas.words[i];
    if (w.id === entry.id) continue;
    const key = normalize(w.word);
    if (!CLEAN_WORD.test(key)) continue;
    const senses = sensesOf(w.zh);
    if (overlaps(senses, own)) continue;
    let score = hashSeed(`${seed}:${w.id}`) % 100;
    if (w.cefr === (atlas.byId.get(entry.id)?.cefr ?? 0)) score += 40;
    score += Math.max(0, 30 - Math.abs(w.word.length - entry.w.length) * 10);
    scored.push([score, w]);
  }
  scored.sort((a, b) => b[0] - a[0]);

  const picked: string[] = [];
  const seen = new Set<string>([normalize(entry.w)]);
  for (const [, w] of scored) {
    const key = normalize(w.word);
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(w.word);
    if (picked.length === 3) break;
  }
  if (picked.length < 3) return null;

  return {
    variant: "gloss",
    prompt: gloss,
    options: shuffle([entry.w, ...picked], hashSeed(`${seed}:gloss:opt`)),
    sol: entry.w,
  };
}

/** Pick one extended question deterministically; null means "fall back to meaning". */
export function buildExtended(atlas: Atlas, entry: Entry, seed: string): ExtendedQuiz | null {
  const roll = hashSeed(`${seed}:ext`) % 100;
  const syn = roll < 60 ? synonymQuiz(atlas, entry, seed) : null;
  return syn ?? collocationQuiz(entry, seed) ?? glossQuiz(atlas, entry, seed);
}
