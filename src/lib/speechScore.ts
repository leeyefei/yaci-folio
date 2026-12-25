/**
 * 朗读打分：把语音识别的文本折成 0–100 分。
 *
 * 单词级识别本身有噪声（同音词、连读、口音），所以分数由两部分合成：
 * 字形接近度（识别到的拼写与正确拼写的字符距离）+ 音形接近度（两边折成
 * 一个粗糙的音形键再比）。字形负责"有没有多读少读字母"，音形负责"读得像不像"，
 * 这样 kn/ n、ph / f、-tion / -shn 这类差别不会被当成错。
 */

export const SPEAK_PASS = 60;
export const SPEAK_GOOD = 75;
export const SPEAK_EXCELLENT = 88;

export function normalizeSpeech(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z' ]+/g, " ")
    .replace(/['’]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/** 粗糙音形键：抹掉英文里"拼写不同但读音相同"的常见差别。 */
export function phoneticKey(text: string): string {
  let s = text.toLowerCase().replace(/[^a-z]/g, "");
  if (!s) return "";
  s = s
    .replace(/^(kn|gn|pn|wr|mb)/, (m) => m.slice(1))
    .replace(/^ps/, "s")
    .replace(/^x/, "z")
    .replace(/ough|augh/g, "o")
    .replace(/tion|sion|cean|cian/g, "shn")
    .replace(/ph/g, "f")
    .replace(/gh/g, "")
    .replace(/wh/g, "w")
    .replace(/ck|qu|q/g, "k")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/c/g, "k")
    .replace(/x/g, "ks")
    .replace(/z/g, "s")
    .replace(/dg(?=[eiy])/g, "j")
    .replace(/([aeiou])\1+/g, "$1")
    .replace(/([bcdfgjklmnprstvz])\1+/g, "$1")
    .replace(/e$/, "");
  return s;
}

function ratio(a: string, b: string): number {
  if (!a && !b) return 1;
  const long = Math.max(a.length, b.length);
  if (!long) return 1;
  return Math.max(0, 1 - levenshtein(a, b) / long);
}

export interface SpeakScore {
  /** 0–100 */
  score: number;
  /** 系统听到的、与目标词最接近的那一份文本 */
  heard: string;
  charSim: number;
  phoneSim: number;
}

/**
 * @param target 目标单词
 * @param transcripts 识别结果（可能多份候选、也可能是一整句）
 */
export function scorePronunciation(target: string, transcripts: string[]): SpeakScore {
  const want = normalizeSpeech(target).replace(/ /g, "");
  const wantKey = phoneticKey(want);
  let best: SpeakScore = { score: 0, heard: "", charSim: 0, phoneSim: 0 };

  for (const raw of transcripts) {
    const norm = normalizeSpeech(raw);
    if (!norm) continue;
    const tokens = norm.split(" ");
    const candidates = [norm.replace(/ /g, ""), ...tokens];
    for (const cand of candidates) {
      if (!cand) continue;
      const charSim = ratio(want, cand);
      const phoneSim = ratio(wantKey, phoneticKey(cand));
      const blended = 0.58 * charSim + 0.42 * phoneSim;
      // 长词容忍几个字母的口音偏差，但偏差超出配额就按比例扣，避免"laboratory"冒充"library"
      const allowance = Math.max(1, Math.floor(want.length * 0.34));
      const over = Math.max(0, levenshtein(want, cand) - allowance);
      const penalty = Math.max(0.25, 1 - 0.22 * over);
      const score = Math.round(Math.max(0, Math.min(1, blended)) * penalty * 100);
      if (score > best.score) best = { score, heard: cand === norm.replace(/ /g, "") ? norm : cand, charSim, phoneSim };
    }
  }

  // 完全读对：给满分，避免"the"这类短词被长度惩罚
  if (best.charSim === 1) best.score = 100;
  // 同音异拼（write / right、nite / night）：读音底子一致且长度接近，不该因拼写差被扣死
  if (best.heard && best.phoneSim >= 0.98 && Math.abs(want.length - best.heard.replace(/ /g, "").length) <= 2)
    best.score = Math.max(best.score, 90);
  return best;
}

export function speakVerdict(score: number): { label: string; tone: "pass" | "good" | "excellent" | "retry" } {
  if (score >= SPEAK_EXCELLENT) return { label: "很标准", tone: "excellent" };
  if (score >= SPEAK_GOOD) return { label: "读得清楚", tone: "good" };
  if (score >= SPEAK_PASS) return { label: "过了", tone: "pass" };
  return { label: "再读一遍", tone: "retry" };
}
