import { ArrowRight, Check, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { prefetch, useAtlas } from "../atlas/context";
import type { Entry } from "../atlas/types";
import { play, stopAudio } from "../lib/audio";
import { clearStage, currentLoop, loopClearedCount, loopDone, loopStages, nextStage, stageMeta } from "../lib/dailyLoop";
import { go } from "../lib/router";
import { cue } from "../lib/sound";
import { accepts } from "../lib/spelling";
import { gradeLoopItem } from "../store/session";
import { store, useStore, type LoopStage } from "../store/store";
import { Illustration } from "../ui/Illustration";
import { Speak } from "../ui/Speak";
import { ReadAloud, type ReadOutcome } from "../ui/ReadAloud";
import { TypingRound } from "../ui/TypingRound";


/** 今日闭环：测验 → 填空 → 打字 → 例句 → 听写，一关接一关自动推进。 */
export function Loop() {
  const atlas = useAtlas();
  const progress = useStore((s) => s.progress);
  const loop = currentLoop(progress);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState<{ stage: LoopStage; at: number } | null>(null);

  const ids = loop?.words.join(",") ?? "";
  useEffect(() => {
    if (!loop) return;
    let live = true;
    setLoading(true);
    prefetch(atlas, loop.words)
      .then((list) => {
        if (!live) return;
        setEntries(list.filter((e): e is Entry => !!e));
        setLoading(false);
      })
      .catch(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [atlas, ids]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => stopAudio(), []);

  const finishStage = (stage: LoopStage, score: number) => {
    store.progress((p) => clearStage(p, stage, score));
    if (store.get().settings.sfx) void cue("complete");
    setFlash({ stage, at: Date.now() });
    window.setTimeout(() => setFlash(null), 1100);
  };

  if (!loop) {
    return (
      <div className="page loop">
        <section className="panel loop-empty">
          <p className="eyebrow">今日闭环</p>
          <h1 className="display">先学，再过关。</h1>
          <p className="lede">
            今天的词还没开始，学完当天的词会自动进入
            {atlas.examples > 0 ? "五关" : "三关（测验 · 打字 · 听写）"}。
          </p>
          <button className="btn btn-primary btn-xl" onClick={() => go({ page: "today" })}>
            回今日 <ArrowRight size={18} />
          </button>
        </section>
      </div>
    );
  }

  if (loopDone(loop)) return <LoopDone />;
  if (loading || !entries || !entries.length) {
    return (
      <div className="learn learn-loading">
        <span className="spinner" />
      </div>
    );
  }

  const stages = loopStages(loop);
  const stage = nextStage(loop) ?? stages[0] ?? "quiz";
  const index = stages.indexOf(stage);

  return (
    <div className={`page loop loop-mode-${stage}`}>
      <header className="loop-top">
        <button className="btn btn-ghost" onClick={() => go({ page: "today" })}>
          稍后再来
        </button>
        <ol className="loop-steps" aria-label={`今日${stages.length}关`}>
          {stages.map((k, i) => {
            const s = stageMeta(k);
            return (
              <li
                key={k}
                className={`${loop.cleared[k] ? "is-done" : ""} ${i === index ? "is-now" : ""}`}
                title={`${s.name}：${s.desc}`}
              >
                <span>{i + 1}</span>
                <b>{s.name}</b>
                {loop.cleared[k] && <Check className="tick" size={12} aria-hidden="true" />}
              </li>
            );
          })}
        </ol>
        <span className="loop-count">
          {loopClearedCount(loop)}/{stages.length}
        </span>
      </header>

      {flash && (
        <div className="loop-flash" role="status">
          <span>过关</span>
          <b>{stageMeta(flash.stage).name}</b>
        </div>
      )}

      {stage === "quiz" && <QuizStage entries={entries} wordCount={loop.words.length} onDone={(sc) => finishStage("quiz", sc)} />}
      {stage === "cloze" && <ClozeStage entries={entries} onDone={(sc) => finishStage("cloze", sc)} />}
      {(stage === "typing" || stage === "sentence" || stage === "dictation" || stage === "listen") && (
        <TypingRound
          key={stage}
          mode={stage === "typing" ? "word" : (stage as "sentence" | "dictation" | "listen")}
          entries={entries}
          onExit={() => go({ page: "today" })}
          onFinish={(r) => finishStage(stage, r.accuracy)}
          bare
          hideTarget={stage === "typing"}
        />
      )}
    </div>
  );
}

/* ---------------- 第一关：看词选义 ---------------- */

function QuizStage({ entries, wordCount, onDone }: { entries: Entry[]; wordCount: number; onDone: (score: number) => void }) {
  const atlas = useAtlas();
  const settings = useStore((s) => s.settings);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [, setRight] = useState(0);
  /** pick：先认词义；read：再把每个词读一遍，系统打分 */
  const [phase, setPhase] = useState<"pick" | "read">("pick");
  const [readAt, setReadAt] = useState(0);
  const [readScores, setReadScores] = useState<Array<number | null>>([]);
  const rightRef = useRef(0);
  const lock = useRef(false);
  const timer = useRef<number | null>(null);
  const shownAt = useRef(Date.now());
  const e = entries[i];
  const options = useMemo(() => meaningOptions(atlas, e, i), [atlas, e.id, i]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    shownAt.current = Date.now();
    setPicked(null);
    lock.current = false;
    if (settings.autoplay) void play(atlas.audio(e, settings.accent), e.w, settings.accent);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => stopAudio(), []);
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  const choose = (id: string) => {
    if (lock.current) return;
    lock.current = true;
    const correct = id === e.id;
    setPicked(id);
    if (correct) {
      setRight((r) => r + 1);
      rightRef.current += 1;
    }
    if (settings.sfx) void cue(correct ? "correct" : "wrong");
    const ms = Date.now() - shownAt.current;
    gradeLoopItem(atlas, e.id, "meaning", correct, correct ? "" : id, ms);
    timer.current = window.setTimeout(
      () => {
        if (i + 1 >= entries.length) {
          setReadAt(0);
          setReadScores([]);
          setPhase("read");
        } else setI((prev) => prev + 1);
      },
      correct ? 620 : 1200,
    );
  };

  /** 朗读完一个词：写进记忆曲线，攒分；最后一个读完就交卷。 */
  const readDone = (out: ReadOutcome) => {
    const word = entries[readAt];
    if (word && out.score !== null)
      gradeLoopItem(atlas, word.id, "speak", out.held, out.heard, 0);
    const next = [...readScores, out.score];
    setReadScores(next);
    if (readAt + 1 >= entries.length) {
      const measured = next.filter((x): x is number => typeof x === "number" && x > 0);
      const read = measured.length ? measured.reduce((a, b) => a + b, 0) / measured.length / 100 : 0;
      const pick = entries.length ? rightRef.current / entries.length : 0;
      onDone(measured.length ? (pick + read) / 2 : pick);
    } else setReadAt((n) => n + 1);
  };

  if (phase === "read") {
    const word = entries[readAt];
    if (!word) return null;
    return (
      <ReadAloud
        key={word.id}
        entry={word}
        url={atlas.audio(word, settings.accent)}
        accent={settings.accent}
        index={readAt}
        total={entries.length}
        onDone={readDone}
      />
    );
  }

  return (
    <section className="loop-stage">
      <p className="eyebrow">
        第 1 关 · 测验 · 第 {i + 1}/{entries.length} 个
      </p>
      <div className="loop-quiz">
        <div className="loop-quiz-art">
          <Illustration src={atlas.img(e)} word={e.w} zh={e.senses[0]?.zh ?? ""} topic={0} eager />
        </div>
        <div className="loop-quiz-body">
          <div className="loop-word">
            <h1 className="display">{e.w}</h1>
            <Speak url={atlas.audio(e, settings.accent)} text={e.w} accent={settings.accent} size="md" />
            <span className="loop-phon" lang="en">
              {settings.accent === "us" ? e.us : e.uk}
            </span>
          </div>
          <div className="loop-options" role="listbox" aria-label="选择释义">
            {options.map((id) => {
              const ref = atlas.byId.get(id);
              if (!ref) return null;
              const state = picked ? (id === e.id ? "is-right" : id === picked ? "is-wrong" : "is-dim") : "";
              return (
                <button key={id} className={`loop-option ${state}`} onClick={() => choose(id)} disabled={!!picked}>
                  <span lang="zh">{ref.zh}</span>
                </button>
              );
            })}
          </div>
          <p className="muted loop-hint">今天还有 {wordCount} 个词要过五关，认准了就点。</p>
        </div>
      </div>
    </section>
  );
}

/* ---------------- 第二关：语境填空 ---------------- */

function ClozeStage({ entries, onDone }: { entries: Entry[]; onDone: (score: number) => void }) {
  const atlas = useAtlas();
  const settings = useStore((s) => s.settings);
  const [i, setI] = useState(0);
  const [value, setValue] = useState("");
  const [result, setResult] = useState<"none" | "right" | "wrong">("none");
  const [right, setRight] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<number | null>(null);
  const shownAt = useRef(Date.now());
  const e = entries[i];
  const { blanked, zh, noBlank } = useMemo(() => clozeOf(e), [e.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = () => {
    if (i + 1 >= entries.length) onDone(entries.length ? right / entries.length : 0);
    else setI((p) => p + 1);
  };

  useEffect(() => {
    setValue("");
    setResult("none");
    shownAt.current = Date.now();
    input.current?.focus();
    if (settings.autoplay) void play(atlas.audio(e, settings.accent), e.w, settings.accent);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => stopAudio(), []);
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  const check = () => {
    if (result !== "none" || !value.trim()) return;
    const correct = accepts(value.trim(), e.w);
    setResult(correct ? "right" : "wrong");
    if (correct) setRight((r) => r + 1);
    if (settings.sfx) void cue(correct ? "correct" : "wrong");
    const ms = Date.now() - shownAt.current;
    gradeLoopItem(atlas, e.id, "spell", correct, value.trim(), ms);
    timer.current = window.setTimeout(next, correct ? 620 : 1600);
  };

  return (
    <section className="loop-stage">
      <p className="eyebrow">
        第 2 关 · 填空 · 第 {i + 1}/{entries.length} 个
      </p>
      <div className="loop-cloze">
        <p className="loop-cloze-sentence" lang="en">
          {blanked.split("______").map((part, k, arr) => (
            <span key={k}>
              {part}
              {k < arr.length - 1 && <b className={`loop-blank ${result === "right" ? "is-right" : result === "wrong" ? "is-wrong" : ""}`}>{result === "wrong" ? e.w : result === "right" ? e.w : "______"}</b>}
            </span>
          ))}
        </p>
        {noBlank && (
          <p className="loop-cloze-prompt" lang="zh">
            写出这个词：<b>{zh}</b>
          </p>
        )}
        <p className="muted">{zh && !noBlank ? zh : ""}</p>
        <div className="loop-cloze-input">
          <input
            ref={input}
            value={value}
            onChange={(ev) => setValue(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === "Enter") {
                ev.preventDefault();
                result === "none" ? check() : next();
              }
            }}
            placeholder={`${e.w[0]}…（${Array.from(e.w).length} 个字母）`}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            aria-label="填入缺失的单词"
          />
          {result === "none" ? (
            <button className="btn btn-primary" onClick={check} disabled={!value.trim()}>
              确认 <Check size={16} />
            </button>
          ) : (
            <button className="btn btn-ghost" onClick={next}>
              下一个 <ArrowRight size={16} />
            </button>
          )}
        </div>
        {result === "wrong" && (
          <p className="loop-cloze-fix">
            正确拼写是 <b lang="en">{e.w}</b>
            <Speak url={atlas.audio(e, settings.accent)} text={e.w} accent={settings.accent} size="sm" />
          </p>
        )}
      </div>
    </section>
  );
}

/* ---------------- 五关全过 ---------------- */

function LoopDone() {
  const progress = useStore((s) => s.progress);
  const loop = currentLoop(progress);
  const words = loop ? loop.words : [];
  const stages = loopStages(loop);
  const five = stages.length >= 5;
  const replay = () => {
    store.progress((p) => (p.loop ? { ...p, loop: { ...p.loop, cleared: {}, scores: {} } } : p));
  };
  return (
    <div className="page loop loop-done">
      <section className="panel">
        <p className="eyebrow">今日闭环完成</p>
        <h1 className="display">{five ? "五关都过了，今天收工。" : "三关都过了，今天收工。"}</h1>
        <p className="lede">
          {five
            ? `认得出、填得进、打得对、念得顺、听得清——${words.length} 个词今天走过五种通道。`
            : `认得出、打得对、听得清——${words.length} 个词今天走过三种通道。（课本词书没有例句，所以没有填空和例句关。）`}
        </p>
        <ol className="loop-stamps">
          {stages.map((k) => {
            const s = stageMeta(k);
            return (
              <li key={k} className="is-sealed">
                <span className="loop-seal" aria-hidden="true">
                  雅
                </span>
                <b>{s.name}</b>
                <small>{s.desc}</small>
              </li>
            );
          })}
        </ol>
        <div className="summary-actions">
          <button className="btn btn-ghost" onClick={replay}>
            <RotateCcw size={17} /> 再过一遍
          </button>
          <button className="btn btn-primary btn-xl" onClick={() => go({ page: "today" })}>
            回今日 <ArrowRight size={18} />
          </button>
        </div>
      </section>
    </div>
  );
}

/** 从词表里挑三个同级、不同义的干扰释义。 */
function meaningOptions(atlas: ReturnType<typeof useAtlas>, e: Entry, salt: number): string[] {
  const ref = atlas.byId.get(e.id);
  const level = ref ? ref.cefr : 0;
  const target = new Set(e.senses.map((x) => x.zh));
  const seen = new Set<string>(target);
  const same: string[] = [];
  const other: string[] = [];
  const pool = atlas.words;
  const step = 37 + salt * 13;
  for (let k = 0; k < pool.length; k++) {
    const w = pool[((k * step) % pool.length + pool.length) % pool.length];
    if (w.id === e.id || seen.has(w.zh)) continue;
    seen.add(w.zh);
    (w.cefr === level ? same : other).push(w.id);
    if (same.length >= 3) break;
  }
  const picked = [...same, ...other].slice(0, 3);
  return [e.id, ...picked]
    .map((id, k) => [id, (id.charCodeAt(id.length - 1) * 31 + salt * 17 + k * 7) % 101] as const)
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => id);
}

/** 把例句里的目标词（含复数、时态等变形）挖成空格；找不到就退回释义提示。 */
function clozeOf(e: Entry): { sentence: string; blanked: string; zh: string; noBlank: boolean } {
  const root = e.w.replace(/(e|y)$/i, "");
  const stem = root.length >= 4 ? root : e.w;
  const re = new RegExp(`\\b${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\w*`, "i");
  const candidates = [e.ex[1], e.ex[0]].filter(Boolean) as { en: string; zh: string }[];
  for (const c of candidates) {
    if (re.test(c.en)) {
      return { sentence: c.en, blanked: c.en.replace(re, "______"), zh: c.zh, noBlank: false };
    }
  }
  const first = candidates[0];
  return { sentence: first?.en ?? "", blanked: first?.en ?? "", zh: e.senses[0]?.zh ?? "", noBlank: true };
}
