import type { SpellError } from "../store/store";
import { normalize } from "./text";

const letters = (s: string) => normalize(s).replace(/[^a-z]/g, "");

/** Is `short` obtainable by deleting characters from `long`? */
function isSubsequence(short: string, long: string) {
  let i = 0;
  for (let j = 0; j < long.length && i < short.length; j++) if (long[j] === short[i]) i++;
  return i === short.length;
}

const VOWEL = /[aeiou]/;

/**
 * Name the *kind* of spelling slip instead of just marking it wrong. One label per
 * answer is enough: it tells the learner whether to slow down (swaps, drops) or to
 * relearn the vowels and double letters, and the app can show the pattern later.
 */
export function classifySpelling(typed: string, target: string): SpellError | null {
  const a = letters(typed);
  const b = letters(target);
  if (!a || !b || a === b) return null;

  if (a.length === b.length) {
    const diffs: number[] = [];
    for (let i = 0; i < a.length && diffs.length <= 2; i++) if (a[i] !== b[i]) diffs.push(i);
    // Two neighbouring letters the wrong way round: "recieve" for "receive".
    if (diffs.length === 2 && diffs[1] === diffs[0] + 1 && a[diffs[0]] === b[diffs[1]] && a[diffs[1]] === b[diffs[0]])
      return "swapped";
    let onlyVowels = true;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === b[i]) continue;
      if (!(VOWEL.test(a[i]) && VOWEL.test(b[i]))) {
        onlyVowels = false;
        break;
      }
    }
    if (onlyVowels) return "vowel";
  }

  // A doubled consonant either collapsed ("acomodate", "ocasion") or was added
  // ("writting"): the only difference is a repeated letter, and that pattern is
  // worth naming precisely — it is a different habit from dropping a syllable.
  const onlyDuplicateDiff = (long: string, short: string) => {
    let i = 0;
    for (let j = 0; j < long.length; j++) {
      if (i < short.length && long[j] === short[i]) {
        i++;
        continue;
      }
      if (long[j] !== long[j + 1] && long[j] !== long[j - 1]) return false;
    }
    return i === short.length;
  };
  if (a.length > b.length ? onlyDuplicateDiff(a, b) : onlyDuplicateDiff(b, a)) return "doubled";

  if (a.length < b.length && isSubsequence(a, b)) return "dropped";
  if (a.length > b.length && isSubsequence(b, a)) return "added";
  return "other";
}

export const SPELL_ERROR_LABELS: Record<SpellError, string> = {
  dropped: "漏字母",
  added: "多字母",
  swapped: "字母颠倒",
  vowel: "元音写错",
  doubled: "双写辅音",
  other: "其他偏差",
};

export const SPELL_ERROR_TIPS: Record<SpellError, string> = {
  dropped: "念的时候按音节断开，边念边写，别让中间的弱读音节溜掉。",
  added: "写完后回读一遍，特别注意词尾有没有多加一个字母。",
  swapped: "ie / ei、ou / uo 这类组合最容易颠倒，记住「i 在 e 前，除非在 c 后」。",
  vowel: "拼写错误多半在元音：先记读音，再对照音标确认是 a/e/i/o/u 哪一个。",
  doubled: "重读闭音节要双写末尾辅音（begin→beginning），把重音位置一起记。",
  other: "先照着音标逐段拆开写一遍，再用拼写题连续复习三天。",
};
