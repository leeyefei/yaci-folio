import assert from "node:assert/strict";
import { test } from "node:test";
import { levenshtein, normalizeSpeech, phoneticKey, scorePronunciation, speakVerdict, SPEAK_PASS } from "./speechScore";

test("音形键抹平拼写差异", () => {
  assert.equal(phoneticKey("night"), phoneticKey("nite"));
  assert.equal(phoneticKey("phone"), phoneticKey("fone"));
  assert.equal(phoneticKey("station"), phoneticKey("stashn"));
  assert.notEqual(phoneticKey("cat"), phoneticKey("cut"));
});

test("识别文本归一化", () => {
  assert.equal(normalizeSpeech("  Library.  "), "library");
  assert.equal(normalizeSpeech("I said: “library!”"), "i said library");
});

test("编辑距离", () => {
  assert.equal(levenshtein("library", "library"), 0);
  assert.equal(levenshtein("library", "librery"), 1);
  assert.equal(levenshtein("", "abc"), 3);
});

test("读对给满分，读错明显掉分", () => {
  const right = scorePronunciation("library", ["library"]);
  assert.equal(right.score, 100);
  const wrong = scorePronunciation("library", ["laboratory"]);
  assert.ok(wrong.score < SPEAK_PASS, `score=${wrong.score}`);
});

test("整句里夹着目标词也能认出", () => {
  const s = scorePronunciation("library", ["I borrowed three books from the library"]);
  assert.equal(s.score, 100);
  assert.equal(s.heard, "library");
});

test("同音异拼按音判，不算错", () => {
  const s = scorePronunciation("night", ["nite"]);
  assert.ok(s.score >= 70, `score=${s.score}`);
});

test("轻微口音容错", () => {
  const s = scorePronunciation("environment", ["environmen"]);
  assert.ok(s.score >= SPEAK_PASS, `score=${s.score}`);
});

test("空识别得零分", () => {
  assert.equal(scorePronunciation("library", []).score, 0);
  assert.equal(scorePronunciation("library", ["", "   "]).score, 0);
});

test("评级文案", () => {
  assert.equal(speakVerdict(100).tone, "excellent");
  assert.equal(speakVerdict(80).tone, "good");
  assert.equal(speakVerdict(62).tone, "pass");
  assert.equal(speakVerdict(30).tone, "retry");
});
