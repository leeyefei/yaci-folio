import { Mic, Square, RotateCcw, Play, Check, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Entry } from "../atlas/types";
import { decodeClip, onAsrState, recognize, warmAsr, type AsrState } from "../lib/asr";
import { stopAudio } from "../lib/audio";
import { cue } from "../lib/sound";
import { scorePronunciation, speakVerdict, SPEAK_PASS } from "../lib/speechScore";
import { store } from "../store/store";
import { Speak } from "./Speak";

export type ReadOutcome = { held: boolean; score: number | null; heard: string };

const MAX_TRIES = 3;
/** 判定"开始说话"的能量阈值下限。 */
const SPEECH_RMS = 0.012;
/** 说完之后静音多久算读完。 */
const END_SILENCE_MS = 850;
/** 一次最多录多久。 */
const MAX_MS = 12000;
/** 一直没声音时，等这么久就收工，提示重来（不扣次数）。 */
const NO_SPEECH_MS = 9000;
/** 有效语音最短时长。 */
const MIN_SPEECH_MS = 240;

type Phase = "idle" | "arming" | "listening" | "thinking" | "scored" | "blocked";
type Engine = "local" | "replay";

/**
 * 第一关的朗读打分。三种"收不到声音"的老坑都已避开：
 *
 * 1. **不再用浏览器自带的语音识别**。它连的是 Google 在线服务，国内直接
 *    报 network 错误，桌面版外壳里也没有——这就是"语音识别服务连不上"。
 *    现在用本机 Vosk 模型（public/asr/model.tar.gz）在页面自己的 Worker 里
 *    识别，离线可用，录音不出这台电脑。
 * 2. **不再固定 6 秒硬停**：先申请麦克风权限，再自己听音量，读完静音 0.85 秒
 *    才收工，最长 12 秒兜底。
 * 3. **没听到声音不扣次数**，只提示重来。
 *
 * 万一模型加载失败（比如网页版没带模型文件），自动退回"录音 → 回放 → 自评"。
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
  const [engine, setEngine] = useState<Engine>("local");
  const [asr, setAsr] = useState<AsrState>("cold");
  const [phase, setPhase] = useState<Phase>("idle");
  const [reason, setReason] = useState("");
  const [heard, setHeard] = useState("");
  const [score, setScore] = useState<number | null>(null);
  const [tries, setTries] = useState(0);
  const [level, setLevel] = useState(0);
  const [clip, setClip] = useState<string | null>(null);

  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<BlobPart[]>([]);
  const audioCtx = useRef<AudioContext | null>(null);
  const meter = useRef<number | null>(null);
  const capTimer = useRef<number | null>(null);
  const clipUrl = useRef<string | null>(null);
  const spokeAt = useRef(0);
  const lastVoiceAt = useRef(0);
  const noiseFloor = useRef(0);
  const startedAt = useRef(0);
  const stopping = useRef(false);
  /** 这个词是不是已经自动开过麦（一次进场只自动一次，避免失败后反复弹权限）。 */
  const autoArmed = useRef(false);

  const clearTimers = () => {
    if (meter.current) window.cancelAnimationFrame(meter.current);
    meter.current = null;
    if (capTimer.current) window.clearTimeout(capTimer.current);
    capTimer.current = null;
  };

  const stopStream = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    void audioCtx.current?.close().catch(() => {});
    audioCtx.current = null;
    setLevel(0);
  };

  const teardown = () => {
    clearTimers();
    if (recorder.current?.state === "recording") {
      stopping.current = true;
      try {
        recorder.current.stop();
      } catch {
        /* ignore */
      }
    }
    recorder.current = null;
    stopStream();
  };

  useEffect(() => onAsrState(setAsr), []);

  // 预热本机模型：进到这一关就开始解包，第一次点麦克风就不用等
  useEffect(() => {
    let alive = true;
    warmAsr().catch(() => {
      if (alive) setEngine("replay");
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    teardown();
    autoArmed.current = false;
    setPhase("idle");
    setReason("");
    setHeard("");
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

  /* ---------------- 录音 ---------------- */

  const start = async () => {
    stopAudio();
    stopping.current = false;
    setScore(null);
    setHeard("");
    setPhase("arming");
    setReason("正在打开麦克风……");

    // 先单独申请权限，权限弹窗没点完之前不开始计时
    try {
      const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
      probe.getTracks().forEach((t) => t.stop());
    } catch {
      setPhase("blocked");
      setReason(
        "没有拿到麦克风权限。桌面版请到「系统设置 → 隐私与安全性 → 麦克风」里允许雅词Folio；浏览器请点地址栏的麦克风图标允许后重试。",
      );
      return;
    }

    let s: MediaStream;
    try {
      s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
    } catch {
      setPhase("blocked");
      setReason("麦克风被别的程序占用了。关掉正在录音的软件，再点一次。");
      return;
    }

    stream.current = s;
    chunks.current = [];
    let mr: MediaRecorder;
    try {
      mr = new MediaRecorder(s);
    } catch {
      setEngine("replay");
      stopStream();
      setPhase("idle");
      setReason("这台设备不支持录音，改用「录音回放」也不行，可以点「先不读」继续。");
      return;
    }
    recorder.current = mr;

    mr.ondataavailable = (e) => {
      if (e.data.size) chunks.current.push(e.data);
    };
    mr.onstop = () => {
      void afterStop(mr.mimeType || "audio/webm");
    };

    mr.start(250);
    setPhase("listening");
    setReason("正在听……把这个词读出来，读完停一下会自动结束");
    startedAt.current = Date.now();
    spokeAt.current = 0;
    lastVoiceAt.current = 0;
    noiseFloor.current = 1;

    // 音量表 + 自动断句
    const ctx = new AudioContext();
    audioCtx.current = ctx;
    const src = ctx.createMediaStreamSource(s);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    src.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);

    const meterLoop = () => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      setLevel(Math.min(1, rms * 7));

      // 前 400ms 当作环境噪声，之后用"噪声底 ×3"和固定门槛取大
      const now = Date.now();
      if (now - startedAt.current < 400) noiseFloor.current = Math.min(noiseFloor.current, Math.max(0.002, rms));
      const gate = Math.max(SPEECH_RMS, noiseFloor.current * 3);
      if (rms >= gate) {
        if (!spokeAt.current) spokeAt.current = now;
        lastVoiceAt.current = now;
      }

      if (!stopping.current) {
        if (spokeAt.current && now - lastVoiceAt.current > END_SILENCE_MS) {
          finish("done");
          return;
        }
        if (!spokeAt.current && now - startedAt.current > NO_SPEECH_MS) {
          finish("silent");
          return;
        }
      }
      meter.current = window.requestAnimationFrame(meterLoop);
    };
    meterLoop();

    capTimer.current = window.setTimeout(() => finish("cap"), MAX_MS);
  };

  const finish = (why: "done" | "manual" | "cap" | "silent") => {
    if (stopping.current) return;
    stopping.current = true;
    clearTimers();
    if (why === "silent") {
      // 完全没听到人声：直接停掉，不进入识别，不扣次数
      if (recorder.current?.state === "recording") {
        try {
          recorder.current.stop();
        } catch {
          /* ignore */
        }
      }
      stopStream();
      setPhase("idle");
      setReason("一直没听到声音。看一眼麦克风有没有被静音、系统输入设备是不是选了这个麦，然后再来一次。");
      return;
    }
    if (recorder.current?.state === "recording") {
      try {
        recorder.current.stop();
      } catch {
        /* ignore */
      }
    }
    stopStream();
  };

  const afterStop = async (mime: string) => {
    const blob = new Blob(chunks.current, { type: mime });
    chunks.current = [];
    if (clipUrl.current) URL.revokeObjectURL(clipUrl.current);
    clipUrl.current = URL.createObjectURL(blob);
    setClip(clipUrl.current);

    const voiced = spokeAt.current && lastVoiceAt.current - spokeAt.current >= MIN_SPEECH_MS;

    if (engine === "replay") {
      setPhase("scored");
      setTries((n) => n + 1);
      setReason("听一遍自己的录音：重音、尾音、连读都对上了就点继续。");
      return;
    }

    if (!voiced) {
      setPhase("idle");
      setReason("这一遍太短了，没听到完整的词。把整个词读完，停一下再来。");
      return;
    }

    setPhase("thinking");
    setReason("正在识别这一遍录音……");
    let text = "";
    try {
      const { samples, sampleRate } = await decodeClip(blob);
      text = await recognize(samples, sampleRate);
    } catch {
      setEngine("replay");
      setPhase("scored");
      setTries((n) => n + 1);
      setReason("本机识别引擎没能启动，改成回放自评。听一遍自己的录音，对上了就继续。");
      return;
    }

    if (!text) {
      setPhase("idle");
      setReason("听到声音了，但没识别出单词。把词读完整、读完停一下，再来一遍。");
      return;
    }

    const res = scorePronunciation(entry.w, [text]);
    setHeard(res.heard || text);
    setScore(res.score);
    setPhase("scored");
    setTries((n) => n + 1);
    if (store.get().settings.sfx) void cue(res.score >= SPEAK_PASS ? "correct" : "wrong");
    onScore?.(res.score, res.heard || text);
  };

  /**
   * 进到朗读关、以及每换一个词，都自己开始收音——不用再点麦克风。
   * 权限已经给过时是静默的；第一次进页面浏览器/系统会弹一次授权，
   * 拒了就走 blocked，按钮仍在，点它可重试。
   */
  useEffect(() => {
    if (autoArmed.current || engine !== "local") return;
    autoArmed.current = true;
    const t = window.setTimeout(() => {
      void start();
    }, 520);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.id, engine]);

  /* ---------------- 交互 ---------------- */

  const primary = () => {
    if (phase === "listening") finish("manual");
    else if (phase !== "arming" && phase !== "thinking") void start();
  };

  const retry = () => {
    setScore(null);
    setHeard("");
    setPhase("idle");
    setReason("");
    void start();
  };

  const verdict = score === null ? null : speakVerdict(score);
  const passed = score !== null && score >= SPEAK_PASS;
  const exhausted = tries >= MAX_TRIES;
  const busy = phase === "listening" || phase === "arming" || phase === "thinking";

  const commit = (held: boolean) => {
    teardown();
    onDone({ held, score, heard });
  };

  const idleTip =
    engine === "replay"
      ? "点一下麦克风录音，读完回放自己判断"
      : asr === "failed"
        ? "本机识别引擎不可用，可以点麦克风用回放自评"
        : "麦克风没打开，点一下开始收音";

  return (
    <section className="loop-stage read-stage">
      <p className="eyebrow">
        第 1 关 · 测验 · 朗读 · 第 {index + 1}/{total} 个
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
              className={`read-mic ${busy ? "is-live" : ""}`}
              onClick={primary}
              disabled={phase === "blocked" || phase === "thinking"}
              aria-label={phase === "listening" ? "结束录音" : "开始朗读"}
              style={level ? ({ "--level": level } as CSSProperties) : undefined}
            >
              <span className="read-wave" aria-hidden="true" />
              {phase === "listening" ? <Square size={26} /> : <Mic size={30} />}
            </button>
            <p className="read-tip" role="status">
              {phase === "arming"
                ? "正在打开麦克风……"
                : phase === "thinking"
                  ? "正在识别这一遍录音……"
                  : phase === "listening"
                    ? "正在听……读完停一下会自动结束"
                    : reason || idleTip}
            </p>
            {phase === "listening" && (
              <p className="read-heard">
                {spokeAt.current
                  ? "听到了，继续读完"
                  : level > 0.02
                    ? "有声音，读出来就行"
                    : "还没听到声音，凑近一点"}
              </p>
            )}
            {phase === "idle" && engine === "local" && asr === "loading" && (
              <p className="read-heard">本机语音引擎准备中（第一次约 1 秒）…</p>
            )}
          </>
        ) : (
          <>
            {engine === "replay" ? (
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
                {clip && (
                  <audio className="read-clip" controls src={clip} preload="metadata">
                    <track kind="captions" />
                  </audio>
                )}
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
                className={`btn ${passed || engine === "replay" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => commit(passed || engine === "replay")}
              >
                {engine === "replay" ? "读对了，继续" : "下一个"}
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
              <button
                className="btn btn-ghost"
                onClick={() => {
                  setPhase("idle");
                  setReason("");
                  void start();
                }}
              >
                <Play size={15} /> 再试一次
              </button>
              {engine === "local" && (
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    setEngine("replay");
                    setPhase("idle");
                    setReason("");
                  }}
                >
                  改用录音回放
                </button>
              )}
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
        <Volume2 size={13} /> 语音在本机识别，不上传、不用联网。60 分算过；没听到声音、没识别出单词都不扣次数。
      </p>
    </section>
  );
}
