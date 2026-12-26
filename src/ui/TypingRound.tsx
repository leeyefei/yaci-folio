import { Delete, Eraser, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useAtlas } from "../atlas/context";
import type { Entry } from "../atlas/types";
import { play, stopAudio } from "../lib/audio";
import { diffSpelling } from "../lib/diff";
import { cue } from "../lib/sound";
import { accepts, acceptsSentence } from "../lib/spelling";
import { clean, correctCharacterCount, same, typingDelta, typingMetrics } from "../lib/typing";
import { store, useStore } from "../store/store";
import { AmbiencePicker } from "./Ambience";
import { Illustration } from "./Illustration";

export type TypingMode = "word" | "sentence" | "dictation" | "listen";

export interface TypingResult {
  wpm: number;
  accuracy: number;
  items: number;
  skipped: number;
}


export function TypingRound({
  mode,
  entries,
  onExit,
  onAgain,
  onFinish,
  bare,
  hideTarget,
}: {
  mode: TypingMode;
  entries: Entry[];
  onExit: () => void;
  onAgain?: () => void;
  onFinish?: (r: TypingResult) => void;
  /** 嵌进「今日五关」时藏掉自带的顶栏。 */
  bare?: boolean;
  /** 答案先遮住（看图写词时不该把词露出来）。 */
  hideTarget?: boolean;
}) {
  const atlas = useAtlas();
  const settings = useStore((s) => s.settings);
  const [i, setI] = useState(0);
  const [value, setValue] = useState("");
  // Running totals live in a ref so every keystroke is counted exactly once.
  const totalsRef = useRef({ typed: 0, correct: 0, accepted: 0, ms: 0 });
  const [totals, setTotals] = useState(totalsRef.current);
  const [done, setDone] = useState(false);
  const [revealed, setRevealed] = useState(false);
  /** 例句 / 听写：先把句子读给人听，读完才放开输入。 */
  const [reading, setReading] = useState(false);
  const readToken = useRef(0);
  const [note, setNote] = useState("");
  const started = useRef<number | null>(null);
  const itemRef = useRef({ typed: 0, correct: 0 });
  const skipped = useRef(0);
  const locked = useRef(false);
  const advancingRef = useRef(false);
  const advanceTimer = useRef<number | null>(null);
  const noteTimer = useRef<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const e = entries[i];
  /** listen 是"听发音写单词"，答案就是这个单词本身。 */
  const byWord = mode === "word" || mode === "listen";
  const target = byWord ? e.w : (e.ex[0]?.en ?? e.w);
  const fits = (typed: string) => (byWord ? accepts(typed, target) : acceptsSentence(typed, target));

  useEffect(() => {
    setValue("");
    setRevealed(false);
    started.current = null;
    itemRef.current = { typed: 0, correct: 0 };
    locked.current = false;
    advancingRef.current = false;
    input.current?.focus();
    // 例句和听写都是"先听、再写"：读完这一句才让打字，读完自动解锁
    const mine = ++readToken.current;
    if (mode === "word") {
      setReading(false);
      if (settings.autoplay) void play(atlas.audio(e, settings.accent), e.w, settings.accent);
    } else if (mode === "listen") {
      // 听写单词：先放发音，放完再打；最长等 8 秒，免得设备没声音时卡住
      setReading(true);
      const done = () => {
        if (mine !== readToken.current) return;
        setReading(false);
        requestAnimationFrame(() => input.current?.focus());
      };
      window.setTimeout(done, 8000);
      void play(atlas.audio(e, settings.accent), e.w, settings.accent).then(done, done);
    } else {
      setReading(true);
      const done = () => {
        if (mine !== readToken.current) return;
        setReading(false);
        requestAnimationFrame(() => input.current?.focus());
      };
      // 设备读不出声时也要能继续：最多等 15 秒就放开输入
      window.setTimeout(done, 15000);
      void play(atlas.audio(e, "ex"), e.ex[0].en, settings.accent).then(done, done);
    }
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopAudio(), []);
  useEffect(
    () => () => {
      if (noteTimer.current) window.clearTimeout(noteTimer.current);
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
    },
    [],
  );

  const say = (text: string) => {
    setNote(text);
    if (noteTimer.current) window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(""), 4000);
  };

  const onChange = (next: string) => {
    if (done || revealed || reading || locked.current || advancingRef.current) return;
    if (started.current === null && next) started.current = performance.now();
    const d = typingDelta(value, next, target);
    if (settings.sfx && d.total > 0) void cue("key");
    const t = totalsRef.current;
    totalsRef.current = { ...t, typed: t.typed + d.total, correct: t.correct + d.correct };
    itemRef.current = { typed: itemRef.current.typed + d.total, correct: itemRef.current.correct + d.correct };
    setTotals(totalsRef.current);
    setValue(next);
    if (fits(next)) finishItem(next);
  };

  const advance = () => {
    if (advancingRef.current) return;
    advancingRef.current = true;
    if (i + 1 >= entries.length) {
      setDone(true);
      const nt = totalsRef.current;
      const m = typingMetrics(nt.correct, nt.typed, nt.accepted, nt.ms);
      store.progress((p) => ({ ...p, typing: [...p.typing, { at: Date.now(), mode, items: entries.length, wpm: m.wpm, accuracy: m.accuracy }].slice(-500) }));
      onFinish?.({ wpm: m.wpm, accuracy: m.accuracy / 100, items: entries.length, skipped: skipped.current });
    } else {
      if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
      advanceTimer.current = window.setTimeout(() => {
        advanceTimer.current = null;
        setI((prev) => prev + 1);
      }, 260);
    }
  };

  const finishItem = (final: string) => {
    if (locked.current || advancingRef.current) return;
    locked.current = true;
    const ms = started.current ? performance.now() - started.current : 0;
    const exact = same(final.trimEnd(), target);
    // `liter` for `litre` is the right answer spelled the other way: the item is
    // correct even though the letters differ, so it earns its full length.
    const accepted = exact ? correctCharacterCount(final, target) : Array.from(clean(target)).length;
    if (!exact) say(`${final.trim()} 与 ${target} 是同一个词，两种拼写都算对。`);
    if (settings.sfx) void cue("correct");
    const t = totalsRef.current;
    const credit = exact ? 0 : Math.max(0, itemRef.current.typed - itemRef.current.correct);
    const nt = { ...t, correct: t.correct + credit, accepted: t.accepted + accepted, ms: t.ms + ms };
    totalsRef.current = nt;
    setTotals(nt);
    advance();
  };

  const reveal = () => {
    setRevealed(true);
    // Revealing must not cost the learner the field they were typing in: Android
    // closes the soft keyboard as soon as the focused input stops accepting text.
    requestAnimationFrame(() => input.current?.focus());
  };

  const skipItem = () => {
    if (locked.current || advancingRef.current) return;
    locked.current = true;
    skipped.current += 1;
    // A revealed item is an attempt the learner could not produce, so it has to
    // sit in the accuracy denominator: ten skips must not read as 100%.
    const missing = Math.max(0, Array.from(clean(target)).length - itemRef.current.typed);
    if (missing > 0) {
      const t = totalsRef.current;
      const nt = { ...t, typed: t.typed + missing };
      totalsRef.current = nt;
      setTotals(nt);
    }
    advance();
  };

  const replayAudio = () => {
    const mine = ++readToken.current;
    if (mode === "word") {
      void play(atlas.audio(e, settings.accent), e.w, settings.accent);
      return;
    }
    setReading(true);
    const done = () => {
      if (mine !== readToken.current) return;
      setReading(false);
      requestAnimationFrame(() => input.current?.focus());
    };
    if (mode === "listen") {
      void play(atlas.audio(e, settings.accent), e.w, settings.accent).then(done, done);
      return;
    }
    void play(atlas.audio(e, "ex"), e.ex[0]?.en ?? e.w, settings.accent).then(done, done);
  };

  /** 不想听、或者设备没声音：直接开始打。 */
  const skipReading = () => {
    readToken.current++;
    setReading(false);
    stopAudio();
    requestAnimationFrame(() => input.current?.focus());
  };

  const deleteLastWord = () => {
    if (done || revealed || locked.current || advancingRef.current || !value) return;
    const next = value.replace(/\s+$/, "").replace(/\S+$/, "");
    onChange(next);
    requestAnimationFrame(() => input.current?.focus());
  };

  const clearTyped = () => {
    if (done || revealed || locked.current || advancingRef.current || !value) return;
    onChange("");
    requestAnimationFrame(() => input.current?.focus());
  };

  const onKeyDown = (ev: KeyboardEvent<HTMLInputElement>) => {
    if (ev.key === "Tab" && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      ev.preventDefault();
      if (!done) replayAudio();
      return;
    }
    if (ev.key === "Escape") {
      if (!done && !revealed && value) {
        ev.preventDefault();
        clearTyped();
      }
      return;
    }
    if ((ev.ctrlKey || ev.altKey) && ev.key === "Backspace") {
      ev.preventDefault();
      deleteLastWord();
      return;
    }
    // Some Android IMEs report the action key only through keyCode.
    if (ev.key !== "Enter" && ev.keyCode !== 13) return;
    ev.preventDefault();
    if (reading || done || locked.current || advancingRef.current) return;
    if (revealed) skipItem();
    else if (fits(value)) finishItem(value);
    else reveal();
  };

  const m = typingMetrics(totals.correct, totals.typed, totals.accepted, totals.ms);
  const chars = Array.from(target);
  const typed = Array.from(value);

  if (done)
    return (
      <div className="page practice">
        <section className="panel typing-done">
          <p className="eyebrow">本轮完成</p>
          <h1 className="display">
            {m.wpm} <small>WPM</small>
          </h1>
          <p className="lede">
            准确率 {m.accuracy}% · {entries.length} 项
            {skipped.current > 0 ? ` · 跳过 ${skipped.current} 项` : ""}
          </p>
          <div className="summary-actions">
            <button className="btn btn-ghost" onClick={onExit}>
              返回
            </button>
            <button className="btn btn-primary btn-xl" onClick={onAgain} autoFocus>
              <RotateCcw size={18} /> 再来一轮
            </button>
          </div>
        </section>
      </div>
    );

  return (
    <div className="page practice typing">
      {!bare && (
        <header className="typing-top">
          <button className="btn btn-ghost" onClick={onExit}>
            结束
          </button>
          <AmbiencePicker />
          <div className="learn-progress">
            <span style={{ width: `${(i / entries.length) * 100}%` }} />
          </div>
          <span className="typing-meter">
            <b>{m.wpm}</b> WPM · <b>{m.accuracy}%</b>
          </span>
        </header>
      )}
      <section className="typing-stage" onClick={() => input.current?.focus()}>
        {mode === "word" && (
          <div className="typing-cue">
            <Illustration src={atlas.img(e)} word={e.w} zh={e.senses[0]?.zh ?? ""} topic={0} eager />
            <p>
              <span className="pos">{e.senses[0].pos}</span> {e.senses[0].zh}
            </p>
          </div>
        )}
        {mode === "listen" && (
          <p className="typing-zh">
            <span>♪ 只听发音，把这个词写出来</span>
            <button
              className="link"
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={(ev) => {
                ev.stopPropagation();
                replayAudio();
              }}
            >
              ▶ 再听一遍
            </button>
          </p>
        )}
        {(mode === "sentence" || mode === "dictation") && (
          <p className="typing-zh">
            <span>{e.ex[0]?.zh ?? ""}</span>
            <button
              className="link"
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={(ev) => {
                ev.stopPropagation();
                replayAudio();
              }}
            >
              ▶ 再听一遍
            </button>
          </p>
        )}
        <p className={`typing-text ${mode === "word" ? "is-word" : ""} ${(mode === "dictation" || mode === "listen" || hideTarget) && !revealed ? "is-hidden" : ""}`} lang="en" aria-hidden="true">
          {chars.map((ch, k) => {
            const t = typed[k];
            const cls = t === undefined ? (k === typed.length ? "is-caret" : "") : same(t, ch) ? "is-ok" : "is-bad";
            const masked = (mode === "dictation" || mode === "listen" || hideTarget) && !revealed && t === undefined;
            const show = masked ? (ch === " " ? " " : /[A-Za-z]/.test(ch) ? "·" : ch) : ch;
            return (
              <span key={k} className={cls}>
                {show}
              </span>
            );
          })}
        </p>
        {revealed && value.trim().length > 0 && !fits(value) && <PracticeSpellDiff typed={value} expected={target} />}
        <input
          ref={input}
          className="typing-input"
          value={value}
          onChange={(ev) => onChange(ev.target.value)}
          onKeyDown={onKeyDown}
          readOnly={reading}
          autoFocus
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          aria-label="在这里输入"
        />
        {note && (
          <p className="muted typing-help" role="status">
            {note}
          </p>
        )}
        <div className="typing-edit-bar" aria-label="快捷编辑">
          <button
            type="button"
            className="typing-edit-btn"
            disabled={revealed || !value}
            onMouseDown={(ev) => ev.preventDefault()}
            onClick={(ev) => {
              ev.stopPropagation();
              deleteLastWord();
            }}
          >
            <Delete size={14} aria-hidden="true" /> 回删一词
          </button>
          <button
            type="button"
            className="typing-edit-btn"
            disabled={revealed || !value}
            onMouseDown={(ev) => ev.preventDefault()}
            onClick={(ev) => {
              ev.stopPropagation();
              clearTyped();
            }}
          >
            <Eraser size={14} aria-hidden="true" /> 清空重打
          </button>
          <span className="typing-shortcuts">
            <kbd>Ctrl+Backspace</kbd> 删词 · <kbd>Tab</kbd> 重听 · <kbd>Esc</kbd> 清空
          </span>
        </div>
        <p className="muted typing-help">
          {reading ? (
            <>
              {mode === "listen" ? "正在播放发音……放完就开始写。" : (
                <>
                  正在朗读{mode === "dictation" ? "这一句" : "例句"}……读完自动开始打。
                </>
              )}
              <button
                className="link"
                onMouseDown={(ev) => ev.preventDefault()}
                onClick={(ev) => {
                  ev.stopPropagation();
                  skipReading();
                }}
              >
                跳过朗读
              </button>
            </>
          ) : revealed ? (
            <>
              答案已显示。
              <button
                className="btn btn-ghost"
                onMouseDown={(ev) => ev.preventDefault()}
                onClick={(ev) => {
                  ev.stopPropagation();
                  skipItem();
                }}
              >
                下一题
              </button>
            </>
          ) : (
            <>
              {mode === "dictation"
                ? "听不清可以点「再听一遍」，或按 Tab 重放。"
                : mode === "listen"
                  ? "听发音写单词；没听清点「再听一遍」，或按 Tab 重放。"
                  : "先听一遍例句，读完再照着打；忘了可以点「再听一遍」。"}
              <button
                className="link"
                onMouseDown={(ev) => ev.preventDefault()}
                onClick={(ev) => {
                  ev.stopPropagation();
                  reveal();
                }}
              >
                看答案
              </button>
            </>
          )}
          <span className="typing-index">
            第 {i + 1}/{entries.length} 项
          </span>
        </p>
      </section>
    </div>
  );
}

function PracticeSpellDiff({ typed, expected }: { typed: string; expected: string }) {
  const diff = useMemo(() => diffSpelling(typed, expected), [typed, expected]);
  return (
    <div className="spell-diff spell-diff-practice" aria-label="拼写对比">
      <div className="spell-diff-row">
        <span className="spell-diff-label">你的拼写</span>
        <span className="spell-diff-word" lang="en">
          {diff.typed.map((tok, i) => (
            <span key={i} className={`diff-ch diff-${tok.kind}`}>
              {tok.ch}
            </span>
          ))}
        </span>
      </div>
      <div className="spell-diff-row">
        <span className="spell-diff-label">正确拼写</span>
        <span className="spell-diff-word" lang="en">
          {diff.expected.map((tok, i) => (
            <span key={i} className={`diff-ch diff-${tok.kind}`}>
              {tok.ch}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}
