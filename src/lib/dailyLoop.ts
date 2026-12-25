import type { DailyLoop, LoopStage, Progress } from "../store/store";
import { dayKey } from "../store/store";

/**
 * 今日闭环：学完当天的词，还必须依次过五关。
 * 每一关都只跑“今天遇到的词”，过关即完成，不追求满分，只求每一种通道都被走一遍——
 * 认得中文、看得懂语境、能敲出来、能跟着念、能盲听写。
 */
export const LOOP_STAGES: { k: LoopStage; name: string; desc: string; icon: string }[] = [
  { k: "quiz", name: "测验", desc: "看词选义，再亲自读一遍，系统打分", icon: "◎" },
  { k: "cloze", name: "填空", desc: "在雅思语境句里把词填回去", icon: "▤" },
  { k: "typing", name: "打字", desc: "看图写词，把手也练熟", icon: "⌨" },
  { k: "sentence", name: "例句", desc: "照着例句打一遍，记用法", icon: "✎" },
  { k: "dictation", name: "听写", desc: "只听声音，把整句写下来", icon: "♪" },
];

export const LOOP_STAGE_KEYS: LoopStage[] = LOOP_STAGES.map((s) => s.k);

/** 课本词书专用的「听写单词」关，不在五关里。 */
const LISTEN_STAGE = { k: "listen" as LoopStage, name: "听写", desc: "只听发音，把这个词写出来", icon: "♪" };

const STAGE_META = [...LOOP_STAGES, LISTEN_STAGE];

/**
 * 课本词书没有例句（小学/初中/高中人教版），第 2、4、5 关无从谈起，
 * 于是只保留「测验 → 打字 → 听写单词」三关：认得、打得对、听得清。
 */
export const BOOK_STAGE_KEYS: LoopStage[] = ["quiz", "typing", "listen"];

/** 某本词书该用哪套关卡：能加载出例句就是五关，否则三关。 */
export function stagesFor(book: { examples: number } | null | undefined): LoopStage[] {
  return book && book.examples > 0 ? LOOP_STAGE_KEYS : BOOK_STAGE_KEYS;
}

const ALL_STAGE_KEYS: LoopStage[] = [...LOOP_STAGE_KEYS, "listen"];

/** 这一轮闭环实际的关卡表（老进度没有 stages 字段就是五关）。 */
export function loopStages(loop: DailyLoop | null): LoopStage[] {
  const custom = loop?.stages?.filter((k) => ALL_STAGE_KEYS.includes(k)) ?? [];
  return custom.length >= 2 ? custom : LOOP_STAGE_KEYS;
}

/** 关卡的名称与说明；listen 与 dictation 都叫「听写」，说明不同。 */
export function stageMeta(k: LoopStage) {
  return STAGE_META.find((s) => s.k === k) ?? LOOP_STAGES[0];
}

/** 今天要过五关的词；跨天视为过期。 */
export function currentLoop(p: Progress): DailyLoop | null {
  const loop = p.loop;
  if (!loop || loop.day !== dayKey()) return null;
  if (!loop.words.length) return null;
  return loop;
}

export function loopClearedCount(loop: DailyLoop | null) {
  if (!loop) return 0;
  return loopStages(loop).filter((k) => !!loop.cleared[k]).length;
}

export function loopDone(loop: DailyLoop | null) {
  return loopClearedCount(loop) === loopStages(loop).length;
}

export function nextStage(loop: DailyLoop | null): LoopStage | null {
  if (!loop) return null;
  return loopStages(loop).find((k) => !loop.cleared[k]) ?? null;
}

/** 为今天登记（或补齐）闭环；已有则沿用词表。 */
export function startLoop(p: Progress, words: string[], stages?: LoopStage[]): Progress {
  const day = dayKey();
  const keep = p.loop && p.loop.day === day ? p.loop : null;
  const ids = [...new Set(words)].filter(Boolean).slice(0, 60);
  if (keep) {
    const merged = [...new Set([...keep.words, ...ids])].slice(0, 60);
    return { ...p, loop: { ...keep, words: merged } };
  }
  const plan = stages?.length ? stages : undefined;
  return { ...p, loop: { day, words: ids, cleared: {}, scores: {}, ...(plan ? { stages: plan } : {}) } };
}

/** 记一关通过。重复调用只更新分数，不重置完成时间。 */
export function clearStage(p: Progress, stage: LoopStage, score?: number): Progress {
  const loop = currentLoop(p);
  if (!loop) return p;
  const next: DailyLoop = {
    ...loop,
    cleared: { ...loop.cleared, [stage]: loop.cleared[stage] ?? Date.now() },
    scores: { ...loop.scores, ...(typeof score === "number" ? { [stage]: Math.max(0, Math.min(1, score)) } : {}) },
  };
  return { ...p, loop: next };
}
