import { ArrowLeft, Check, Lightbulb, RotateCcw, Share2, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAtlas } from "../atlas/context";
import { play } from "../lib/audio";
import {
  CEFR_CODES,
  CEFR_NAMES,
  PLACEMENT_MAX_ITEMS,
  createPlacement,
  matchesHeadword,
  placementQuestion,
  recordPlacement,
  summarizePlacement,
  type PlacementResult,
  type PlacementState,
} from "../lib/placement";
import { cue } from "../lib/sound";
import { store, useStore, type PlacementRecord } from "../store/store";
import { Speak } from "./Speak";
import { toast } from "./Toast";
import { sharePlacementCard } from "./sharePlacement";
import "../styles/placement.css";

export interface PlacementModalProps {
  open: boolean;
  onClose: () => void;
  onApplied?: (result: PlacementResult) => void;
}

const REVEAL_MS = 620;
const REVEAL_WRONG_MS = 1250;

const fmtDate = (ts: number) => {
  const d = new Date(ts);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
};

export function PlacementModal({ open, onClose, onApplied }: PlacementModalProps) {
  const atlas = useAtlas();
  const accent = useStore((s) => s.settings.accent);
  const sfx = useStore((s) => s.settings.sfx);
  const autoplay = useStore((s) => s.settings.autoplay);

  const [state, setState] = useState<PlacementState>(() => createPlacement());
  const [picked, setPicked] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<null | "right" | "wrong">(null);
  const [input, setInput] = useState("");
  const [hint, setHint] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [before, setBefore] = useState<PlacementRecord | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const locked = useRef(false);
  const savedRef = useRef(false);

  const question = useMemo(() => placementQuestion(atlas, state), [atlas, state]);
  const done = state.stage === "done" || !question;
  const answered = state.trials.length;

  const result = useMemo<PlacementResult | null>(
    () => (done ? summarizePlacement(state, atlas.count) : null),
    [done, state, atlas.count],
  );

  const currentAudioUrl = useMemo(() => {
    if (!question || question.kind !== "recognize") return null;
    const ref = atlas.byId.get(question.id);
    if (!ref) return null;
    const alt = accent === "uk" ? "us" : "uk";
    return atlas.audio(ref, accent) ?? atlas.audio(ref, alt);
  }, [atlas, question, accent]);

  // 测词汇量是"听音辨义"：每道识别题出现就该先读出来，别让学习者对着哑词猜。
  useEffect(() => {
    if (!open || done || !question || question.kind !== "recognize" || !autoplay) return;
    const t = window.setTimeout(() => void play(currentAudioUrl, question.word, accent), 240);
    return () => window.clearTimeout(t);
  }, [open, done, question, currentAudioUrl, accent, autoplay]);

  // Reset the test cleanly each time the modal opens.
  useEffect(() => {
    if (!open) return;
    setState(createPlacement(Date.now()));
    setPicked(null);
    setFeedback(null);
    setInput("");
    setHint(false);
    setSharing(false);
    locked.current = false;
    savedRef.current = false;
    setBefore(store.get().progress.placement ?? null);
  }, [open]);

  // Record the measurement once per completed test, so a later retest can compare.
  useEffect(() => {
    if (!result || savedRef.current) return;
    savedRef.current = true;
    store.progress((p) => ({
      ...p,
      placement: {
        at: Date.now(),
        level: result.cefrLevel,
        vocab: result.estimatedVocab,
        prod: result.production.rate,
      },
    }));
  }, [result]);

  // Lock background scroll & restore focus cleanly.
  useEffect(() => {
    if (!open) return;
    const prevEl = document.activeElement as HTMLElement | null;
    const wasLocked = document.documentElement.classList.contains("is-locked");
    if (!wasLocked) document.documentElement.classList.add("is-locked");
    requestAnimationFrame(() => dialogRef.current?.focus({ preventScroll: true }));
    return () => {
      if (!wasLocked) document.documentElement.classList.remove("is-locked");
      prevEl?.focus?.({ preventScroll: true });
    };
  }, [open]);

  const advance = useCallback(
    (correct: boolean) => {
      if (!question || locked.current) return;
      locked.current = true;
      setFeedback(correct ? "right" : "wrong");
      if (sfx) void cue(correct ? "correct" : "wrong");
      window.setTimeout(
        () => {
          setState((s) => recordPlacement(s, question, correct));
          setPicked(null);
          setFeedback(null);
          setInput("");
          setHint(false);
          locked.current = false;
          requestAnimationFrame(() => dialogRef.current?.focus({ preventScroll: true }));
        },
        correct ? REVEAL_MS : REVEAL_WRONG_MS,
      );
    },
    [question, sfx],
  );

  const chooseOption = useCallback(
    (option: string) => {
      if (!question || locked.current) return;
      setPicked(option);
      advance(option === question.zh);
    },
    [question, advance],
  );

  const submitTyped = useCallback(
    (value: string | null) => {
      if (!question || locked.current) return;
      advance(value !== null && matchesHeadword(value, question.word));
    },
    [question, advance],
  );

  const restart = useCallback(() => {
    setState(createPlacement(Date.now() + Math.floor(Math.random() * 10_000)));
    setPicked(null);
    setFeedback(null);
    setInput("");
    setHint(false);
    locked.current = false;
    savedRef.current = false;
    if (sfx) void cue("start");
    requestAnimationFrame(() => dialogRef.current?.focus({ preventScroll: true }));
  }, [sfx]);

  const stepBack = useCallback(() => {
    if (done || !state.trials.length) return;
    setState((s) => ({
      ...s,
      stage: "recognize",
      ceiling: -1,
      asked: s.asked.slice(0, -1),
      trials: s.trials.slice(0, -1),
      level: s.trials[s.trials.length - 1]?.cefr ?? s.level,
    }));
    setPicked(null);
    setFeedback(null);
    setInput("");
    setHint(false);
    locked.current = false;
    if (sfx) void cue("tap");
  }, [done, state.trials, sfx]);

  const applyLevel = useCallback(() => {
    if (!result) return;
    store.settings({ startLevel: result.startLevel, onboarded: true });
    toast(`起点等级已设为 ${result.startCode}（${result.startName}）`, "ok");
    if (sfx) void cue("correct");
    onApplied?.(result);
    onClose();
  }, [result, sfx, onApplied, onClose]);

  const handleShare = useCallback(async () => {
    if (!result || sharing) return;
    setSharing(true);
    try {
      await sharePlacementCard(result);
    } finally {
      setSharing(false);
    }
  }, [result, sharing]);

  // Keyboard shortcuts & focus trap.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled),[href],input,select,textarea,[tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      if (!done && question?.kind === "recognize" && question.options) {
        const n = Number(e.key);
        if (n >= 1 && n <= question.options.length) {
          e.preventDefault();
          chooseOption(question.options[n - 1]);
        } else if (e.key.toLowerCase() === "r" && currentAudioUrl) {
          e.preventDefault();
          void play(currentAudioUrl, question.word, accent);
        } else if (e.key === "Backspace") {
          e.preventDefault();
          stepBack();
        }
      } else if (!done && question?.kind === "produce") {
        if (e.key.toLowerCase() === "h") {
          e.preventDefault();
          setHint(true);
        } else if (e.key === "Backspace") {
          e.preventDefault();
          stepBack();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose, done, question, currentAudioUrl, accent, chooseOption, stepBack]);

  if (!open) return null;

  const progressPct = Math.min(100, (answered / PLACEMENT_MAX_ITEMS) * 100);
  const code = question ? (CEFR_CODES[question.cefr] ?? "B1") : "B1";
  const name = question ? (CEFR_NAMES[question.cefr] ?? "") : "";
  const stageLabel = done
    ? "定级完成"
    : question?.kind === "produce"
      ? "最后一关 · 写出英文"
      : "词义判断";

  const modal = (
    <div className="placement-root" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        className="placement-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="3 分钟自适应词汇量定级"
        tabIndex={-1}
      >
        <span className="placement-grip" aria-hidden="true" />

        <header className="placement-top">
          <div className="placement-top-meta">
            <span className="eyebrow">{stageLabel}</span>
            {!done && (
              <span className="placement-step" aria-live="polite">
                第 {answered + 1} 题 · 最多 {PLACEMENT_MAX_ITEMS} 题
              </span>
            )}
          </div>
          <div className="placement-top-actions">
            {!done && answered > 0 && (
              <button type="button" className="placement-back" onClick={stepBack} aria-label="返回上一题">
                <ArrowLeft size={14} /> 上一题
              </button>
            )}
            <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭定级测试">
              <X size={19} />
            </button>
          </div>
        </header>

        <div className="placement-progress" aria-hidden="true">
          <div className="placement-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        {!done && question?.kind === "recognize" ? (
          <>
            <section className="placement-stage" key={question.id}>
              <span className={`chip chip-level lv-${code}`}>
                {code} · {name}
              </span>

              <h2 className="placement-word" lang="en">
                {question.word}
              </h2>

              <div className="placement-phonetic">
                {question.ipa && <span className="ipa placement-ipa">{question.ipa}</span>}
                <Speak url={currentAudioUrl} text={question.word} accent={accent} label="发音" size="sm" kbd="R" />
              </div>

              <p className="placement-ask">它最接近下面哪个意思？</p>
            </section>

            <div className="placement-options" role="group" aria-label="选择正确释义">
              {(question.options ?? []).map((option, i) => {
                const tone = feedback
                  ? option === question.zh
                    ? "is-right"
                    : option === picked
                      ? "is-wrong"
                      : "is-muted"
                  : "";
                return (
                  <button
                    key={option}
                    type="button"
                    className={`placement-option ${tone}`}
                    onClick={() => chooseOption(option)}
                    disabled={!!feedback}
                  >
                    <span className="placement-option-kbd" aria-hidden="true">
                      {i + 1}
                    </span>
                    <span className="placement-option-text">{option}</span>
                    {feedback && option === question.zh && <Check size={16} className="placement-option-mark" />}
                  </button>
                );
              })}
            </div>

            <p className="placement-foot-tip">
              快捷键 1 – {(question.options ?? []).length} 选择 · R 听发音 · 凭第一反应作答
            </p>
          </>
        ) : !done && question ? (
          <>
            <section className="placement-stage placement-stage-produce" key={question.id}>
              <span className="chip chip-level">写出英文</span>
              <p className="placement-ask">用英文写出它</p>
              <h2 className="placement-word placement-word-zh" lang="zh">
                {question.zh}
              </h2>
              {hint && (
                <p className="placement-hint-line">
                  首字母 <b>{question.word[0]}</b> · 共 {question.word.length} 个字母
                </p>
              )}
            </section>

            <form
              className="placement-produce"
              onSubmit={(e) => {
                e.preventDefault();
                if (!input.trim()) return;
                submitTyped(input);
              }}
            >
              <input
                className={`placement-produce-input ${
                  feedback === "right" ? "is-right" : feedback === "wrong" ? "is-wrong" : ""
                }`}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="在这里写下这个词"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-label="写出对应的英文单词"
                readOnly={!!feedback}
              />
              <button
                type="submit"
                className="btn btn-primary placement-produce-submit"
                disabled={!input.trim() || !!feedback}
              >
                确认
              </button>
            </form>

            {feedback === "wrong" && (
              <p className="placement-reveal" role="status">
                正确写法：<b lang="en">{question.word}</b>
              </p>
            )}

            <div className="placement-produce-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setHint(true)}
                disabled={hint || !!feedback}
              >
                <Lightbulb size={15} /> 提示首字母
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => submitTyped(null)} disabled={!!feedback}>
                不会，跳过
              </button>
            </div>

            <p className="placement-foot-tip">认得 ≠ 写得出。这 3 题只测「会用」的程度，不改变你的等级。</p>
          </>
        ) : result ? (
          <div className="placement-result">
            <section className="placement-hero" aria-label="词汇量估算结果">
              <p className="placement-hero-eyebrow">估算英语词汇量</p>
              <p className="placement-hero-count">
                ~{result.estimatedVocab.toLocaleString("en-US")}
                <small>词</small>
              </p>
              <div className="placement-hero-badges">
                <span className="placement-badge placement-badge-gold">
                  <Sparkles size={13} /> CEFR {result.cefrCode} · {result.cefrName}
                </span>
                <span className="placement-badge placement-badge-glass">雅思参考 {result.ieltsBand}</span>
              </div>
              <p className="placement-hero-summary">{result.summary}</p>
              <p className="placement-production">
                能写出的比例 <b>{result.production.correct} / {result.production.asked}</b>
                <small>
                  {result.production.rate >= 0.67
                    ? "认得的基本也能写出来，继续保持产出练习。"
                    : result.production.rate > 0
                      ? "认得比会写多，产出题会重点帮你补这一块。"
                      : "认得却写不出很常见——「用英文写出它」专治这里。"}
                </small>
              </p>
              {before && (
                <p className="placement-compare">
                  上次（{fmtDate(before.at)}）测得 ~{before.vocab.toLocaleString("en-US")} 词
                  {result.estimatedVocab !== before.vocab && (
                    <>
                      ，现在 {result.estimatedVocab > before.vocab ? "+" : ""}
                      {(result.estimatedVocab - before.vocab).toLocaleString("en-US")} 词
                    </>
                  )}
                </p>
              )}
            </section>

            <section className="placement-bars" aria-label="CEFR 各档实测正确率">
              <div className="placement-bars-head">
                <h4>各档实测正确率</h4>
                <span>推荐学习起点：{result.startCode}（{result.startName}）</span>
              </div>
              <ol className="placement-bar-list">
                {result.levels.map((lv) => {
                  const pct = Math.round(lv.mastery * 100);
                  const isStart = lv.level === result.startLevel;
                  return (
                    <li key={lv.code} className={`placement-bar-row ${lv.count === 0 ? "is-untested" : ""}`}>
                      <span className="placement-bar-label">
                        <span className="placement-bar-code">{lv.code}</span>
                        <span className="placement-bar-name">{lv.name}</span>
                        {isStart && <span className="placement-bar-flag">起点</span>}
                      </span>
                      <span className="placement-bar-track" aria-hidden="true">
                        <span className={`placement-bar-fill lv-${lv.code}`} style={{ width: `${pct}%` }} />
                      </span>
                      <span className="placement-bar-pct">{lv.count === 0 ? "未测" : `${pct}%`}</span>
                    </li>
                  );
                })}
              </ol>
            </section>

            <div className="placement-result-actions">
              <button type="button" className="btn btn-primary btn-xl" onClick={applyLevel}>
                <Check size={19} /> 设为我的起点等级 ({result.startCode})
              </button>
              <div className="placement-result-secondary">
                <button type="button" className="btn btn-ghost" onClick={handleShare} disabled={sharing}>
                  <Share2 size={17} /> {sharing ? "正在生成..." : "生成定级分享卡"}
                </button>
                <button type="button" className="btn btn-ghost" onClick={restart}>
                  <RotateCcw size={16} /> 再测一次
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
