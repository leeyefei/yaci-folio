import { ArrowRight, Check, RotateCcw, Trophy, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAtlas } from "../atlas/context";
import { cue } from "../lib/sound";
import { hashSeed } from "../lib/text";
import { sampleOptions, weeklySample } from "../lib/insight";
import { store, useStore } from "../store/store";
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
  const previous = progress.tests?.length ? progress.tests[progress.tests.length - 1] : null;

  const ids = useMemo(() => (open ? weeklySample(atlas, progress, hashSeed(`weekly:${weekSeed()}`), ITEMS) : []), [open, atlas, progress]);
  const [round, setRound] = useState(0);
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const saved = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  const start = useCallback(() => {
    setRound((r) => r + 1);
    setIndex(0);
    setCorrect(0);
    setPicked(null);
    setDone(false);
    saved.current = false;
  }, []);

  useEffect(() => {
    if (open) start();
    return () => window.clearTimeout(timer.current);
  }, [open, start]);

  const ref = ids[index] ? atlas.byId.get(ids[index]) : undefined;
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
      if (sfx) void cue(right ? "correct" : "wrong");
      timer.current = window.setTimeout(() => {
        setPicked(null);
        if (index + 1 >= ids.length) finish(right ? correct + 1 : correct);
        else setIndex((i) => i + 1);
      }, right ? REVEAL_MS : REVEAL_WRONG_MS);
    },
    [ref, picked, done, sfx, index, ids.length, correct, finish, round],
  );

  useEffect(() => {
    if (!open || done || picked || !options.length) return;
    const onKey = (e: KeyboardEvent) => {
      const i = Number(e.key) - 1;
      if (i >= 0 && i < options.length) answer(options[i]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, done, picked, options, answer]);

  if (!open) return null;

  const rate = ids.length ? Math.round((correct / ids.length) * 100) : 0;
  const delta = previous && previous.n ? Math.round((correct / Math.max(1, ids.length)) * 100) - Math.round((previous.correct / previous.n) * 100) : null;
  const verdict = rate >= 90 ? "记得很稳，这周可以放心加新词。" : rate >= 75 ? "大体在，个别词松了——它们会自己回到复习里。" : "有些词在漏。把每日新词调小一点，先把这些补稳。";

  return createPortal(
    <div className="weekly-root" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="weekly-dialog" role="dialog" aria-modal="true" aria-label="本周小测">
        <header className="weekly-top">
          <span className="weekly-kicker">本周小测 · {done ? "结果" : `${index + 1} / ${ids.length}`}</span>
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
            {ref.ipa && <p className="weekly-ipa">{ref.ipa}</p>}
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
