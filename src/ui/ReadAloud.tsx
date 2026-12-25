import { Mic, Square, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Entry } from "../atlas/types";
import { stopAudio } from "../lib/audio";
import { cue } from "../lib/sound";
import { scorePronunciation, speakVerdict, SPEAK_PASS } from "../lib/speechScore";
import { store } from "../store/store";
import { Speak } from "./Speak";

/** 只取浏览器语音识别里我们用到的几个字段，避免依赖 DOM 里还没标准化的类型。 */
interface RecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
  resultIndex: number;
}
interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((ev: RecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => RecognitionLike;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export type ReadOutcome = { held: boolean; score: number | null; heard: string };

const MAX_TRIES = 3;

/**
 * 第一关里的朗读打分：听一遍，把识别结果折成 0–100 分。
 * 60 分过关；三次没过就先放过（记一次错，让它在遗忘曲线里早点回来）。
 * 设备没有语音识别或用户拒绝麦克风时，整块跳过，不阻断流程。
 */
export function ReadAloud({
  entry,
  url,
  accent,
  index,
  total,
  onDone,
  onScore,
}: {
  entry: Entry;
  url: string | null;
  accent: "uk" | "us";
  index: number;
  total: number;
  onDone: (outcome: ReadOutcome) => void;
  onScore?: (score: number, heard: string) => void;
}) {
  const [phase, setPhase] = useState<"idle" | "listening" | "scored" | "blocked">(recognitionCtor() ? "idle" : "blocked");
  const [reason, setReason] = useState<string>("");
  const [heard, setHeard] = useState("");
  const [score, setScore] = useState<number | null>(null);
  const [tries, setTries] = useState(0);
  const rec = useRef<RecognitionLike | null>(null);
  const live = useRef(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    setPhase(recognitionCtor() ? "idle" : "blocked");
    setReason(recognitionCtor() ? "" : "这台设备或浏览器没有语音识别，朗读这一项先跳过。");
    setHeard("");
    setScore(null);
    setTries(0);
    live.current = false;
  }, [entry.id]);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
      rec.current?.abort();
      rec.current = null;
      stopAudio();
    },
    [],
  );

  const start = () => {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setPhase("blocked");
      setReason("这台设备或浏览器没有语音识别，朗读这一项先跳过。");
      return;
    }
    stopAudio();
    const r = new Ctor();
    r.lang = accent === "us" ? "en-US" : "en-GB";
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 5;
    let best = "";
    r.onresult = (ev) => {
      const alts: string[] = [];
      for (let i = 0; i < ev.results.length; i++) {
        const group = ev.results[i];
        for (let k = 0; k < group.length; k++) {
          const t = group[k]?.transcript?.trim();
          if (t) alts.push(t);
        }
      }
      if (alts.join(" ").length > best.length) best = alts.join(" ");
      const held = scorePronunciation(entry.w, alts);
      if (held.heard) setHeard(held.heard);
    };
    r.onerror = (ev) => {
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        setPhase("blocked");
        setReason("浏览器没拿到麦克风权限，朗读这一项先跳过。");
      } else if (ev.error === "network") {
        setPhase("blocked");
        setReason("语音识别需要联网，现在连不上，这项先跳过。");
      } else if (ev.error === "no-speech" || ev.error === "aborted") {
        setPhase("idle");
        setReason("没听到声音，凑近一点再说一次。");
      } else {
        setPhase("idle");
        setReason("这次没听清，再来一次。");
      }
    };
    r.onend = () => {
      rec.current = null;
      if (!live.current) return;
      live.current = false;
      setTries((n) => n + 1);
      if (!best) {
        setPhase("idle");
        setReason("没听清，凑近麦克风再说一次。");
        return;
      }
      const res = scorePronunciation(entry.w, [best]);
      setHeard(res.heard || best);
      setScore(res.score);
      setPhase("scored");
      if (store.get().settings.sfx) void cue(res.score >= SPEAK_PASS ? "correct" : "wrong");
      onScore?.(res.score, res.heard || best);
    };
    rec.current = r;
    setReason("");
    setScore(null);
    setHeard("");
    live.current = true;
    setPhase("listening");
    try {
      r.start();
    } catch {
      setPhase("idle");
      setReason("麦克风启动失败，再点一次试试。");
      return;
    }
    timer.current = window.setTimeout(() => r.stop(), 6000);
  };

  const stop = () => {
    if (timer.current) window.clearTimeout(timer.current);
    rec.current?.stop();
  };

  const retry = () => {
    setPhase("idle");
    setScore(null);
    setHeard("");
    start();
  };

  const verdict = score === null ? null : speakVerdict(score);
  const passed = score !== null && score >= SPEAK_PASS;
  const exhausted = tries >= MAX_TRIES;

  const commit = (held: boolean) => onDone({ held, score, heard });

  return (
    <section className="loop-stage read-stage">
      <p className="eyebrow">
        第 1 关 · 朗读 · 第 {index + 1}/{total} 个
      </p>
      <div className={`read-card ${passed ? "is-pass" : ""}`}>
        <div className="read-word">
          <h1 className="display">{entry.w}</h1>
          <div className="read-meta">
            <span className="loop-phon" lang="en">
              {accent === "us" ? entry.us : entry.uk}
            </span>
            <Speak url={url} text={entry.w} accent={accent} size="sm" />
            <span className="read-zh" lang="zh">
              {entry.senses[0].pos} {entry.senses[0].zh}
            </span>
          </div>
        </div>

        {score === null ? (
          <>
            <button
              className={`read-mic ${phase === "listening" ? "is-live" : ""}`}
              onClick={phase === "listening" ? stop : start}
              disabled={phase === "blocked"}
              aria-label={phase === "listening" ? "停止录音" : "开始朗读"}
            >
              <span className="read-wave" aria-hidden="true" />
              {phase === "listening" ? <Square size={26} /> : <Mic size={30} />}
            </button>
            <p className="read-tip" role="status">
              {phase === "listening" ? "正在听……读完这个词" : reason || "点一下麦克风，把这个词读出来"}
            </p>
          </>
        ) : (
          <>
            <div className={`read-score is-${verdict?.tone ?? "pass"}`}>
              <b>{score}</b>
              <span>{verdict?.label}</span>
            </div>
            <p className="read-heard" lang="en">
              听到：{heard || "（没有识别到单词）"}
            </p>
            <p className="read-tip">
              {passed ? "这一关的朗读过了。" : exhausted ? "试了三次，先放过它，之后它会早点回来。" : `再读一遍，或点「先放过」。还剩 ${MAX_TRIES - tries} 次机会。`}
            </p>
          </>
        )}

        <div className="read-actions">
          {score !== null && !passed && !exhausted && (
            <button className="btn btn-ghost" onClick={retry}>
              <RotateCcw size={15} /> 再读一遍
            </button>
          )}
          {passed && (
            <button className="btn btn-primary" onClick={() => commit(true)}>
              下一个
            </button>
          )}
          {phase === "blocked" && (
            <button className="btn btn-primary" onClick={() => commit(false)}>
              跳过朗读
            </button>
          )}
          {!passed && phase !== "blocked" && (tries > 0 || score === null) && (
            <button className="btn btn-ghost" onClick={() => commit(false)}>
              {tries === 0 ? "这次先不读" : "先放过这个词"}
            </button>
          )}
        </div>
      </div>
      <p className="muted read-foot">60 分算过；读得越准分越高，85 分以上是很标准。</p>
    </section>
  );
}
