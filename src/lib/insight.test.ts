import assert from "node:assert/strict";
import { test } from "node:test";
import { MEDIA } from "../atlas/types";
import type { Atlas, WordRef } from "../atlas/types";
import {
  busyWindow,
  curveHeadline,
  examPlan,
  leakWords,
  paceTrend,
  retentionCurve,
  sampleOptions,
  stabilityBuckets,
  tomorrowLoad,
  weeklySample,
} from "./insight";
import type { CardState } from "../store/srs";
import { Rating } from "../store/srs";
import { defaultSettings, emptyProgress, type Progress, type RevLogEntry } from "../store/store";

const DAY = 86_400_000;

let seq = 0;
const w = (word: string, zh: string, cefr = 2): WordRef => ({
  id: `i${++seq}`,
  word,
  zh,
  ipa: "",
  cefr,
  topic: 0,
  media: MEDIA.img,
  order: seq,
});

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
  last: Date.now() - DAY,
  seen: Date.now() - 2 * DAY,
  ...over,
});

const atlasOf = (words: WordRef[]) =>
  ({
    words,
    count: words.length,
    byId: new Map(words.map((x) => [x.id, x])),
    byWord: new Map(words.map((x) => [x.word.toLowerCase(), x])),
    cefr: ["A1", "A2", "B1", "B2", "C1", "C2"],
  }) as unknown as Atlas;

const log = (kind: RevLogEntry["k"], ms: number, at: number, g: RevLogEntry["g"] = Rating.Good): RevLogEntry => ({ id: "x", g, at, k: kind, ms });

test("stability buckets split a word list the way a learner thinks about it", () => {
  const buckets = stabilityBuckets({
    a: card({ s: 3 }),
    b: card({ s: 10 }),
    c: card({ s: 40 }),
    d: card({ s: 120 }),
    e: card({ s: 200 }),
  });
  assert.deepEqual(buckets, { week: 1, month: 1, quarter: 1, long: 2 });
});

test("the retention curve falls monotonically and reports a 7-day headline", () => {
  const cards = { a: card({ s: 10, last: Date.now() - DAY }), b: card({ s: 30, last: Date.now() - DAY }) };
  const curve = retentionCurve(cards, Date.now());
  assert.deepEqual(curve.map((c) => c.day), [1, 3, 7, 14, 30]);
  for (let i = 1; i < curve.length; i++) assert.ok(curve[i].p <= curve[i - 1].p, "recall can only drop as time passes");
  const keep = curveHeadline(curve);
  assert.ok(keep > 0 && keep <= 1);
  assert.equal(keep, curve.find((c) => c.day === 7)!.p);
  assert.equal(retentionCurve({}, Date.now())[0].p, 0);
});

test("pace trend compares answer speed week over week", () => {
  const now = Date.now();
  const revlog = [
    log("meaning", 6000, now - 23 * DAY),
    log("meaning", 8000, now - 23 * DAY),
    log("meaning", 4000, now - 2 * DAY),
    log("meaning", 5000, now - 2 * DAY),
    log("spell", 15000, now - 2 * DAY),
  ];
  const weeks = paceTrend(revlog, now, 4);
  assert.equal(weeks.length, 4);
  assert.equal(weeks[3].label, "本周");
  assert.equal(weeks[3].pick, 4500, "median of this week's pick answers");
  assert.equal(weeks[3].write, 15000, "typed answers are tracked separately");
  assert.equal(weeks[0].pick, 7000, "three weeks ago");
});

test("busy window names the part of the day with the most answers", () => {
  const at = (h: number) => {
    const d = new Date();
    d.setHours(h, 30, 0, 0);
    return d.getTime();
  };
  const revlog = [log("meaning", 3000, at(21)), log("meaning", 3000, at(22), Rating.Again), log("meaning", 3000, at(9))];
  const busy = busyWindow(revlog);
  assert.ok(busy);
  assert.equal(busy!.label, "夜晚 18–24");
  assert.equal(busy!.n, 2);
  assert.equal(Math.round(busy!.accuracy * 100), 50);
  assert.equal(busyWindow([]), null);
});

test("leak words are the ones that already slipped twice, worst first", () => {
  const bad = card({ lapses: 5, s: 4 });
  const worse = card({ lapses: 7, s: 2 });
  const fine = card({ lapses: 1, s: 40 });
  const stable = card({ lapses: 6, s: 60 });
  const leaks = leakWords({ bad: bad, worse: worse, fine: fine, stable: stable }, Date.now());
  assert.deepEqual(leaks.map((l) => l.id), ["worse", "bad"]);
});

test("weekly sample spreads across bands and is stable for a seed", () => {
  const words = [
    ...Array.from({ length: 40 }, (_, i) => w(`a${i}`, `n. 甲${i}`, 1)),
    ...Array.from({ length: 6 }, (_, i) => w(`b${i}`, `n. 乙${i}`, 3)),
    ...Array.from({ length: 30 }, (_, i) => w(`c${i}`, `n. 丙${i}`, 5)),
  ];
  const atlas = atlasOf(words);
  const p: Progress = { ...emptyProgress("t"), cards: Object.fromEntries(words.map((x) => [x.id, card()])) };
  const a = weeklySample(atlas, p, 12345, 20);
  const b = weeklySample(atlas, p, 12345, 20);
  assert.equal(a.length, 20);
  assert.deepEqual(a, b, "same seed, same paper");
  assert.equal(new Set(a).size, 20, "no word twice");
  const bands = new Set(a.map((id) => atlas.byId.get(id)!.cefr));
  assert.ok(bands.size >= 3, "every band the learner touched gets a few questions");
});

test("weekly options are four distinct glosses with the answer among them", () => {
  const words = [
    w("alpha", "n. 甲"),
    w("beta", "n. 乙"),
    w("gamma", "n. 丙"),
    w("delta", "n. 丁"),
    w("epsilon", "n. 戊"),
  ];
  const atlas = atlasOf(words);
  const opts = sampleOptions(atlas, words[0], 7);
  assert.equal(opts.length, 4);
  assert.equal(new Set(opts).size, 4);
  assert.ok(opts.includes(words[0].zh));
  assert.deepEqual(sampleOptions(atlas, words[0], 7), opts, "deterministic");
});

test("exam plan turns a date into a daily quota and a phase", () => {
  const words = [...Array.from({ length: 10 }, (_, i) => w(`x${i}`, `n. 甲${i}`, 1)), ...Array.from({ length: 30 }, (_, i) => w(`y${i}`, `n. 乙${i}`, 4))];
  const atlas = atlasOf(words);
  const now = Date.parse("2026-12-25T08:00:00+08:00");

  assert.equal(examPlan(atlas, emptyProgress("t"), defaultSettings, now), null, "no exam date, no plan");

  const p: Progress = { ...emptyProgress("t"), cards: Object.fromEntries(words.slice(0, 10).map((x) => [x.id, card()])) };
  const plan = examPlan(atlas, p, { ...defaultSettings, exam: { date: "2027-01-24", level: 2 } }, now)!;
  assert.equal(plan.daysLeft, 30);
  assert.equal(plan.targetWords, 10, "only A1/A2 bands count for a B1 target");
  assert.equal(plan.learned, 10);
  assert.equal(plan.remaining, 0);
  assert.equal(plan.phase, "review");
  assert.equal(plan.coverage, 1);

  const big = examPlan(atlas, emptyProgress("t"), { ...defaultSettings, exam: { date: "2027-01-24", level: 5 } }, now)!;
  assert.equal(big.targetWords, 40);
  assert.equal(big.remaining, 40);
  assert.ok(big.perDay >= 3 && big.perDay <= 60, "quota stays human");
  assert.equal(big.needed, 2, "the honest requirement is 40 words over 30 days");
  assert.equal(big.perDay, 3, "but the quota never drops below a workable 3 a day");
  assert.equal(big.phase, "learn");

  // A big dictionary with a short runway: the deadline asks for more than anyone
  // can memorise, so the quota caps and the honest reach admits the shortfall.
  const large = atlasOf(Array.from({ length: 7000 }, (_, i) => w(`z${i}`, `n. 字${i}`, 2)));
  const steep = examPlan(large, emptyProgress("t"), { ...defaultSettings, exam: { date: "2027-03-25", level: 5 } }, now)!;
  assert.ok(steep.needed > 60, "7000 words in 90 days is not achievable by rote");
  assert.equal(steep.perDay, 60, "so the quota caps at the human limit");
  assert.ok(steep.reach < 1, "and the honest reach tells the learner it falls short");
  assert.equal(Math.round(steep.reach * 100), 77, "60 a day for 90 days covers three quarters");

  const lastWeek = examPlan(atlas, p, { ...defaultSettings, exam: { date: "2026-12-28", level: 2 } }, now)!;
  assert.equal(lastWeek.daysLeft, 3);
  assert.equal(lastWeek.phase, "exam-week", "the final week is for revision, not new words");
});

test("tomorrow's load counts the cards due on the next calendar day", () => {
  const now = Date.parse("2026-12-25T20:00:00+08:00");
  const p: Progress = {
    ...emptyProgress("t"),
    cards: {
      today: card({ due: now - 1000 }),
      tomorrow: card({ due: Date.parse("2026-12-26T09:00:00+08:00") }),
      later: card({ due: Date.parse("2026-12-28T09:00:00+08:00") }),
    },
  };
  assert.equal(tomorrowLoad(p, now), 1);
});
