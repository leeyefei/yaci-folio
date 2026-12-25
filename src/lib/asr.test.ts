import assert from "node:assert/strict";
import { test } from "node:test";
import { resample16k } from "./asr";

/** 本机识别只吃 16k，麦克风常见 44.1k / 48k，重采样必须长度对、幅度不失真。 */
test("resample16k 保持 16k 原样", () => {
  const src = new Float32Array([0, 0.5, -0.5, 0.25]);
  const out = resample16k(src, 16000);
  assert.equal(out, src);
});

test("resample16k 把 48k 压到 16k，长度缩到三分之一", () => {
  const sr = 48000;
  const src = new Float32Array(sr); // 1 秒 48k
  for (let i = 0; i < src.length; i++) src[i] = Math.sin((2 * Math.PI * 440 * i) / sr) * 0.5;
  const out = resample16k(src, sr);
  assert.equal(out.length, 16000);
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  assert.ok(peak > 0.45 && peak <= 0.55, `峰值应在 0.5 附近，实际 ${peak}`);
});

test("resample16k 对空音频返回空", () => {
  assert.equal(resample16k(new Float32Array(0), 44100).length, 0);
});
