import assert from "node:assert/strict";
import { test } from "node:test";
import type { Atlas, WordRef } from "../atlas/types";
import { MEDIA } from "../atlas/types";
import {
  CEFR_CODES,
  MAX_ROUNDS,
  OPTIONS_PER_ITEM,
  PLACEMENT_MAX_ITEMS,
  PRODUCE_ITEMS,
  ROUND_SIZE,
  createPlacement,
  matchesHeadword,
  placementQuestion,
  recordPlacement,
  summarizePlacement,
  type PlacementQuestion,
  type PlacementState,
} from "./placement";

function makeAtlas(words: WordRef[]): Atlas {
  return {
    id: "test-atlas",
    name: "Test Atlas",
    kind: "open",
    count: words.length,
    examples: 0,
    illustrated: words.filter((w) => (w.media & MEDIA.img) !== 0).length,
    topics: [
      ["nature", "自然"],
      ["city", "城市"],
      ["science", "科学"],
      ["arts", "艺术"],
    ],
    cefr: [...CEFR_CODES],
    words,
    byId: new Map(words.map((w) => [w.id, w])),
    byWord: new Map(words.map((w) => [w.word.toLowerCase(), w])),
    entry: async () => {
      throw new Error("not implemented");
    },
    peek: () => undefined,
    img: () => null,
    audio: () => null,
  };
}

/** Eight clean illustrated words per band, all unique headwords and glosses. */
function makeAtlas6(): Atlas {
  const words: WordRef[] = [];
  let order = 0;
  for (let cefr = 0; cefr < 6; cefr++) {
    for (let i = 0; i < 8; i++) {
      words.push({
        id: `c${cefr}_${i}`,
        word: `w${cefr}x${i}ord`,
        zh: `n. 释义${cefr}-${i}`,
        ipa: `/w${cefr}${i}/`,
        cefr,
        topic: i % 4,
        media: MEDIA.img | MEDIA.uk,
        order: order++,
      });
    }
  }
  return makeAtlas(words);
}

/** Play the whole test, deciding each answer from the question. */
function play(atlas: Atlas, decider: (q: PlacementQuestion, n: number) => boolean, seed = 20261225) {
  let state: PlacementState = createPlacement(seed);
  const questions: PlacementQuestion[] = [];
  for (let n = 0; n < PLACEMENT_MAX_ITEMS + 5 && state.stage !== "done"; n++) {
    const q = placementQuestion(atlas, state);
    assert.ok(q, "the test must keep producing questions until it is done");
    questions.push(q);
    state = recordPlacement(state, q, decider(q, n));
  }
  return { state, questions };
}

test("placement questions are deterministic per seed and vary across seeds", () => {
  const atlas = makeAtlas6();
  const a = play(atlas, () => true, 7).questions.map((q) => q.id);
  const b = play(atlas, () => true, 7).questions.map((q) => q.id);
  const c = play(atlas, () => true, 99).questions.map((q) => q.id);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});

test("recognition items offer four distinct glosses, exactly one of which is correct", () => {
  const atlas = makeAtlas6();
  let state = createPlacement(3);
  for (let i = 0; i < ROUND_SIZE; i++) {
    const q = placementQuestion(atlas, state);
    assert.ok(q?.options);
    assert.equal(q.options.length, OPTIONS_PER_ITEM);
    assert.equal(new Set(q.options).size, OPTIONS_PER_ITEM);
    assert.equal(q.options.filter((o) => o === q.zh).length, 1);
    // Distractors come from the same band when the band has enough words.
    for (const option of q.options) assert.match(option, new RegExp(`释义${q.cefr}-`));
    state = recordPlacement(state, q, true);
  }
});

test("answering every round correctly climbs B1 -> C2 and stops there", () => {
  const atlas = makeAtlas6();
  const { state, questions } = play(atlas, () => true);
  const recognition = questions.filter((q) => q.kind === "recognize");
  assert.deepEqual(
    recognition.map((q) => q.cefr),
    [2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5],
  );
  assert.equal(state.stage, "done");
  assert.equal(state.ceiling, 5);
  assert.equal(questions.filter((q) => q.kind === "produce").length, PRODUCE_ITEMS);
  assert.ok(questions.length <= PLACEMENT_MAX_ITEMS);
});

test("missing every round drops to A1 and converges immediately", () => {
  const atlas = makeAtlas6();
  const { state, questions } = play(atlas, () => false);
  const levels = questions.filter((q) => q.kind === "recognize").map((q) => q.cefr);
  assert.deepEqual(levels, [2, 2, 2, 1, 1, 1, 0, 0, 0]);
  assert.equal(state.stage, "done");
  assert.equal(state.ceiling, 0);
});

test("a pass then a miss converges on the passed band instead of oscillating", () => {
  const atlas = makeAtlas6();
  // Pass B1 (2 of 3), fail B2 (1 of 3): the staircase would revisit B1, so it stops at B1.
  const { state, questions } = play(atlas, (q, n) => {
    if (q.cefr === 2) return n % ROUND_SIZE !== 2;
    return n % ROUND_SIZE === 0;
  });
  const levels = questions.filter((q) => q.kind === "recognize").map((q) => q.cefr);
  assert.deepEqual(levels, [2, 2, 2, 3, 3, 3]);
  assert.equal(state.ceiling, 2);
  assert.equal(state.stage, "done");
});

test("the staircase never exceeds MAX_ROUNDS rounds of recognition", () => {
  const atlas = makeAtlas6();
  const { questions } = play(atlas, (_q, n) => n % 2 === 0);
  const rounds = questions.filter((q) => q.kind === "recognize").length / ROUND_SIZE;
  assert.ok(rounds <= MAX_ROUNDS, `got ${rounds} rounds`);
});

test("production probes run at the estimated band and end after PRODUCE_ITEMS", () => {
  const atlas = makeAtlas6();
  const { state, questions } = play(atlas, () => true);
  const produce = questions.filter((q) => q.kind === "produce");
  assert.equal(produce.length, PRODUCE_ITEMS);
  assert.ok(produce.every((q) => q.cefr === 5));
  assert.ok(produce.every((q) => q.options === undefined));
  assert.equal(state.asked.length, questions.length);
  assert.equal(new Set(state.asked).size, state.asked.length);
});

test("summarizePlacement keeps level, vocabulary and production in sync with performance", () => {
  const atlas = makeAtlas6();
  const strong = summarizePlacement(play(atlas, () => true).state, atlas.count);
  const weak = summarizePlacement(play(atlas, () => false).state, atlas.count);

  assert.equal(strong.cefrCode, "C2");
  assert.equal(strong.startCode, "C2");
  assert.ok(strong.estimatedVocab >= atlas.count);
  assert.equal(strong.production.correct, PRODUCE_ITEMS);
  assert.equal(strong.production.rate, 1);

  assert.equal(weak.cefrCode, "A1");
  assert.equal(weak.startCode, "A1");
  assert.ok(weak.estimatedVocab > 0 && weak.estimatedVocab <= 400);
  assert.equal(weak.production.rate, 0);

  assert.ok(weak.estimatedVocab < strong.estimatedVocab);
  assert.ok(weak.overallMastery < strong.overallMastery);
});

test("production can be weak while recognition is strong — the two are reported apart", () => {
  const atlas = makeAtlas6();
  const { state } = play(atlas, (q) => q.kind === "recognize");
  const result = summarizePlacement(state, atlas.count);
  assert.equal(result.cefrCode, "C2");
  assert.equal(result.production.asked, PRODUCE_ITEMS);
  assert.equal(result.production.correct, 0);
  assert.equal(result.production.rate, 0);
});

test("summarizePlacement smooths unmeasured bands instead of reading them as zero", () => {
  const atlas = makeAtlas6();
  const { state } = play(atlas, () => true);
  const result = summarizePlacement(state, 7298);
  // A1/A2 were never probed, yet they must not drag the estimate to zero.
  assert.equal(result.levels[0].count, 0);
  assert.equal(result.levels[0].mastery, 0, "raw band accuracy stays honest");
  assert.ok(result.estimatedVocab > 6800, `got ${result.estimatedVocab}`);
});

test("matchesHeadword ignores case, padding and punctuation but not spelling", () => {
  assert.ok(matchesHeadword("  Thursday ", "thursday"));
  assert.ok(matchesHeadword("thursday.", "Thursday"));
  assert.ok(matchesHeadword("day  off", "day off"));
  assert.ok(!matchesHeadword("thursdy", "thursday"));
  assert.ok(!matchesHeadword("", "thursday"));
});
