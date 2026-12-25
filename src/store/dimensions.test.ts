import assert from "node:assert/strict";
import { test } from "node:test";
import { MEDIA } from "../atlas/types";
import type { Atlas, WordRef } from "../atlas/types";
import {
  answer,
  buildSession,
  DICT_PER_SESSION,
  dueIds,
  gradeFor,
  leechIds,
  personalBaseline,
  PROD_UNLOCK_STABILITY,
  takeLeeches,
} from "./session";
import { Rating, type CardState, type Grade } from "./srs";
import { defaultSettings, emptyProgress, store, type Progress, type RevLogEntry } from "./store";

let seq = 0;
const w = (word: string, zh: string): WordRef => ({
  id: `t${++seq}`,
  word,
  zh,
  ipa: "",
  cefr: 2,
  topic: 0,
  media: 0,
  order: seq,
});

const atlasOf = (words: WordRef[]) => ({ words, byId: new Map(words.map((x) => [x.id, x])) }) as unknown as Atlas;

const card = (over: Partial<CardState> = {}): CardState => ({
  due: Date.now() - 1000,
  s: 5,
  d: 5,
  el: 1,
  sd: 1,
  ls: 0,
  reps: 2,
  lapses: 0,
  st: 2,
  last: Date.now() - 5000,
  seen: Date.now() - 9000,
  ...over,
});

const log = (kind: RevLogEntry["k"], ms: number, g: Grade = Rating.Good): RevLogEntry => ({
  id: "x",
  g,
  at: 1,
  k: kind,
  ms,
});

test("gradeFor falls back to cold-start pace when the learner has no history", () => {
  // Default pick pace ~5.2s: 4s is ordinary, 12s is slow.
  assert.equal(gradeFor("meaning", true, 4000, false), Rating.Good);
  assert.equal(gradeFor("meaning", true, 12000, false), Rating.Hard);
  assert.equal(gradeFor("meaning", false, 1000, false), Rating.Again);
  assert.equal(gradeFor("meaning", true, 1000, true), Rating.Hard);
});

test("personalBaseline adapts to the learner's own pace, separately for picking and writing", () => {
  const slowPicks = Array.from({ length: 12 }, () => log("meaning", 8000));
  const slowWrites = Array.from({ length: 12 }, () => log("spell", 20000));
  const p: Progress = { ...emptyProgress("t"), revlog: [...slowPicks, ...slowWrites] };
  const base = personalBaseline(p);
  assert.equal(base.pick, 8000);
  assert.equal(base.write, 20000);

  // 9s on a multiple-choice question is normal for this learner, not "slow".
  assert.equal(gradeFor("meaning", true, 9000, false, base), Rating.Good);
  // Same 9s is quick by their writing pace, but only spelled answers can be Easy.
  assert.equal(gradeFor("spell", true, 9000, false, base), Rating.Easy);
  assert.equal(gradeFor("meaning", true, 20000, false, base), Rating.Hard);
});

test("personalBaseline ignores failures and waits for enough samples", () => {
  const few = Array.from({ length: 5 }, () => log("meaning", 30000));
  assert.equal(personalBaseline({ ...emptyProgress("t"), revlog: few }).pick, 5200, "under 8 samples -> cold start");

  const noisy = [...Array.from({ length: 10 }, () => log("meaning", 3000)), ...Array.from({ length: 10 }, () => log("meaning", 90000, Rating.Again))];
  assert.equal(personalBaseline({ ...emptyProgress("t"), revlog: noisy }).pick, 3000, "failures do not set the pace");
});

test("leech words leave the daily queue and can be pulled into a dedicated session", () => {
  const a = w("thorough", "adj. 彻底的");
  const b = w("subtle", "adj. 微妙的");
  const p: Progress = {
    ...emptyProgress("t"),
    cards: { [a.id]: card({ lapses: 5, s: 2, st: 1 }), [b.id]: card({ lapses: 5, s: 40, st: 2 }) },
  };

  assert.deepEqual([...leechIds(p)], [a.id], "only the still-unstable lapsed card is a leech");
  assert.ok(!dueIds(p).includes(a.id), "leeches no longer fill the daily queue");
  assert.deepEqual(takeLeeches(p), [a.id]);
});

test("production steps only appear once recognition is stable, and land in pcards", () => {
  const stable = w("resilient", "adj. 有韧性的");
  const shaky = w("fragile", "adj. 脆弱的");
  const atlas = atlasOf([stable, shaky]);
  const p: Progress = {
    ...emptyProgress("t"),
    cards: { [stable.id]: card({ s: PROD_UNLOCK_STABILITY + 10, due: Date.now() + 86_400_000 }), [shaky.id]: card({ s: 3 }) },
  };

  const session = buildSession(atlas, p, defaultSettings);
  const produceIds = session.steps.filter((s) => s.kind === "produce").map((s) => s.id);
  assert.deepEqual(produceIds, [stable.id], "only the stable word is asked in production");

  store.progress(() => ({ ...p, session }));
  const step = session.steps.find((s) => s.kind === "produce")!;
  answer(atlas, step as never, true, Rating.Good, stable.word, 4200);
  const after = store.get().progress;
  assert.ok(after.pcards?.[stable.id], "production answers update pcards");
  assert.equal(after.cards[stable.id].s, p.cards[stable.id].s, "recognition memory is untouched by a production answer");
});

test("dictation appears for stable words that have a recorded example, and stays capped", () => {
  const words = Array.from({ length: 300 }, (_, i) => w(`word${i}`, `n. 词${i}`));
  const atlas = atlasOf(words.map((x) => ({ ...x, media: MEDIA.img | MEDIA.ex })));
  const cards: Record<string, CardState> = {};
  for (const x of words) cards[x.id] = card({ s: PROD_UNLOCK_STABILITY + 20, due: Date.now() - 1000 });
  const p: Progress = { ...emptyProgress("t"), cards };

  const session = buildSession(atlas, p, defaultSettings);
  const dictations = session.steps.filter((s) => s.kind === "dictation");
  assert.ok(dictations.length > 0, "some stable words should come back as sentence dictation");
  assert.ok(dictations.length <= DICT_PER_SESSION, `at most ${DICT_PER_SESSION} dictations per session`);
  for (const step of dictations) assert.equal((step as { options?: string[] }).options, undefined, "dictation is typed, not picked");
});

test("a word without a recorded example never becomes a dictation", () => {
  const words = Array.from({ length: 200 }, (_, i) => w(`silent${i}`, `n. 静音${i}`));
  const atlas = atlasOf(words.map((x) => ({ ...x, media: 1 })));
  const cards: Record<string, CardState> = {};
  for (const x of words) cards[x.id] = card({ s: PROD_UNLOCK_STABILITY + 20, due: Date.now() - 1000 });
  const p: Progress = { ...emptyProgress("t"), cards };

  const session = buildSession(atlas, p, defaultSettings);
  assert.equal(session.steps.filter((s) => s.kind === "dictation").length, 0);
});

test("a dictation answer moves the production dimension, not recognition", () => {
  const word = w("ingot", "n. 金属锭");
  const atlas = atlasOf([{ ...word, media: MEDIA.img | MEDIA.ex }]);
  const p: Progress = { ...emptyProgress("t"), cards: { [word.id]: card({ s: PROD_UNLOCK_STABILITY + 20, due: Date.now() - 1000 }) } };
  const session = buildSession(atlas, p, defaultSettings);
  // Force the kind: the hash decides whether the word is drawn as dictation.
  const steps = session.steps.map((s) => (s.id === word.id && s.kind !== "intro" ? { id: s.id, kind: "dictation" as const } : s));
  store.progress(() => ({ ...p, session: { ...session, steps } }));

  const step = steps.find((s) => s.kind === "dictation")!;
  answer(atlas, step as never, true, Rating.Good, "an ingot of gold", 9000);
  const after = store.get().progress;
  assert.ok(after.pcards?.[word.id], "dictation answers update pcards");
  assert.equal(after.cards[word.id]?.s, p.cards[word.id].s, "recognition memory is untouched by a dictation answer");
});
