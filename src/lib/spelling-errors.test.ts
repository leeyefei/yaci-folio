import assert from "node:assert/strict";
import { test } from "node:test";
import { classifySpelling } from "./spelling-errors";

test("classifySpelling names an adjacent transposition", () => {
  assert.equal(classifySpelling("recieve", "receive"), "swapped");
  assert.equal(classifySpelling("thursady", "thursday"), "swapped");
});

test("classifySpelling names dropped and added letters", () => {
  assert.equal(classifySpelling("enviroment", "environment"), "dropped");
  assert.equal(classifySpelling("neccessary", "necessary"), "doubled", "an extra double is still a double slip");
});

test("classifySpelling separates vowel slips from consonant slips", () => {
  assert.equal(classifySpelling("seperate", "separate"), "vowel");
  assert.equal(classifySpelling("acomodate", "accommodate"), "doubled", "both doubles collapsed");
  assert.equal(classifySpelling("writting", "writing"), "doubled");
});

test("classifySpelling ignores case, spaces and punctuation, and stays silent on success", () => {
  assert.equal(classifySpelling("  Thursday. ", "thursday"), null);
  assert.equal(classifySpelling("day off", "Day Off"), null);
  assert.equal(classifySpelling("", "thursday"), null, "an empty answer says nothing about the error");
});

test("classifySpelling falls back to 'other' when the slip does not fit a pattern", () => {
  assert.equal(classifySpelling("xyzzy", "thursday"), "other");
  assert.equal(classifySpelling("cat", "dog"), "other");
});
