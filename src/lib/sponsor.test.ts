import assert from "node:assert/strict";
import { test } from "node:test";
import { EVERY, noteRound, roundsDone } from "./sponsor";

/** Minimal localStorage so the module can be exercised outside the browser. */
function fakeStorage() {
  const box = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => box.get(k) ?? null,
    setItem: (k: string, v: string) => void box.set(k, v),
    removeItem: (k: string) => void box.delete(k),
    clear: () => box.clear(),
    key: (i: number) => [...box.keys()][i] ?? null,
    get length() {
      return box.size;
    },
  } as Storage;
}

test("prompts on exactly every seventh finished round", () => {
  fakeStorage();
  const shown: number[] = [];
  for (let i = 1; i <= 21; i++) if (noteRound(`s${i}`)) shown.push(i);
  assert.deepEqual(shown, [7, 14, 21]);
  assert.equal(roundsDone(), 21);
});

test("a remount of the same round never counts twice", () => {
  fakeStorage();
  for (let i = 1; i <= 6; i++) noteRound(`s${i}`);
  assert.equal(noteRound("s7"), true);
  assert.equal(noteRound("s7"), false);
  assert.equal(noteRound("s7"), false);
  assert.equal(roundsDone(), 7);
});

test("each threshold prompts only once, even if rounds continue", () => {
  fakeStorage();
  for (let i = 1; i <= 13; i++) noteRound(`s${i}`);
  // 14 arrives through a stale tab that already counted 13: still just one prompt at 14.
  assert.equal(noteRound("s14"), true);
  assert.equal(noteRound("s15"), false);
  assert.equal(roundsDone(), 15);
});

test("survives a hostile storage value", () => {
  fakeStorage();
  localStorage.setItem("yaci-folio:sponsor", "{not json");
  assert.equal(roundsDone(), 0);
  assert.equal(noteRound("x"), false);
  assert.equal(roundsDone(), 1);
  assert.equal(EVERY, 7);
});
