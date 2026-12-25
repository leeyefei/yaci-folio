import assert from "node:assert/strict";
import { test } from "node:test";
import type { Atlas, Entry, WordRef } from "../atlas/types";
import { MEDIA } from "../atlas/types";
import { buildExtended } from "./extended";

function makeAtlas(words: WordRef[]): Atlas {
  return {
    id: "test-atlas",
    name: "Test Atlas",
    kind: "open",
    count: words.length,
    examples: 0,
    illustrated: words.length,
    topics: [["daily", "生活"]],
    cefr: ["A1", "A2", "B1", "B2", "C1", "C2"],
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

const ref = (id: string, word: string, zh: string, cefr = 2, order = 0): WordRef => ({
  id,
  word,
  zh,
  ipa: "/x/",
  cefr,
  topic: 0,
  media: MEDIA.img,
  order,
});

function makeEntry(partial: Partial<Entry> & Pick<Entry, "w">): Entry {
  return {
    uk: "",
    us: "",
    senses: [{ pos: "n.", zh: "测试词", en: "" }],
    ex: [],
    col: [],
    fam: [],
    syn: [],
    ant: [],
    tip: "",
    cefr: "B1",
    topic: "daily",
    m: MEDIA.img,
    ...partial,
    w: partial.w,
    id: partial.w.toLowerCase(),
  };
}

const ATLAS = makeAtlas([
  ref("start", "start", "v. 开始", 2, 0),
  ref("begin", "begin", "v. 开始；着手", 2, 1),
  ref("tea", "tea", "n. 茶", 3, 2),
  ref("studio", "studio", "n. 演播室", 4, 3),
  ref("wall", "wall", "n. 墙", 3, 4),
  ref("import", "import", "v. 进口", 1, 5),
]);

test("synonym question offers the synonym plus three unrelated words", () => {
  const entry = makeEntry({ w: "start", senses: [{ pos: "v.", zh: "开始", en: "" }], syn: ["begin"] });
  const q = buildExtended(ATLAS, entry, "seed-syn");
  assert.ok(q, "a word with an in-library synonym must produce a question");
  assert.equal(q.variant, "synonym");
  assert.equal(q.prompt, "start");
  assert.equal(q.options.length, 4);
  assert.equal(new Set(q.options.map((o) => o.toLowerCase())).size, 4);
  assert.ok(q.options.some((o) => o.toLowerCase() === q.sol.toLowerCase()));
  assert.equal(q.sol, "begin");
  // A word whose Chinese gloss overlaps the headword is a near-synonym, not a distractor.
  assert.ok(!q.options.includes("开始"));
});

test("synonym questions are deterministic for a seed and vary across seeds", () => {
  const entry = makeEntry({ w: "start", syn: ["begin"] });
  const a = buildExtended(ATLAS, entry, "stable");
  const b = buildExtended(ATLAS, entry, "stable");
  assert.deepEqual(a, b);
  const seeds = new Set<string>();
  for (let i = 0; i < 12; i++) seeds.add(JSON.stringify(buildExtended(ATLAS, entry, `s${i}`)?.options));
  assert.ok(seeds.size > 1, "different seeds should not always show the same order");
});

test("collocation question keeps every option a real phrase of the word", () => {
  const entry = makeEntry({
    w: "library",
    col: ["library card｜借书证", "public library｜公共图书馆", "digital library｜数字图书馆", "library resources｜图书馆资源"],
  });
  const q = buildExtended(ATLAS, entry, "col-seed");
  assert.ok(q);
  assert.equal(q.variant, "collocation");
  assert.equal(q.options.length, 4);
  const phrases = entry.col.map((c) => c.split("｜")[0]);
  for (const option of q.options) assert.ok(phrases.includes(option), `${option} should be a real collocation`);
  assert.ok(q.options.includes(q.sol));
  assert.ok(q.prompt && !q.prompt.includes("｜"));
});

test("without synonyms or four collocations it degrades to the gloss question", () => {
  const entry = makeEntry({ w: "wall", senses: [{ pos: "n.", zh: "墙", en: "" }], col: ["wall clock｜挂钟", "brick wall｜砖墙"], syn: [] });
  const q = buildExtended(ATLAS, entry, "none");
  assert.ok(q, "a stable word must still get a usable question");
  assert.equal(q!.variant, "gloss");
  assert.equal(q!.sol, "wall");
  assert.equal(q!.options.length, 4);
});

test("a synonym missing from the library never becomes an option", () => {
  const entry = makeEntry({ w: "start", senses: [{ pos: "v.", zh: "开始", en: "" }], syn: ["commence"] });
  // "commence" is not in this atlas, so the synonym branch must decline and the
  // gloss question takes over — with "commence" nowhere in the options.
  const q = buildExtended(ATLAS, entry, "missing");
  assert.ok(q);
  assert.equal(q!.variant, "gloss");
  assert.ok(!q!.options.includes("commence"));
});

test("buildExtended never leaves an extend step empty", () => {
  const atlas = makeAtlas([
    ref("lucid", "lucid", "adj. 清晰的", 3, 0),
    ref("clear", "clear", "adj. 明白的", 3, 1),
    ref("vivid", "vivid", "adj. 生动的", 3, 2),
    ref("vague", "vague", "adj. 模糊的", 3, 3),
  ]);
  // No in-library syn, and only two collocations: both branches decline, so the
  // gloss fallback has to answer instead of a blank screen.
  const entry = makeEntry({
    w: "lucid",
    senses: [{ pos: "adj.", zh: "清晰的", en: "" }],
    col: ["lucid dream｜清醒梦", "lucid prose｜清晰的文笔"],
  });
  const q = buildExtended(atlas, entry, "seed-gloss");
  assert.ok(q, "expected a quiz");
  assert.equal(q!.variant, "gloss");
  assert.equal(q!.sol, "lucid");
  assert.equal(q!.prompt, "清晰的");
  assert.equal(q!.options.length, 4);
  for (const o of q!.options) assert.ok(atlas.byWord.has(o.toLowerCase()), `${o} must be a real word`);
});
