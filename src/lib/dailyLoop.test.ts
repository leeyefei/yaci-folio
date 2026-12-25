import assert from "node:assert/strict";
import { test } from "node:test";
import { BOOK_STAGE_KEYS, clearStage, currentLoop, LOOP_STAGE_KEYS, loopClearedCount, loopDone, loopStages, nextStage, stagesFor, startLoop } from "./dailyLoop";
import { dayKey, emptyProgress } from "../store/store";

test("登记今天的五关，跨天自动作废", () => {
  const today = startLoop(emptyProgress("t"), ["a", "b", "a"]);
  const loop = currentLoop(today);
  assert.ok(loop);
  assert.deepEqual(loop!.words, ["a", "b"]);
  assert.equal(loopClearedCount(loop), 0);
  assert.equal(nextStage(loop), "quiz");

  const stale = { ...today, loop: { ...loop!, day: "2000-01-01" } };
  assert.equal(currentLoop(stale), null);
  assert.equal(nextStage(currentLoop(stale)), null);
});

test("五关按顺序推进，全过才算完成", () => {
  let p = startLoop(emptyProgress("t"), ["a", "b", "c"]);
  for (const [i, k] of LOOP_STAGE_KEYS.entries()) {
    assert.equal(nextStage(currentLoop(p)), k);
    p = clearStage(p, k, 0.8);
    assert.equal(loopClearedCount(currentLoop(p)), i + 1);
  }
  assert.equal(loopDone(currentLoop(p)), true);
  assert.equal(nextStage(currentLoop(p)), null);
  assert.equal(currentLoop(p)!.day, dayKey());
});

test("重复记同一关只更新分数，不改完成时间", () => {
  let p = startLoop(emptyProgress("t"), ["a"]);
  p = clearStage(p, "quiz", 0.5);
  const at = currentLoop(p)!.cleared.quiz;
  p = clearStage(p, "quiz", 1);
  assert.equal(currentLoop(p)!.cleared.quiz, at);
  assert.equal(currentLoop(p)!.scores!.quiz, 1);
});

test("同一天再次登记会合并词表，不重置进度", () => {
  let p = startLoop(emptyProgress("t"), ["a"]);
  p = clearStage(p, "quiz", 1);
  p = startLoop(p, ["b", "a"]);
  assert.deepEqual(currentLoop(p)!.words, ["a", "b"]);
  assert.equal(loopClearedCount(currentLoop(p)), 1);
});

test("没有例句的课本词书只走三关", () => {
  const stages = stagesFor({ examples: 0 });
  assert.deepEqual(stages, BOOK_STAGE_KEYS);
  let p = startLoop(emptyProgress("t"), ["unit", "book"], stages);
  assert.deepEqual(loopStages(currentLoop(p)), ["quiz", "typing", "listen"]);
  for (const k of stages) {
    assert.equal(nextStage(currentLoop(p)), k);
    p = clearStage(p, k, 0.9);
  }
  assert.equal(loopDone(currentLoop(p)), true);
  assert.equal(nextStage(currentLoop(p)), null);
});

test("有例句的图鉴仍是五关，且不会被 listen 污染", () => {
  assert.equal(stagesFor({ examples: 29192 }).includes("listen"), false);
  const p = startLoop(emptyProgress("t"), ["library"]);
  assert.equal(loopStages(currentLoop(p)).length, 5);
});
