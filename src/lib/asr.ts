/**
 * 本机语音识别（离线，不需要联网、不依赖浏览器自带的语音服务）。
 *
 * 用的是 Vosk 的 WASM 版 + 小型英文模型（public/asr/model.tar.gz，约 39MB）。
 * 全部在页面自己的 Worker 里跑：麦克风的音频不离开这台电脑，机场 wifi 也能用。
 *
 * 为什么不用浏览器自带的 SpeechRecognition：它背后是 Google 的在线服务，
 * 国内基本连不上（报 network 错误），桌面版外壳里也没有，所以朗读关一直收不到声音。
 */

import type { KaldiRecognizer, Model } from "vosk-browser";

// 用环境变量包一层，node 里跑测试（没有 import.meta.env）也不会炸
const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
const MODEL_PATH = `${BASE}asr/model.tar.gz`.replace(/\/{2,}/g, "/");
const TARGET_RATE = 16000;

export type AsrState = "cold" | "loading" | "ready" | "failed";

let state: AsrState = "cold";
let modelPromise: Promise<Model> | null = null;
const listeners = new Set<(s: AsrState) => void>();

function setState(s: AsrState) {
  state = s;
  listeners.forEach((fn) => fn(s));
}

export function asrState(): AsrState {
  return state;
}

export function onAsrState(fn: (s: AsrState) => void): () => void {
  listeners.add(fn);
  fn(state);
  return () => listeners.delete(fn);
}

/** 预热模型。第一次要下载/解包 39MB，之后的整段会话都用同一份。 */
export function warmAsr(): Promise<Model> {
  if (modelPromise) return modelPromise;
  setState("loading");
  modelPromise = import("vosk-browser")
    .then((mod) => mod.createModel(MODEL_PATH, -1))
    .then((m) => {
      setState("ready");
      return m;
    })
    .catch((err) => {
      setState("failed");
      modelPromise = null;
      throw err;
    });
  return modelPromise;
}

/* ---------------- 音频工具 ---------------- */

let decodeCtx: AudioContext | null = null;

/** Blob → 单声道 Float32Array（保持原始采样率）。 */
export async function decodeClip(blob: Blob): Promise<{ samples: Float32Array; sampleRate: number }> {
  if (!decodeCtx) decodeCtx = new AudioContext();
  const buf = await decodeCtx.decodeAudioData(await blob.arrayBuffer());
  const ch = buf.numberOfChannels;
  const len = buf.length;
  const out = new Float32Array(len);
  if (ch === 1) {
    out.set(buf.getChannelData(0));
  } else {
    for (let c = 0; c < ch; c++) {
      const data = buf.getChannelData(c);
      for (let i = 0; i < len; i++) out[i] += data[i] / ch;
    }
  }
  return { samples: out, sampleRate: buf.sampleRate };
}

/** 线性重采样到 16k（识别器只吃 16k，麦克风常是 44.1k / 48k）。 */
export function resample16k(samples: Float32Array, sampleRate: number): Float32Array {
  if (sampleRate === TARGET_RATE) return samples;
  if (!samples.length) return samples;
  const ratio = sampleRate / TARGET_RATE;
  const len = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(samples.length - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = samples[i0] * (1 - frac) + samples[i1] * frac;
  }
  return out;
}

/* ---------------- 识别 ---------------- */

/**
 * 把一段音频交给识别器，返回识别出的文本。
 * 空字符串表示"没听到人声/没识别出词"。
 */
export async function recognize(samples: Float32Array, sampleRate: number): Promise<string> {
  const model = await warmAsr();
  const pcm = resample16k(samples, sampleRate);
  if (!pcm.length) return "";

  // vosk-browser 的 acceptWaveform 要 AudioBuffer，按 16k 造一个
  const ctx = decodeCtx ?? (decodeCtx = new AudioContext());
  const buffer = ctx.createBuffer(1, pcm.length, TARGET_RATE);
  // copyToChannel 的类型要求 ArrayBuffer（不含 SharedArrayBuffer），这里显式拷一份普通缓冲
  const plain = new Float32Array(pcm.length);
  plain.set(pcm);
  buffer.copyToChannel(plain, 0);

  const rec: KaldiRecognizer = new model.KaldiRecognizer(TARGET_RATE);
  const text = await new Promise<string>((resolve) => {
    let settled = false;
    const done = (t: string) => {
      if (settled) return;
      settled = true;
      resolve(t);
    };
    rec.on("result", (msg) => {
      const r = msg as unknown as { result?: { text?: string } };
      done((r.result?.text ?? "").trim());
    });
    try {
      rec.acceptWaveform(buffer);
      rec.retrieveFinalResult();
    } catch {
      done("");
    }
    window.setTimeout(() => done(""), 3000);
  });
  try {
    rec.remove();
  } catch {
    /* ignore */
  }
  return text;
}
