import { ArrowRight, Check, RotateCcw, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAtlas } from "../atlas/context";
import { cue } from "../lib/sound";
import { hashSeed } from "../lib/text";
import { sampleOptions, weeklySample } from "../lib/insight";
import { store, useStore } from "../store/store";
import { play } from "../lib/audio";
import { Speak } from "./Speak";
import "../styles/weekly.css";

/**
 * The weekly check-in: 20 words drawn across the bands the learner has touched,
 * asked cold. No hints, no retry, no FSRS writes — this measures what survived,
 * it does not teach. That is why it is kept out of the daily queue.
 */
export interface WeeklyTestProps {
  open: boolean;
  onClose: () => void;
}

const ITEMS = 20;
const REVEAL_MS = 520;
const REVEAL_WRONG_MS = 1100;

/** Monday-based week key, so "this week's test" is stable from Mon to Sun. */
function weekSeed(now = new Date()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function WeeklyTest({ open, onClose }: WeeklyTestProps) {
  const atlas = useAtlas();
  const progress = useStore((s) => s.progress);
  const sfx = useStore((s) => s.settings.sfx);
  const autoplay = useStore((s) => s.settings.autoplay);
  const accent = useStore((s) => s.settings.accent);
  // 本次成绩在 done 时已写入 tests，所以"上次"要取倒数第二条，否则永远和自己比、恒为 +0。
  const previous = progress.tests && progress.tests.length > 1 ? progress.tests[progress.tests.length - 2] : null;

  const ids = useMemo(() => (open ? weeklySample(atlas, progress, hashSeed(`weekly:${weekSeed()}`), ITEMS) : []), [open, atlas, progress]);
  const [round, setRound] = useState(0);
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [missed, setMissed] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const saved = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  const start = useCallback(() => {
    setRound((r) => r + 1);
    setIndex(0);
    setCorrect(0);
    setPicked(null);
    setMissed([]);
    setDone(false);
    saved.current = false;
  }, []);

  useEffect(() => {
    if (open) start();
    return () => window.clearTimeout(timer.current);
  }, [open, start]);

  const ref = ids[index] ? atlas.byId.get(ids[index]) : undefined;
  const wordUrl = ref ? atlas.audio(ref, accent) : null;
  const wordId = ref?.id;

  // 每换一题先把词读出来：小测是"听到就答"，不该让学习者盯着一个哑词发呆。
  useEffect(() => {
    if (!open || done || !wordId || !autoplay) return;
    const t = window.setTimeout(() => {
      void play(wordUrl, ref?.word ?? "", accent);
    }, 240);
    return () => window.clearTimeout(t);
  }, [open, done, wordId, wordUrl, accent, autoplay, round, index]);
  const options = useMemo(() => (ref ? sampleOptions(atlas, ref, hashSeed(`${weekSeed()}:${ref.id}`)) : []), [atlas, ref]);

  const finish = useCallback(
    (hits: number) => {
      setDone(true);
      if (saved.current) return;
      saved.current = true;
      store.progress((p) => ({
        ...p,
        tests: [...(p.tests ?? []), { at: Date.now(), n: ids.length, correct: hits }].slice(-52),
      }));
    },
    [ids.length],
  );

  const answer = useCallback(
    (value: string) => {
      if (!ref || picked || done) return;
      const right = value === ref.zh.trim();
      setPicked(value);
      if (right) setCorrect((c) => c + 1);
      else setMissed((m) => (m.includes(ref.id) ? m : [...m, ref.id]));
      // 揭晓时再读一遍：答对是加固，答错是纠正发音印象。
      if (autoplay) window.setTimeout(() => void play(wordUrl, ref.word, accent), 220);
      if (sfx) void cue(right ? "correct" : "wrong");
      timer.current = window.setTimeout(() => {
        setPicked(null);
        if (index + 1 >= ids.length) finish(right ? correct + 1 : correct);
        else setIndex((i) => i + 1);
      }, right ? REVEAL_MS : REVEAL_WRONG_MS);
    },
    [ref, picked, done, sfx, index, ids.length, correct, finish, round, autoplay, wordUrl, accent],
  );

  useEffect(() => {
    if (!open || done || picked || !options.length) return;
    const onKey = (e: KeyboardEvent) => {
      const i = Number(e.key) - 1;
      if (i >= 0 && i < options.length) {
        answer(options[i]);
        return;
      }
      if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        void play(wordUrl, ref?.word ?? "", accent);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, done, picked, options, answer, wordUrl, ref, accent]);

  if (!open) return null;

  const rate = ids.length ? Math.round((correct / ids.length) * 100) : 0;
  const delta = previous && previous.n ? Math.round((correct / Math.max(1, ids.length)) * 100) - Math.round((previous.correct / previous.n) * 100) : null;
  const verdict = rate >= 90 ? "记得很稳，这周可以放心加新词。" : rate >= 75 ? "大体在，个别词松了——它们会自己回到复习里。" : "有些词在漏。把每日新词调小一点，先把这些补稳。";

  return createPortal(
    <div className="weekly-root" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="weekly-dialog" role="dialog" aria-modal="true" aria-label="本周小测">
        <header className="weekly-top">
          <span className="weekly-kicker">本周小测 · {done ? "结果" : `${index + 1} / ${ids.length}`}</span>
          {!done && ids.length > 0 && (
            <button
              type="button"
              className={`weekly-sound ${autoplay ? "is-on" : ""}`}
              onClick={() => store.settings({ autoplay: !autoplay })}
              aria-pressed={autoplay}
              title={autoplay ? "每题自动朗读，点此关闭" : "自动朗读已关，点此开启"}
            >
              {autoplay ? <Volume2 size={15} strokeWidth={1.8} /> : <VolumeX size={15} strokeWidth={1.8} />}
              <span>{autoplay ? "自动朗读" : "静音中"}</span>
            </button>
          )}
          <button type="button" className="weekly-close" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </header>

        <div className="weekly-progress" aria-hidden="true">
          <div
            className="weekly-progress-fill"
            style={{ width: `${done ? 100 : ((index + (picked ? 1 : 0)) / Math.max(1, ids.length)) * 100}%` }}
          />
        </div>

        {done ? (
          <section className="weekly-result">
            <Trophy size={26} strokeWidth={1.5} />
            <p className="weekly-score">
              <b>{correct}</b>
              <span>/ {ids.length}</span>
            </p>
            <p className="weekly-rate">
              保持率 {rate}%
              {delta !== null && <span className={delta >= 0 ? "is-up" : "is-down"}>{delta >= 0 ? `比上次 +${delta}` : `比上次 ${delta}`}</span>}
            </p>
            <p className="weekly-verdict">{verdict}</p>
            {missed.length > 0 && (
              <div className="weekly-missed">
                <p className="weekly-missed-title">这次没记起的 {missed.length} 个词</p>
                <ul>
                  {missed.map((id) => {
                    const w = atlas.byId.get(id);
                    if (!w) return null;
                    return (
                      <li key={id}>
                        <b lang="en">{w.word}</b>
                        <span>{w.zh}</span>
                        <Speak
                          url={atlas.audio(w, accent)}
                          text={w.word}
                          accent={accent}
                          size="sm"
                        />
                      </li>
                    );
                  })}
                </ul>
                <p className="weekly-missed-tip">点喇叭听一遍；它们也会自己回到明天的复习里。</p>
              </div>
            )}
            <div className="weekly-actions">
              <button className="btn btn-primary" onClick={onClose}>
                继续学 <ArrowRight size={18} />
              </button>
              <button className="btn btn-ghost" onClick={start}>
                <RotateCcw size={16} /> 再测一次
              </button>
            </div>
          </section>
        ) : ref ? (
          <section className="weekly-stage" key={`${ref.id}:${round}`}>
            <p className="weekly-ask">这个词是什么意思？</p>
            <h2 className="weekly-word" lang="en">
              {ref.word}
            </h2>
            <div className="weekly-pron">
              {ref.ipa && <span className="weekly-ipa">{ref.ipa}</span>}
              <Speak url={wordUrl} text={ref.word} accent={accent} size="sm" label="读音" kbd="R" />
            </div>
            <ul className="weekly-options">
              {options.map((o, i) => {
                const isAnswer = o === ref.zh.trim();
                const chosen = picked === o;
                const cls = picked ? (isAnswer ? "is-answer" : chosen ? "is-chosen" : "is-dim") : "";
                return (
                  <li key={o}>
                    <button className={`weekly-option ${cls}`} onClick={() => answer(o)} disabled={!!picked}>
                      <kbd>{i + 1}</kbd>
                      <span>{o}</span>
                      {picked && isAnswer && <Check size={17} />}
                      {picked && chosen && !isAnswer && <X size={17} />}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="weekly-foot">不查、不猜太久：想不起来就选一个，测的是“还记得多少”。</p>
          </section>
        ) : (
          <section className="weekly-result">
            <p className="weekly-verdict">还没有学过的词，先去走一段旅程吧。</p>
            <button className="btn btn-ghost" onClick={onClose}>
              好
            </button>
          </section>
        )}
      </div>
    </div>,
    document.body,
  );
}
