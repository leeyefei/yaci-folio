import { Mic, Square, RotateCcw, Play, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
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
  onsoundstart: ((ev: Event) => void) | null;
  onspeechend: ((ev: Event) => void) | null;
  onaudiostart: ((ev: Event) => void) | null;
}
type RecognitionCtor = new () => RecognitionLike;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export type ReadOutcome = { held: boolean; score: number | null; heard: string };

const MAX_TRIES = 3;
/** 有结果之后静音多久算"读完了"。宁可多等，也别抢在用户读完之前收工。 */
const SILENCE_MS = 1700;
/** 单次收声硬上限，防止卡死。 */
const HARD_LIMIT_MS = 25000;
/** 一直没声音时的提示时刻（只是提示，不判错）。 */
const NO_SOUND_HINT_MS = 8000;
/** 录音回放模式的单条时长上限。 */
const REC_MAX_MS = 8000;

/**
 * 第一关的朗读打分：听一遍，把识别结果折成 0–100 分，60 分过关。
 *
 * 收声逻辑（改之前请先读这段，三个坑都在这儿）：
 * 1. 先单独申请一次麦克风权限，权限弹窗没点完时不会开始计时；
 * 2. 识别用 continuous=true，靠"最后一次识别结果之后静音 1.7 秒"判定读完，
 *    不再有固定 6 秒硬停——固定时长正是"还没读完就结束、声音没被收到"的原因；
 * 3. 完全没听到声音、或没识别出任何单词时，只提示重来，不消耗次数。
 *
 * 没有语音识别能力的环境（部分桌面版外壳不带在线识别）自动降级为
 * "录音 → 回放 → 自评"，这一关依然可以完成。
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
  const [mode, setMode] = useState<"asr" | "record">(recognitionCtor() ? "asr" : "record");
  const [phase, setPhase] = useState<"idle" | "arming" | "listening" | "scored" | "blocked">("idle");
  const [reason, setReason] = useState("");
  const [heard, setHeard] = useState("");
  const [live, setLive] = useState("");
  const [score, setScore] = useState<number | null>(null);
  const [tries, setTries] = useState(0);
  const [level, setLevel] = useState(0);
  const [clip, setClip] = useState<string | null>(null);

  const rec = useRef<RecognitionLike | null>(null);
  const listening = useRef(false);
  const finished = useRef(false);
  const candidates = useRef<string[]>([]);
  const lastResultAt = useRef(0);
  const startedAt = useRef(0);
  const sawSound = useRef(false);
  const ticker = useRef<number | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<BlobPart[]>([]);
  const meter = useRef<number | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const clipUrl = useRef<string | null>(null);

  const clearTimers = () => {
    if (ticker.current) window.clearInterval(ticker.current);
    ticker.current = null;
    if (meter.current) window.cancelAnimationFrame(meter.current);
    meter.current = null;
  };

  const teardown = () => {
    clearTimers();
    listening.current = false;
    try {
      rec.current?.abort();
    } catch {
      /* ignore */
    }
    rec.current = null;
    if (recorder.current?.state === "recording") {
      try {
        recorder.current.stop();
      } catch {
        /* ignore */
      }
    }
    recorder.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    void audioCtx.current?.close().catch(() => {});
    audioCtx.current = null;
    setLevel(0);
  };

  useEffect(() => {
    teardown();
    setMode(recognitionCtor() ? "asr" : "record");
    setPhase("idle");
    setReason("");
    setHeard("");
    setLive("");
    setScore(null);
    setTries(0);
    if (clipUrl.current) URL.revokeObjectURL(clipUrl.current);
    clipUrl.current = null;
    setClip(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.id]);

  useEffect(
    () => () => {
      teardown();
      stopAudio();
      if (clipUrl.current) URL.revokeObjectURL(clipUrl.current);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  /** 单独申请一次麦克风权限：让权限弹窗在开始收音之前就被点掉。 */
  const ensureMic = async (): Promise<boolean> => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) return false;
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach((t) => t.stop());
      return true;
    } catch {
      return false;
    }
  };

  /* ---------------- 语音识别（主力） ---------------- */

  const finishAsr = (opts: { silent?: boolean } = {}) => {
    if (finished.current) return;
    finished.current = true;
    clearTimers();
    listening.current = false;
    const alts = candidates.current.filter(Boolean);
    try {
      rec.current?.stop();
    } catch {
      /* ignore */
    }
    rec.current = null;

    if (!alts.length) {
      setPhase("idle");
      setScore(null);
      setHeard("");
      setLive("");
      setReason(
        opts.silent || !sawSound.current
          ? "没有收到声音。看一眼麦克风有没有被静音、系统输入设备是不是选了这个麦，然后再来一次。"
          : "听到动静了，但没识别出单词。把词读完整、读完停一下再来。",
      );
      return;
    }

    const res = scorePronunciation(entry.w, alts);
    setHeard(res.heard || alts[0]);
    setScore(res.score);
    setPhase("scored");
    setTries((n) => n + 1);
    if (store.get().settings.sfx) void cue(res.score >= SPEAK_PASS ? "correct" : "wrong");
    onScore?.(res.score, res.heard || alts[0]);
  };

  const startAsr = async () => {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setMode("record");
      setReason("这台设备没有语音识别服务，改用「录音回放」，听自己的录音自己判断。");
      return;
    }
    stopAudio();
    finished.current = false;
    candidates.current = [];
    sawSound.current = false;
    setScore(null);
    setHeard("");
    setLive("");
    setPhase("arming");
    setReason("正在打开麦克风……");

    const ok = await ensureMic();
    if (!ok) {
      setPhase("blocked");
      setReason(
        "没有拿到麦克风权限。桌面版请到「系统设置 → 隐私与安全性 → 麦克风」里允许雅词Folio；浏览器请点地址栏的麦克风图标允许后重试。",
      );
      return;
    }

    const r = new Ctor();
    r.lang = accent === "us" ? "en-US" : "en-GB";
    r.interimResults = true;
    r.continuous = true;
    r.maxAlternatives = 5;

    r.onaudiostart = () => setReason("麦克风已通，请读出来……");
    r.onsoundstart = () => {
      sawSound.current = true;
    };
    r.onresult = (ev) => {
      let best = "";
      for (let i = 0; i < ev.results.length; i++) {
        const group = ev.results[i];
        for (let k = 0; k < group.length; k++) {
          const t = group[k]?.transcript?.trim();
          if (!t) continue;
          if (group.isFinal || t.length > best.length) best = t;
          if (group.isFinal) candidates.current.push(t);
          else if (t.length > 1) candidates.current.push(t);
        }
      }
      if (best) {
        setLive(best);
        setReason("听到了，继续说……读完整，停一下会自动结束。");
      }
      lastResultAt.current = Date.now();
    };
    r.onspeechend = () => {
      // 引擎判断这句读完了，等结果落地再结算
      window.setTimeout(() => {
        if (listening.current && Date.now() - lastResultAt.current >= 600) finishAsr();
      }, 800);
    };
    r.onerror = (ev) => {
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        finished.current = true;
        clearTimers();
        listening.current = false;
        setPhase("blocked");
        setReason("麦克风被拒绝或被其他程序占用。可以改用「录音回放」，或者先跳过这一关。");
      } else if (ev.error === "network") {
        finished.current = true;
        clearTimers();
        listening.current = false;
        setPhase("blocked");
        setReason("语音识别服务连不上（部分桌面版外壳不带在线识别）。可以改用「录音回放」自评，或先跳过。");
      } else if (ev.error === "no-speech") {
        finishAsr({ silent: true });
      } else if (ev.error === "aborted") {
        /* 自己 stop() 触发，忽略 */
      } else {
        finishAsr();
      }
    };
    r.onend = () => {
      if (listening.current) finishAsr();
    };

    rec.current = r;
    listening.current = true;
    startedAt.current = Date.now();
    lastResultAt.current = Date.now();
    setPhase("listening");
    setReason("正在听……把整个单词读出来");

    try {
      r.start();
    } catch {
      listening.current = false;
      setPhase("idle");
      setReason("麦克风没能启动，再点一次试试。");
      return;
    }

    ticker.current = window.setInterval(() => {
      if (!listening.current) return;
      const now = Date.now();
      const hasResult = candidates.current.length > 0;
      if (hasResult && now - lastResultAt.current > SILENCE_MS) {
        finishAsr();
        return;
      }
      if (!hasResult && !sawSound.current && now - startedAt.current > NO_SOUND_HINT_MS) {
        setReason("还没听到声音……靠近一点，用正常音量读一遍就行。");
      }
      if (now - startedAt.current > HARD_LIMIT_MS) finishAsr();
    }, 200);
  };

  const stopAsr = () => {
    if (candidates.current.length) {
      finishAsr();
      return;
    }
    clearTimers();
    listening.current = false;
    try {
      rec.current?.stop();
    } catch {
      /* ignore */
    }
    rec.current = null;
    setPhase("idle");
    setReason("这一遍没收到音，再点一次麦克风。");
  };

  /* ---------------- 录音回放（降级模式） ---------------- */

  const startRec = async () => {
    stopAudio();
    setReason("正在打开麦克风……");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      chunks.current = [];
      const mr = new MediaRecorder(s);
      recorder.current = mr;
      mr.ondataavailable = (e) => {
        if (e.data.size) chunks.current.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunks.current, { type: mr.mimeType || "audio/webm" });
        if (clipUrl.current) URL.revokeObjectURL(clipUrl.current);
        clipUrl.current = URL.createObjectURL(blob);
        setClip(clipUrl.current);
        setPhase("scored");
        setTries((n) => n + 1);
        setReason("听一遍自己的录音：重音、尾音、连读都对上了就点继续。");
        s.getTracks().forEach((t) => t.stop());
        if (meter.current) window.cancelAnimationFrame(meter.current);
        setLevel(0);
      };
      mr.start();
      setPhase("listening");
      setReason("正在录音……读完点一下方块结束（最长 8 秒）");

      const ctx = new AudioContext();
      audioCtx.current = ctx;
      const src = ctx.createMediaStreamSource(s);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      const plot = () => {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 6));
        meter.current = window.requestAnimationFrame(plot);
      };
      plot();

      window.setTimeout(() => {
        if (mr.state === "recording") mr.stop();
      }, REC_MAX_MS);
    } catch {
      setPhase("blocked");
      setReason("没能打开麦克风，检查系统输入设备或权限后再试。");
    }
  };

  const stopRec = () => {
    if (recorder.current?.state === "recording") recorder.current.stop();
    void audioCtx.current?.close().catch(() => {});
    audioCtx.current = null;
    if (meter.current) window.cancelAnimationFrame(meter.current);
    setLevel(0);
  };

  /* ---------------- 交互 ---------------- */

  const primary = () => {
    if (mode === "record") {
      if (phase === "listening") stopRec();
      else void startRec();
      return;
    }
    if (phase === "listening") stopAsr();
    else if (phase !== "arming") void startAsr();
  };

  const retry = () => {
    setScore(null);
    setHeard("");
    setLive("");
    setClip(null);
    setPhase("idle");
    setReason("");
    if (mode === "record") void startRec();
    else void startAsr();
  };

  const verdict = score === null ? null : speakVerdict(score);
  const passed = score !== null && score >= SPEAK_PASS;
  const exhausted = tries >= MAX_TRIES;
  const listeningNow = phase === "listening" || phase === "arming";

  const commit = (held: boolean) => {
    teardown();
    onDone({ held, score, heard });
  };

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
              className={`read-mic ${listeningNow ? "is-live" : ""}`}
              onClick={primary}
              disabled={phase === "blocked"}
              aria-label={phase === "listening" ? "结束录音" : "开始朗读"}
              style={level ? ({ "--level": level } as CSSProperties) : undefined}
            >
              <span className="read-wave" aria-hidden="true" />
              {phase === "listening" ? <Square size={26} /> : <Mic size={30} />}
            </button>
            <p className="read-tip" role="status">
              {phase === "arming"
                ? "正在打开麦克风……"
                : phase === "listening"
                  ? mode === "record"
                    ? "正在录音……读完点方块结束"
                    : "正在听……读完停一下会自动结束"
                  : reason ||
                    (mode === "record" ? "点一下麦克风录音，读完回放自己判断" : "点一下麦克风，把这个词读出来")}
            </p>
            {mode === "asr" && phase === "listening" && (
              <p className="read-heard" lang="en">
                {live ? `听到：${live}` : "……"}
              </p>
            )}
            {mode === "record" && phase === "listening" && (
              <p className="read-heard">{level > 0.02 ? "正在收音，音量正常" : "音量偏低，凑近一点"}</p>
            )}
          </>
        ) : (
          <>
            {mode === "record" ? (
              <>
                <div className="read-score is-pass">
                  <Check size={24} />
                  <span>回放自评</span>
                </div>
                {clip && (
                  <audio className="read-clip" controls src={clip} preload="metadata">
                    <track kind="captions" />
                  </audio>
                )}
                <p className="read-tip">和自己的发音比一比：重音、尾音、连读都对上了就继续。</p>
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
                  {passed
                    ? "这一关的朗读过了。"
                    : exhausted
                      ? "试了三次，先放过它，之后它会早点回来。"
                      : `再读一遍，或点「先放过」。还剩 ${MAX_TRIES - tries} 次机会。`}
                </p>
              </>
            )}
          </>
        )}

        <div className="read-actions">
          {score !== null && (
            <>
              <button
                className={`btn ${passed || mode === "record" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => commit(passed || mode === "record")}
              >
                {mode === "record" ? "读对了，继续" : "下一个"}
              </button>
              {!passed && !exhausted && (
                <button className="btn btn-ghost" onClick={retry}>
                  <RotateCcw size={15} /> 再读一遍
                </button>
              )}
            </>
          )}
          {phase === "blocked" && (
            <>
              <button className="btn btn-ghost" onClick={() => setMode(mode === "asr" ? "record" : "asr")}>
                <Play size={15} /> 改用{mode === "asr" ? "录音回放" : "语音识别"}
              </button>
              <button className="btn btn-primary" onClick={() => commit(false)}>
                跳过朗读
              </button>
            </>
          )}
          {score === null && phase !== "blocked" && (
            <button className="btn btn-ghost" onClick={() => commit(false)}>
              {tries === 0 ? "这次先不读" : "先放过这个词"}
            </button>
          )}
        </div>
      </div>
      <p className="muted read-foot">
        60 分算过；读得越准分越高，85 分以上是很标准。没听到声音、没识别出单词都不扣次数。
      </p>
    </section>
  );
}
