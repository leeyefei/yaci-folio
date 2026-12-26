/**
 * 一词一画（语义版）：先按中文释义挑选题材（动物／食物／交通／人物／天气…），
 * 再用词本身做散列决定构图、笔触浓淡与远近山水，于是每个词都有一幅自己
 * 的画面：同一个词每次打开都一模一样，不同词之间又互不重复。
 *
 * 全部是矢量线条，不进安装包（运行时生成），离线可用。
 */
import type { ReactNode } from "react";

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

const INKS = ["#3E3A34", "#4A3F36", "#3A4048", "#443A3A"];

type Ctx = { ink: string; hue: string };

/* ------------------------------------------------------------------ */
/* 图元：全部画在以原点为中心、约 ±20 的坐标系里                        */
/* ------------------------------------------------------------------ */

const M: Record<string, (c: Ctx) => ReactNode> = {
  person: (c) => (
    <>
      <circle cx="0" cy="-10" r="4.6" />
      <path d="M-7.5,13 C-7.5,2 -3.6,-2.4 0,-2.4 C3.6,-2.4 7.5,2 7.5,13" />
      <path d="M-7,2.5 L-11,8.5 M7,2.5 L11,8.5" />
      <circle cx="0" cy="13" r="0.9" fill={c.hue} stroke="none" />
    </>
  ),
  family: () => (
    <>
      <circle cx="-10" cy="-7" r="3.4" />
      <path d="M-14.6,13 C-14.6,3 -12,-0.4 -10,-0.4 C-8,-0.4 -5.4,3 -5.4,13" />
      <circle cx="9.6" cy="-3.4" r="3.9" />
      <path d="M4.2,13 C4.2,1 7,-3 9.6,-3 C12.2,-3 15,1 15,13" />
      <circle cx="-0.6" cy="5" r="3" />
      <path d="M-4.2,13 C-4.2,7 -2.4,4.4 -0.6,4.4 C1.2,4.4 3,7 3,13" />
    </>
  ),
  cat: (c) => (
    <>
      <path d="M-8,-4 L-8.6,-13 L-2.6,-9.4 M8,-4 L8.6,-13 L2.6,-9.4" />
      <circle cx="0" cy="-1" r="8.2" />
      <circle cx="-3.2" cy="-2.4" r="1.05" fill={c.ink} stroke="none" />
      <circle cx="3.2" cy="-2.4" r="1.05" fill={c.ink} stroke="none" />
      <path d="M-1.4,2.2 q1.4,1.4 2.8,0" />
      <path d="M-8,1.6 L-14,0.4 M-8,3.4 L-13.6,4.6 M8,1.6 L14,0.4 M8,3.4 L13.6,4.6" />
    </>
  ),
  dog: (c) => (
    <>
      <circle cx="0" cy="-1" r="7.8" />
      <path d="M-7.4,-6.4 C-12,-7.6 -13.6,-2.4 -11.4,2.4 C-9.6,5.6 -7.8,3.6 -7,0.6" />
      <path d="M7.4,-6.4 C12,-7.6 13.6,-2.4 11.4,2.4 C9.6,5.6 7.8,3.6 7,0.6" />
      <circle cx="-2.8" cy="-2.6" r="1" fill={c.ink} stroke="none" />
      <circle cx="2.8" cy="-2.6" r="1" fill={c.ink} stroke="none" />
      <ellipse cx="0" cy="3.4" rx="3.2" ry="2.2" />
      <path d="M0,5.6 v2.2" />
    </>
  ),
  bird: (c) => (
    <>
      <path d="M-6,2 C-11,-3 -9,-9 -3,-9 C2,-9 6,-5 6,0 C6,4 3,6 0,6 C-2,6 -4,5 -6,2 Z" />
      <path d="M-1,-8 C2,-4 3,0 1,3" />
      <path d="M6,0.4 L11,-1.4 L6,2.6" fill={c.hue} fillOpacity="0.25" />
      <path d="M-6,2.4 L-13,5.4 M-7,0 L-14,1.4" />
      <circle cx="1.6" cy="-4.6" r="1.05" fill={c.ink} stroke="none" />
      <path d="M-16,12 q8,-2.6 16,0 q8,0.8 16,0" strokeOpacity="0.5" />
    </>
  ),
  fish: (c) => (
    <>
      <path d="M-9,0 C-4,-7 6,-8 10,0 C6,8 -4,7 -9,0 Z" />
      <path d="M-9,0 L-15,-5.4 v10.8 Z" />
      <path d="M-1,-6 C1,-3 1,3 -1,6" strokeOpacity="0.6" />
      <circle cx="5.4" cy="-1.6" r="1.1" fill={c.ink} stroke="none" />
      <circle cx="14" cy="-7" r="1.6" strokeOpacity="0.4" />
      <circle cx="17.4" cy="-11" r="1" strokeOpacity="0.3" />
      <path d="M-16,11 q7,-2 14,0 q7,2 14,0" strokeOpacity="0.45" />
    </>
  ),
  horse: (c) => (
    <>
      <path d="M-11,-3 C-11,-9 -4,-11 3,-10 C9,-9 12,-5 12,0 L10,9 M-11,9 L-11,-3" />
      <path d="M-11,-6 C-15,-9 -17,-14 -14,-17 C-12,-19 -9,-17 -9,-14" fill={c.hue} fillOpacity="0.18" />
      <path d="M-7,9 v7 M1,9 v7 M7,9 v7 M-12,4 v12" />
      <circle cx="-11.4" cy="-12.6" r="0.95" fill={c.ink} stroke="none" />
      <path d="M12,0 C16,2 16,7 13,9" />
    </>
  ),
  cow: (c) => (
    <>
      <rect x="-11" y="-5" width="22" height="12" rx="5" />
      <path d="M-11,-2 C-16,-4 -17,-10 -13,-11" />
      <path d="M-13,-9 C-15,-14 -11,-16 -9.6,-13 M-9.6,-9 C-8,-13 -5,-13 -4.6,-10" />
      <path d="M-6,7 v6 M0,7 v6 M6,7 v6" />
      <path d="M11,-2 C15,-2 16,3 13,5" />
      <circle cx="-13" cy="-12.4" r="0.9" fill={c.ink} stroke="none" />
      <ellipse cx="-3" cy="1.4" rx="2.6" ry="1.8" strokeOpacity="0.6" />
    </>
  ),
  sheep: (c) => (
    <>
      <path d="M-9,0 a4,-4 0 1,1 3,-6 a4,-4 0 1,1 6,-2 a4,-4 0 1,1 6,2 a4,-4 0 1,1 3,6" />
      <path d="M-9,0 C-2,-2 4,-1 9,0 C9,5 4,8 -1,8 C-6,8 -9,4 -9,0 Z" />
      <circle cx="11" cy="1" r="4" />
      <path d="M8,-3 C7,-6 10,-6 10.4,-4" />
      <circle cx="12.4" cy="0" r="0.9" fill={c.ink} stroke="none" />
      <path d="M-6,8 v5 M-1,8 v5 M4,8 v5" />
    </>
  ),
  pig: () => (
    <>
      <ellipse cx="0" cy="0" rx="13" ry="9" />
      <path d="M-5,-8.4 L-7.4,-13 L-2,-11.4 M5,-8.4 L7.4,-13 L2,-11.4" />
      <circle cx="-4.4" cy="-2.4" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.4" cy="-2.4" r="1" fill="currentColor" stroke="none" />
      <ellipse cx="0" cy="3.4" rx="4" ry="2.8" />
      <circle cx="-1.2" cy="3.4" r="0.6" fill="currentColor" stroke="none" />
      <circle cx="1.2" cy="3.4" r="0.6" fill="currentColor" stroke="none" />
      <path d="M-6,9 v4 M6,9 v4" />
      <path d="M13,-1 C16,-3 16,-8 13,-8" strokeOpacity="0.6" />
    </>
  ),
  rabbit: () => (
    <>
      <circle cx="0" cy="0" r="8" />
      <ellipse cx="-4" cy="-11.4" rx="2.2" ry="7.4" />
      <ellipse cx="4" cy="-11.4" rx="2.2" ry="7.4" />
      <circle cx="-3" cy="-1" r="1" fill="currentColor" stroke="none" />
      <circle cx="3" cy="-1" r="1" fill="currentColor" stroke="none" />
      <path d="M-1.6,2.6 q1.6,1.6 3.2,0" />
      <path d="M8,1 C12,0 14,4 11,6" strokeOpacity="0.55" />
    </>
  ),
  panda: () => (
    <>
      <circle cx="-7.4" cy="-7.4" r="3.6" />
      <circle cx="7.4" cy="-7.4" r="3.6" />
      <circle cx="0" cy="0" r="9.6" />
      <ellipse cx="-4" cy="-1.6" rx="2.6" ry="3.2" transform="rotate(-18 -4 -1.6)" />
      <ellipse cx="4" cy="-1.6" rx="2.6" ry="3.2" transform="rotate(18 4 -1.6)" />
      <ellipse cx="0" cy="3.4" rx="2.4" ry="1.8" />
      <path d="M0,5.2 v2" />
    </>
  ),
  tiger: () => (
    <>
      <circle cx="0" cy="0" r="9.4" />
      <path d="M-8,-6 L-10,-11 L-4.6,-8.6 M8,-6 L10,-11 L4.6,-8.6" />
      <path d="M-3.4,-6.4 q1.6,1.6 3.4,0 M-3.4,-2.6 q1.6,1.6 3.4,0" />
      <circle cx="-3.6" cy="0.6" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="3.6" cy="0.6" r="1.05" fill="currentColor" stroke="none" />
      <path d="M-6,-9 q3,1.6 6,0 q3,-1.6 6,0 M-7,6 q3.4,1.4 7,0 q3.4,-1.4 7,0" strokeOpacity="0.55" />
    </>
  ),
  monkey: () => (
    <>
      <circle cx="-8.4" cy="-1" r="3.4" />
      <circle cx="8.4" cy="-1" r="3.4" />
      <circle cx="0" cy="0" r="8.6" />
      <ellipse cx="0" cy="2.2" rx="5.4" ry="4.4" strokeOpacity="0.7" />
      <circle cx="-2.6" cy="-2" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="2.6" cy="-2" r="1.05" fill="currentColor" stroke="none" />
      <path d="M-2,4.6 q2,1.6 4,0" />
    </>
  ),
  elephant: (c) => (
    <>
      <path d="M-10,-2 C-10,-9 -2,-11 5,-9 C11,-7 13,-2 12,3 L11,10 M-10,10 L-10,-2" />
      <path d="M-10,-5 C-16,-4 -17,4 -14,9 C-12.6,11.6 -10.4,10.6 -10.6,8" />
      <path d="M-13.6,-8 C-15.6,-12 -12.4,-14 -11,-11.6" fill={c.hue} fillOpacity="0.2" />
      <path d="M-8,10 v5 M-2,10 v5 M5,10 v5" />
      <circle cx="-12.2" cy="-6" r="0.95" fill="currentColor" stroke="none" />
    </>
  ),
  bear: () => (
    <>
      <circle cx="-7" cy="-8.4" r="3.6" />
      <circle cx="7" cy="-8.4" r="3.6" />
      <circle cx="0" cy="0" r="9" />
      <ellipse cx="0" cy="3" rx="4" ry="3" />
      <circle cx="-3.4" cy="-1.6" r="1" fill="currentColor" stroke="none" />
      <circle cx="3.4" cy="-1.6" r="1" fill="currentColor" stroke="none" />
      <path d="M0,4.6 v2" />
    </>
  ),
  snake: () => (
    <>
      <path d="M-14,8 C-8,8 -10,2 -4,2 C2,2 0,-4 6,-4 C11,-4 10,-9 6,-9" />
      <circle cx="6.6" cy="-9.6" r="2.6" />
      <circle cx="7.4" cy="-10.4" r="0.8" fill="currentColor" stroke="none" />
      <path d="M8.6,-11.4 L12,-12.6" strokeOpacity="0.7" />
      <path d="M-8,4 C-6,3 -4,4 -2,3" strokeOpacity="0.4" />
    </>
  ),
  mouse: () => (
    <>
      <ellipse cx="-2" cy="0" rx="10" ry="7" />
      <circle cx="-8.6" cy="-6.4" r="4" />
      <circle cx="6.4" cy="-6.4" r="4" />
      <circle cx="-9.6" cy="-7.4" r="1.6" strokeOpacity="0.5" />
      <circle cx="7.4" cy="-7.4" r="1.6" strokeOpacity="0.5" />
      <circle cx="-1.4" cy="-1" r="1" fill="currentColor" stroke="none" />
      <path d="M8,2 C13,3 13,8 9,8" />
      <path d="M-1,4 L9,6" strokeOpacity="0.5" />
    </>
  ),
  butterfly: (c) => (
    <>
      <path d="M0,-8 v16" />
      <path d="M0,-3 C-6,-11 -15,-11 -14,-4 C-13.4,1 -5,2 0,-1 C5,2 13.4,1 14,-4 C15,-11 6,-11 0,-3 Z" fill={c.hue} fillOpacity="0.12" />
      <path d="M0,4 C-6,9 -13,12 -12,6 C-11.4,2 -4,1 0,3 C4,1 11.4,2 12,6 C13,12 6,9 0,4 Z" fill={c.hue} fillOpacity="0.08" />
      <path d="M0,-8 C-2,-12 -5,-13 -6,-12 M0,-8 C2,-12 5,-13 6,-12" />
    </>
  ),
  bee: (c) => (
    <>
      <ellipse cx="0" cy="1" rx="8" ry="5.4" />
      <path d="M-3,-3.6 v9 M2,-4.4 v9" strokeOpacity="0.6" />
      <ellipse cx="-3" cy="-6.4" rx="4.6" ry="2.6" transform="rotate(-24 -3 -6.4)" fill={c.hue} fillOpacity="0.14" />
      <ellipse cx="3" cy="-6.4" rx="4.6" ry="2.6" transform="rotate(24 3 -6.4)" fill={c.hue} fillOpacity="0.14" />
      <circle cx="-8" cy="0.4" r="2.4" />
      <path d="M-10.2,-1.4 L-13,-3 M-10.2,1 L-13,2.4" />
      <circle cx="8,0" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  tree: (c) => (
    <>
      <path d="M-1.6,13 v-9 M1.6,13 v-9" />
      <path d="M0,-12 C-8,-12 -12,-6 -9,-1 C-6,4 6,4 9,-1 C12,-6 8,-12 0,-12 Z" fill={c.hue} fillOpacity="0.1" />
      <path d="M0,-9 C-4,-6 -5,-3 -3,0 M0,-9 C4,-6 5,-3 3,0" strokeOpacity="0.4" />
      <path d="M-12,13 q12,-2.4 24,0" strokeOpacity="0.35" />
    </>
  ),
  flower: (c) => (
    <>
      <path d="M0,13 V-2" />
      <path d="M0,4 C-4,3 -6,0 -5,-2 M0,7 C4,6 6,3 5,1" strokeOpacity="0.7" />
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="0" cy="-9" rx="3.4" ry="5.6" transform={`rotate(${a} 0 -3)`} fill={c.hue} fillOpacity="0.14" />
      ))}
      <circle cx="0" cy="-3" r="2.6" />
    </>
  ),
  leaf: (c) => (
    <>
      <path d="M-11,11 C-11,-2 -2,-11 11,-11 C11,2 2,11 -11,11 Z" fill={c.hue} fillOpacity="0.1" />
      <path d="M-11,11 C-4,4 3,-3 11,-11 M-4,4 C-2,-1 -1,-4 0,-8 M-4,4 C1,3 4,2 8,0" strokeOpacity="0.55" />
    </>
  ),
  mountain: (c) => (
    <>
      <path d="M-18,12 L-4,-12 L8,12 Z" fill={c.hue} fillOpacity="0.1" />
      <path d="M2,12 L12,-6 L22,12 Z" fill={c.hue} fillOpacity="0.07" />
      <path d="M-7.6,-3.4 L-4,-6.6 L-0.6,-3.4" />
      <path d="M-20,12 q10,-1.6 20,0 q10,1.6 20,0" strokeOpacity="0.4" />
    </>
  ),
  wave: (c) => (
    <>
      <path d="M-18,2 C-14,-4 -8,-4 -5,2 C-2,8 4,8 7,2 C10,-4 16,-4 19,2" />
      <path d="M-18,9 C-14,3 -8,3 -5,9 C-2,15 4,15 7,9 C10,3 16,3 19,9" strokeOpacity="0.6" />
      <path d="M-2,-8 C1,-12 5,-12 6,-9" stroke={c.hue} strokeOpacity="0.8" />
    </>
  ),
  sun: (c) => (
    <>
      <circle cx="0" cy="0" r="8" fill={c.hue} fillOpacity="0.16" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <path key={a} d="M0,-11.4 V-16" transform={`rotate(${a})`} strokeOpacity="0.8" />
      ))}
      <path d="M-13,14 q13,-2 26,0" strokeOpacity="0.3" />
    </>
  ),
  moon: (c) => (
    <>
      <path d="M2,-13 C-8,-12 -12,-2 -6,5 C-1,10 7,8 9,2 C3,4 -2,-3 2,-13 Z" fill={c.hue} fillOpacity="0.16" />
      <path d="M12,-8 l1.4,-3.4 1.4,3.4 3.4,1.4 -3.4,1.4 -1.4,3.4 -1.4,-3.4 -3.4,-1.4 Z" fill={c.hue} fillOpacity="0.5" stroke="none" />
      <path d="M-13,-9 l0.9,-2.2 0.9,2.2 2.2,0.9 -2.2,0.9 -0.9,2.2 -0.9,-2.2 -2.2,-0.9 Z" fill={c.hue} fillOpacity="0.35" stroke="none" />
    </>
  ),
  cloud: (c) => (
    <>
      <path d="M-12,4 C-18,4 -18,-4 -11,-4 C-10,-11 0,-12 3,-6 C9,-9 15,-5 13,1 C17,2 16,8 11,8 L-11,8 C-15,8 -16,4 -12,4 Z" fill={c.hue} fillOpacity="0.08" />
    </>
  ),
  rain: () => (
    <>
      <path d="M-11,-2 C-16,-2 -16,-9 -9,-9 C-8,-15 1,-15 4,-10 C9,-12 14,-8 12,-3 C15,-2 14,2 10,2 L-10,2 C-13,2 -14,-2 -11,-2 Z" />
      <path d="M-7,6 L-9,12 M-1,6 L-3,13 M5,6 L3,12 M10,6 L8,12" strokeOpacity="0.65" />
    </>
  ),
  snow: () => (
    <>
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <g key={a} transform={`rotate(${a})`}>
          <path d="M0,0 V-14" />
          <path d="M0,-9 l-3,-3 M0,-9 l3,-3" />
        </g>
      ))}
    </>
  ),
  wind: (c) => (
    <>
      <path d="M-16,-7 q8,-6 15,-1 q5,4 0,7 q-4,2 -6,-1" />
      <path d="M-16,2 q10,-4 18,1" strokeOpacity="0.7" />
      <path d="M-13,10 q7,3 13,-1" strokeOpacity="0.5" />
      <path d="M8,6 q4,-6 9,-3" stroke={c.hue} strokeOpacity="0.8" />
    </>
  ),
  house: (c) => (
    <>
      <path d="M-14,2 L0,-13 L14,2" />
      <path d="M-11,0 V13 H11 V0" />
      <rect x="-3" y="5" width="6" height="8" />
      <rect x="-9.6" y="4" width="4.6" height="4.6" />
      <rect x="5" y="4" width="4.6" height="4.6" />
      <path d="M6,-9 v-6 h5 v9" fill={c.hue} fillOpacity="0.2" />
    </>
  ),
  school: (c) => (
    <>
      <path d="M-16,13 V-4 H16 V13" />
      <path d="M-18,-4 L0,-14 L18,-4" />
      <path d="M-11,0 h6 v6 h-6 Z M5,0 h6 v6 h-6 Z M-11,8 h6 v5 h-6 Z M5,8 h6 v5 h-6 Z" />
      <path d="M-2,0 v13" strokeOpacity="0.5" />
      <path d="M0,-14 v-5 h8 l-2,2.6 2,2.4 h-8" fill={c.hue} fillOpacity="0.22" />
    </>
  ),
  book: (c) => (
    <>
      <path d="M0,-9 C-6,-13 -14,-12 -16,-10 V9 C-14,7 -6,8 0,11 C6,8 14,7 16,9 V-10 C14,-12 6,-13 0,-9 Z" fill={c.hue} fillOpacity="0.08" />
      <path d="M0,-9 V11" />
      <path d="M-12,-6 h8 M-12,-2 h8 M-12,2 h6 M4,-6 h8 M4,-2 h8 M4,2 h6" strokeOpacity="0.55" />
    </>
  ),
  pencil: (c) => (
    <>
      <g transform="rotate(-32)">
        <path d="M-12,-4 H6 V4 H-12 L-17,0 Z" />
        <path d="M6,-4 L12,0 L6,4" fill={c.hue} fillOpacity="0.18" />
        <path d="M-6,-4 V4 M-1,-4 V4" strokeOpacity="0.45" />
      </g>
      <path d="M10,12 q6,-2 8,-7" strokeOpacity="0.4" />
    </>
  ),
  bag: () => (
    <>
      <path d="M-11,-4 H11 V13 H-11 Z" />
      <path d="M-11,-4 C-11,-9 11,-9 11,-4" strokeOpacity="0.7" />
      <path d="M-6,-9 v-4 a6,4 0 0 1 12,0 v4" />
      <path d="M-5,3 h10 v6 h-10 Z" strokeOpacity="0.7" />
    </>
  ),
  apple: (c) => (
    <>
      <path d="M0,-6 C-5,-10 -13,-6 -12,2 C-11,9 -4,14 0,11 C4,14 11,9 12,2 C13,-6 5,-10 0,-6 Z" fill={c.hue} fillOpacity="0.14" />
      <path d="M0,-6 C0,-9 1,-11 3,-12" />
      <path d="M2,-9 C6,-13 11,-11 10,-8 C8,-6 4,-7 2,-9 Z" fill={c.hue} fillOpacity="0.2" />
    </>
  ),
  bread: (c) => (
    <>
      <path d="M-13,4 C-15,-3 -8,-9 0,-9 C9,-9 15,-3 13,4 L11,11 H-11 Z" fill={c.hue} fillOpacity="0.1" />
      <path d="M-6,-6 L-4,1 M0,-7 v7 M6,-6 L4,1" strokeOpacity="0.55" />
      <path d="M-11,6 H11" strokeOpacity="0.4" />
    </>
  ),
  cake: (c) => (
    <>
      <path d="M-12,2 H12 V11 H-12 Z" fill={c.hue} fillOpacity="0.1" />
      <path d="M-12,2 C-12,-3 -6,-5 0,-5 C6,-5 12,-3 12,2" />
      <path d="M-12,6 q6,-3 12,0 q6,3 12,0" strokeOpacity="0.4" />
      <path d="M0,-5 v-6" />
      <path d="M0,-13 C-2,-15 1,-17 0,-19 C3,-17 3,-14 0,-13 Z" fill={c.hue} fillOpacity="0.5" />
    </>
  ),
  cup: (c) => (
    <>
      <path d="M-9,-6 H7 V6 C7,10 -9,10 -9,6 Z" fill={c.hue} fillOpacity="0.1" />
      <path d="M7,-3 C13,-3 13,5 7,5" />
      <path d="M-10,-9 H8" />
      <path d="M-4,-13 q3,-2 0,-5 M3,-13 q3,-2 0,-5" strokeOpacity="0.5" />
      <path d="M-12,12 H10" strokeOpacity="0.35" />
    </>
  ),
  bowl: () => (
    <>
      <path d="M-13,0 H13 C13,8 6,11 0,11 C-6,11 -13,8 -13,0 Z" />
      <path d="M-8,-1 C-8,-7 -3,-9 1,-7 C4,-6 6,-4 6,-1" strokeOpacity="0.7" />
      <path d="M-14,-3 L-6,-8 M14,-3 L6,-8" strokeOpacity="0.55" />
    </>
  ),
  egg: (c) => (
    <>
      <path d="M0,-12 C6,-12 9,-3 9,2 C9,8 5,11 0,11 C-5,11 -9,8 -9,2 C-9,-3 -6,-12 0,-12 Z" fill={c.hue} fillOpacity="0.12" />
      <path d="M-3,2 q3,-2 6,0" strokeOpacity="0.4" />
    </>
  ),
  car: (c) => (
    <>
      <path d="M-15,4 L-11,-4 H5 L10,4 H15 V9 H-15 Z" fill={c.hue} fillOpacity="0.1" />
      <path d="M-9,-4 L-6,-8 H2 L5,-4" strokeOpacity="0.7" />
      <circle cx="-8" cy="10" r="3" />
      <circle cx="8" cy="10" r="3" />
      <path d="M-15,7 H15" strokeOpacity="0.35" />
    </>
  ),
  bus: (c) => (
    <>
      <rect x="-15" y="-10" width="30" height="19" rx="2.4" fill={c.hue} fillOpacity="0.08" />
      <path d="M-11,-6 h7 v6 h-7 Z M0,-6 h7 v6 h-7 Z" strokeOpacity="0.7" />
      <path d="M-15,4 H15" strokeOpacity="0.4" />
      <circle cx="-8" cy="11" r="2.8" />
      <circle cx="8" cy="11" r="2.8" />
    </>
  ),
  bike: () => (
    <>
      <circle cx="-9" cy="6" r="6" />
      <circle cx="9" cy="6" r="6" />
      <path d="M-9,6 L-3,-5 H5 L9,6 M-3,-5 L3,6 H-9" />
      <path d="M-5,-7 H0" />
      <path d="M5,-5 L7,-9 H11" strokeOpacity="0.7" />
    </>
  ),
  plane: (c) => (
    <>
      <path d="M-16,0 L14,-4 L6,2 L12,4 L2,4 Z" fill={c.hue} fillOpacity="0.12" />
      <path d="M-4,-1 L-9,-9 L-5,-9 L2,-1" />
      <path d="M-16,0 q-4,2 -5,5" strokeOpacity="0.5" />
      <path d="M-18,8 q10,-2 20,0" strokeOpacity="0.3" />
    </>
  ),
  boat: (c) => (
    <>
      <path d="M-14,4 H13 L9,10 H-10 Z" fill={c.hue} fillOpacity="0.12" />
      <path d="M0,4 V-13" />
      <path d="M0,-12 L9,2 H0 Z" fill={c.hue} fillOpacity="0.18" />
      <path d="M0,-9 L-7,2 H0" strokeOpacity="0.7" />
      <path d="M-18,12 q9,-2 18,0 q9,2 18,0" strokeOpacity="0.4" />
    </>
  ),
  train: (c) => (
    <>
      <path d="M-13,-9 H8 V6 H-13 Z" fill={c.hue} fillOpacity="0.08" />
      <path d="M8,-9 L14,-4 V6 H8" />
      <path d="M-9,-5 h5 v5 h-5 Z M-1,-5 h5 v5 h-5 Z" strokeOpacity="0.65" />
      <circle cx="-8" cy="9" r="2.6" />
      <circle cx="4" cy="9" r="2.6" />
      <path d="M-13,6 H14" strokeOpacity="0.4" />
      <path d="M-13,-9 q-4,-4 -6,-3" strokeOpacity="0.45" />
    </>
  ),
  ball: () => (
    <>
      <circle cx="0" cy="0" r="11" />
      <path d="M0,-11 L4,-3 L-4,-3 Z M-11,0 L-3,-4 L-3,4 Z M11,0 L3,-4 L3,4 Z M-6,9 L-3,3 L3,3 L6,9" strokeOpacity="0.6" />
    </>
  ),
  clock: () => (
    <>
      <circle cx="0" cy="0" r="11" />
      <path d="M0,-8 V0 L5,3" />
      <path d="M0,-13 v-2 M0,13 v2 M-13,0 h-2 M13,0 h2" strokeOpacity="0.45" />
    </>
  ),
  phone: (c) => (
    <>
      <rect x="-7" y="-13" width="14" height="26" rx="2.4" fill={c.hue} fillOpacity="0.08" />
      <path d="M-4,-9 h8 v14 h-8 Z" strokeOpacity="0.6" />
      <path d="M-1,-11 h2" strokeOpacity="0.6" />
    </>
  ),
  computer: () => (
    <>
      <rect x="-14" y="-11" width="28" height="18" rx="1.8" />
      <path d="M-8,-7 h16 v10 h-16 Z" strokeOpacity="0.55" />
      <path d="M-3,7 v4 M-8,13 h16" />
    </>
  ),
  tv: () => (
    <>
      <rect x="-14" y="-8" width="28" height="17" rx="2" />
      <path d="M-9,-4 h18 v9 h-18 Z" strokeOpacity="0.5" />
      <path d="M-5,9 l-3,4 M5,9 l3,4" />
    </>
  ),
  coin: (c) => (
    <>
      <circle cx="0" cy="0" r="11" fill={c.hue} fillOpacity="0.12" />
      <circle cx="0" cy="0" r="7" strokeOpacity="0.5" />
      <path d="M-2.6,-4 L0,-0.6 L2.6,-4 M0,-0.6 V4.6 M-2.6,2 H2.6" />
    </>
  ),
  shirt: () => (
    <>
      <path d="M-5,-11 L-11,-8 L-14,-1 L-9,1.4 V12 H9 V1.4 L14,-1 L11,-8 L5,-11 C2,-8 -2,-8 -5,-11 Z" />
      <path d="M-1,-9 L0,-2 L1,-9" strokeOpacity="0.5" />
    </>
  ),
  shoe: () => (
    <>
      <path d="M-14,2 C-14,-3 -7,-4 -3,-2 L6,2 C10,4 14,4 14,8 V10 H-14 Z" />
      <path d="M-12,6 H12" strokeOpacity="0.4" />
      <path d="M-6,-2 L-1,3 M-2,-3 L3,2" strokeOpacity="0.6" />
    </>
  ),
  hat: (c) => (
    <>
      <path d="M-6,-4 C-6,-11 6,-11 6,-4 Z" fill={c.hue} fillOpacity="0.12" />
      <path d="M-13,-3 H13" />
      <path d="M-13,-3 C-13,0 13,0 13,-3" strokeOpacity="0.6" />
      <path d="M-6,-3 H6" strokeOpacity="0.5" />
    </>
  ),
  heart: (c) => (
    <>
      <path d="M0,11 C-6,6 -13,2 -13,-4 C-13,-9 -7,-11 -3,-7 C-1,-5 0,-3 0,-1 C0,-3 1,-5 3,-7 C7,-11 13,-9 13,-4 C13,2 6,6 0,11 Z" fill={c.hue} fillOpacity="0.16" />
    </>
  ),
  smile: (c) => (
    <>
      <circle cx="0" cy="0" r="12" fill={c.hue} fillOpacity="0.08" />
      <circle cx="-4" cy="-3" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="4" cy="-3" r="1.3" fill="currentColor" stroke="none" />
      <path d="M-5,3 C-2,8 2,8 5,3" />
    </>
  ),
  sad: () => (
    <>
      <circle cx="0" cy="0" r="12" />
      <circle cx="-4" cy="-3" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="4" cy="-3" r="1.2" fill="currentColor" stroke="none" />
      <path d="M-5,6 C-2,2 2,2 5,6" />
      <path d="M4,1 C6,4 6,7 4,7 C2,7 2,4 4,1 Z" strokeOpacity="0.6" />
    </>
  ),
  run: (c) => (
    <>
      <circle cx="0" cy="-10" r="4" />
      <path d="M-1,-5 C2,-3 3,1 2,5 L-3,13 M2,1 L7,6 M-1,1 L-6,4" />
      <path d="M-12,-4 H-17 M-11,1 H-16 M-10,6 H-15" stroke={c.hue} strokeOpacity="0.75" />
    </>
  ),
  sleep: (c) => (
    <>
      <path d="M-15,4 H12" />
      <path d="M-15,4 V-3 C-15,-5 -12,-6 -10,-5 L-6,-2 H12" />
      <path d="M-12,-1 H12" strokeOpacity="0.4" />
      <path d="M-2,-9 h6 l-6,6 h6" stroke={c.hue} strokeOpacity="0.9" />
      <path d="M7,-14 h4 l-4,4 h4" stroke={c.hue} strokeOpacity="0.7" />
    </>
  ),
  eat: (c) => (
    <>
      <circle cx="0" cy="3" r="9" fill={c.hue} fillOpacity="0.08" />
      <path d="M-14,-11 V-2 M-11,-11 V-2 M-17,-11 V-2 M-14,-2 V12" />
      <path d="M12,-11 C15,-11 15,-2 12,-2 V12" />
      <path d="M-6,3 H6" strokeOpacity="0.45" />
    </>
  ),
  music: (c) => (
    <>
      <path d="M-4,-9 L8,-12 V6" />
      <path d="M-4,-9 V8" />
      <ellipse cx="-7" cy="9" rx="3.4" ry="2.6" transform="rotate(-18 -7 9)" fill={c.hue} fillOpacity="0.2" />
      <ellipse cx="5" cy="7" rx="3.4" ry="2.6" transform="rotate(-18 5 7)" fill={c.hue} fillOpacity="0.2" />
      <path d="M-16,-6 v14 M-13,-4 v14" strokeOpacity="0.3" />
    </>
  ),
  hospital: (c) => (
    <>
      <path d="M-14,13 V-6 H14 V13" />
      <path d="M-4,-2 h8 v8 h-8 Z" strokeOpacity="0.5" />
      <path d="M0,-9 v6 M-3,-6 h6" stroke={c.hue} />
      <path d="M-14,-6 L-8,-11 H8 L14,-6" strokeOpacity="0.6" />
    </>
  ),
  shop: (c) => (
    <>
      <path d="M-14,-3 H14 V13 H-14 Z" fill={c.hue} fillOpacity="0.07" />
      <path d="M-16,-3 L-13,-11 H13 L16,-3 Z" />
      <path d="M-8,-11 L-7,-3 M0,-11 V-3 M8,-11 L7,-3" strokeOpacity="0.5" />
      <path d="M-4,13 V4 H4 V13" />
    </>
  ),
  road: () => (
    <>
      <path d="M-16,12 C-6,4 -4,-4 0,-13 M16,12 C6,4 4,-4 0,-13" />
      <path d="M0,-6 V-2 M0,2 V6 M0,9 V12" strokeOpacity="0.6" />
      <path d="M-18,13 H18" strokeOpacity="0.3" />
    </>
  ),
  letter: (c) => (
    <>
      <rect x="-14" y="-9" width="28" height="19" rx="1.6" fill={c.hue} fillOpacity="0.07" />
      <path d="M-14,-9 L0,2 L14,-9" />
      <path d="M-14,10 L-4,1 M14,10 L4,1" strokeOpacity="0.4" />
    </>
  ),
  camera: (c) => (
    <>
      <rect x="-14" y="-6" width="28" height="17" rx="2.6" fill={c.hue} fillOpacity="0.07" />
      <circle cx="0" cy="2.4" r="6" />
      <circle cx="0" cy="2.4" r="2.6" strokeOpacity="0.6" />
      <path d="M-8,-6 L-6,-10 H2 L4,-6" />
      <path d="M9,-3 h2.6" strokeOpacity="0.6" />
    </>
  ),
  robot: (c) => (
    <>
      <rect x="-9" y="-6" width="18" height="13" rx="2.4" />
      <path d="M-5,-1 h3 v3 h-3 Z M2,-1 h3 v3 h-3 Z" strokeOpacity="0.6" />
      <path d="M0,-6 V-12 M-3,-12 H3" />
      <path d="M-6,7 v5 M6,7 v5" />
      <path d="M-14,1 H-9 M14,1 H9" stroke={c.hue} strokeOpacity="0.8" />
    </>
  ),
  star: (c) => (
    <>
      <path d="M0,-13 L3.2,-4.2 L12.6,-4 L5,2.4 L8,11.6 L0,6 L-8,11.6 L-5,2.4 L-12.6,-4 L-3.2,-4.2 Z" fill={c.hue} fillOpacity="0.18" />
      <path d="M-13,-10 l.8,-2 .8,2 2,.8 -2,.8 -.8,2 -.8,-2 -2,-.8 Z" fill={c.hue} fillOpacity="0.4" stroke="none" />
    </>
  ),
  flag: (c) => (
    <>
      <path d="M-10,13 V-13" />
      <path d="M-10,-12 C-4,-9 2,-14 10,-11 V0 C2,-3 -4,2 -10,-1 Z" fill={c.hue} fillOpacity="0.2" />
      <path d="M-13,13 H-6" strokeOpacity="0.5" />
    </>
  ),
  umbrella: (c) => (
    <>
      <path d="M-14,-2 C-14,-11 -6,-15 0,-15 C6,-15 14,-11 14,-2 C10,-4 7,-4 4,-2 C2,-4 -2,-4 -4,-2 C-7,-4 -10,-4 -14,-2 Z" fill={c.hue} fillOpacity="0.14" />
      <path d="M0,-15 V6 C0,10 -4,11 -5,8" />
      <path d="M-12,4 l-2,4 M-6,6 l-1,4 M6,6 l1,4 M12,4 l2,4" strokeOpacity="0.5" />
    </>
  ),
  bridge: () => (
    <>
      <path d="M-16,6 C-10,-8 10,-8 16,6" />
      <path d="M-16,6 H16" />
      <path d="M-8,1 V6 M0,-1 V6 M8,1 V6" strokeOpacity="0.5" />
      <path d="M-18,10 q9,-2 18,0 q9,2 18,0" strokeOpacity="0.35" />
    </>
  ),
  fire: (c) => (
    <>
      <path d="M0,-13 C5,-7 9,-4 9,2 C9,8 5,11 0,11 C-5,11 -9,8 -9,2 C-9,-3 -5,-6 -2,-10 C-2,-7 -1,-6 0,-5 C1,-8 1,-11 0,-13 Z" fill={c.hue} fillOpacity="0.16" />
      <path d="M0,2 C2,4 3,6 2,8 C1,10 -2,9 -2,6 C-2,4 -1,3 0,2 Z" strokeOpacity="0.6" />
    </>
  ),
  key: () => (
    <>
      <circle cx="-6" cy="-4" r="5.6" />
      <circle cx="-6" cy="-4" r="2" strokeOpacity="0.6" />
      <path d="M-2,-0.4 L11,12 M7,8 L10,5 M10,11 L13,8" />
    </>
  ),
  gift: (c) => (
    <>
      <rect x="-12" y="-4" width="24" height="15" rx="1.4" fill={c.hue} fillOpacity="0.1" />
      <path d="M-12,2 H12 M0,-4 V11" strokeOpacity="0.6" />
      <path d="M0,-4 C-6,-4 -9,-10 -4,-10 C-1,-10 0,-6 0,-4 Z M0,-4 C6,-4 9,-10 4,-10 C1,-10 0,-6 0,-4 Z" />
    </>
  ),
  map: (c) => (
    <>
      <path d="M-15,-8 L-5,-11 L5,-8 L15,-11 V9 L5,12 L-5,9 L-15,12 Z" fill={c.hue} fillOpacity="0.07" />
      <path d="M-5,-11 V9 M5,-8 V12" strokeOpacity="0.5" />
      <path d="M1,-3 C1,-6 5,-6 5,-3 C5,-1 1,2 1,-3 Z" stroke={c.hue} />
      <circle cx="3" cy="-3.2" r="0.8" fill="currentColor" stroke="none" />
    </>
  ),
  eye: () => (
    <>
      <path d="M-15,0 C-8,-9 8,-9 15,0 C8,9 -8,9 -15,0 Z" />
      <circle cx="0" cy="0" r="4.6" />
      <circle cx="0" cy="0" r="1.8" fill="currentColor" stroke="none" />
      <path d="M-11,-6 L-13,-9 M0,-8 V-11 M11,-6 L13,-9" strokeOpacity="0.55" />
    </>
  ),
  ear: () => (
    <>
      <path d="M-3,-12 C8,-12 11,-2 6,5 C3,9 -2,10 -3,6 C-4,3 -1,2 0,4" />
      <path d="M-1,-7 C4,-7 5,-2 2,2" strokeOpacity="0.55" />
    </>
  ),
  hand: () => (
    <>
      <path d="M-8,12 V0 M-8,0 C-8,-6 -5,-9 -3,-6 M-3,10 V-3 C-3,-8 0,-9 1,-5 M1,10 V-4 C1,-9 4,-9 4,-4 M4,9 V0 C4,-4 7,-4 7,0 V10 C7,14 -3,15 -8,12" />
    </>
  ),
  head: () => (
    <>
      <path d="M-3,-12 C5,-12 9,-5 8,1 C7,6 3,8 -2,8 L-3,13 M-3,8 C-9,7 -11,0 -9,-5 C-7,-10 -1,-12 -3,-12 Z" />
      <circle cx="2" cy="-4" r="1.1" fill="currentColor" stroke="none" />
      <path d="M-6,-2 q3,1.4 5,0" strokeOpacity="0.45" />
    </>
  ),
  tooth: (c) => (
    <>
      <path d="M-9,-8 C-9,-13 9,-13 9,-8 C9,-2 6,1 6,6 C6,11 3,13 2,9 C1,6 0,5 0,5 C0,5 -1,6 -2,9 C-3,13 -6,11 -6,6 C-6,1 -9,-2 -9,-8 Z" fill={c.hue} fillOpacity="0.1" />
    </>
  ),
  doctor: (c) => (
    <>
      <circle cx="0" cy="-9" r="4.4" />
      <path d="M-8,13 C-8,2 -4,-2 0,-2 C4,-2 8,2 8,13" />
      <path d="M-10,-2 H10" strokeOpacity="0.4" />
      <path d="M5,-6 v5 M2.6,-3.6 h5" stroke={c.hue} />
    </>
  ),
  teacher: () => (
    <>
      <circle cx="-2" cy="-8" r="4" />
      <path d="M-9,13 C-9,3 -6,-1 -2,-1 C2,-1 5,3 5,13" />
      <path d="M7,-6 H17 V6 H7 Z" strokeOpacity="0.7" />
      <path d="M9,-3 h6 M9,0 h4" strokeOpacity="0.4" />
    </>
  ),
  city: (c) => (
    <>
      <path d="M-16,13 V-2 H-8 V6 H0 V-8 H8 V13 Z" fill={c.hue} fillOpacity="0.08" />
      <path d="M-14,2 h4 M-14,6 h4 M-6,-0 h4 M2,-4 h4 M2,0 h4 M2,4 h4 M10,2 h4 M10,7 h4" strokeOpacity="0.45" />
      <path d="M-18,13 H18" strokeOpacity="0.3" />
    </>
  ),
  sea: (c) => (
    <>
      <path d="M0,-12 V4" />
      <path d="M0,-11 L8,3 H0 Z" fill={c.hue} fillOpacity="0.16" />
      <path d="M-17,6 q4,-4 8,0 q4,4 8,0 q4,-4 8,0" />
      <path d="M-17,11 q4,-4 8,0 q4,4 8,0 q4,-4 8,0" strokeOpacity="0.5" />
    </>
  ),
  forest: (c) => (
    <>
      <path d="M-11,12 L-11,-2 M-16,-2 L-11,-13 L-6,-2 Z" fill={c.hue} fillOpacity="0.1" />
      <path d="M-16,12 L-16,4 M-19,4 L-16,-5 L-13,4 Z" strokeOpacity="0.7" />
      <path d="M11,12 V1 M6,1 L11,-10 L16,1 Z" fill={c.hue} fillOpacity="0.1" />
      <path d="M0,12 V6 M-2.4,6 L0,1 L2.4,6 Z" strokeOpacity="0.6" />
      <path d="M-18,12 H18" strokeOpacity="0.3" />
    </>
  ),
  night: (c) => (
    <>
      <path d="M3,-12 C-7,-11 -11,-1 -5,5 C0,10 8,8 10,2 C4,4 -1,-3 3,-12 Z" fill={c.hue} fillOpacity="0.15" />
      <path d="M-8,-10 l.9,-2.2 .9,2.2 2.2,.9 -2.2,.9 -.9,2.2 -.9,-2.2 -2.2,-.9 Z" fill={c.hue} fillOpacity="0.4" stroke="none" />
      <path d="M-4,7 l.7,-1.8 .7,1.8 1.8,.7 -1.8,.7 -.7,1.8 -.7,-1.8 -1.8,-.7 Z" fill={c.hue} fillOpacity="0.3" stroke="none" />
      <path d="M-18,13 q10,-6 20,-1 q6,2 12,0" strokeOpacity="0.4" />
    </>
  ),
  sport: (c) => (
    <>
      <circle cx="0" cy="-9" r="4" />
      <path d="M-2,-4 C1,-2 2,2 1,6 L-2,13 M1,2 L6,7 M0,0 L-6,3" />
      <path d="M8,10 C10,6 16,6 16,10" stroke={c.hue} strokeOpacity="0.7" />
    </>
  ),
  farm: (c) => (
    <>
      <path d="M-12,4 V-3 L0,-10 L12,-3 V4 Z" fill={c.hue} fillOpacity="0.1" />
      <path d="M-4,4 V13 H4 V4" />
      <path d="M-12,-3 L0,-10 L12,-3" />
      <path d="M-16,7 h-4 M-16,10 h-4 M-16,13 h-4 M16,7 h4 M16,10 h4 M16,13 h4" strokeOpacity="0.4" />
    </>
  ),
  cold: (c) => (
    <>
      <path d="M6,-13 V6 C6,12 -4,12 -4,6 V-13 Z" />
      <path d="M1,-8 V2 C1,6 1,7 1,7" stroke={c.hue} />
      {[0, 60, 120].map((a) => (
        <g key={a} transform={`rotate(${a} 4 -6)`}>
          <path d="M-6,-6 h-8 M-9,-9 l-3,3" strokeOpacity="0.45" />
        </g>
      ))}
    </>
  ),
  hot: (c) => (
    <>
      <circle cx="0" cy="2" r="7" fill={c.hue} fillOpacity="0.16" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <path key={a} d="M0,-6 V-12" transform={`rotate(${a} 0 2)`} strokeOpacity="0.7" />
      ))}
    </>
  ),
  color: (c) => (
    <>
      <circle cx="-6" cy="-5" r="6" fill={c.hue} fillOpacity="0.22" />
      <circle cx="6" cy="-5" r="6" fill={c.hue} fillOpacity="0.12" />
      <circle cx="0" cy="5" r="6" fill={c.hue} fillOpacity="0.17" />
    </>
  ),
  number: () => (
    <>
      <path d="M-8,-12 L-11,12 M2,-12 L-1,12 M-14,-4 H8 M-15,4 H7" />
    </>
  ),
  time: () => (
    <>
      <circle cx="-2" cy="0" r="10" />
      <path d="M-2,-6 V0 L3,2" />
      <path d="M10,-9 l3,-3 M10,9 l3,3" strokeOpacity="0.4" />
      <path d="M-2,-13 v-2" strokeOpacity="0.5" />
    </>
  ),
  home: (c) => (
    <>
      <path d="M-14,2 L0,-12 L14,2" />
      <path d="M-11,1 V13 H11 V1" />
      <path d="M-4,13 V6 H4 V13" />
      <path d="M-8,-3 C-8,-7 -2,-9 0,-6 C2,-9 8,-7 8,-3" stroke={c.hue} strokeOpacity="0.8" />
    </>
  ),
  mouth: (c) => (
    <>
      <path d="M-11,-1 C-6,-9 6,-9 11,-1 C6,7 -6,7 -11,-1 Z" fill={c.hue} fillOpacity="0.1" />
      <path d="M-8,-0.6 C-4,-4 4,-4 8,-0.6" strokeOpacity="0.55" />
      <path d="M-7,2.4 C-3,4.6 3,4.6 7,2.4" strokeOpacity="0.55" />
    </>
  ),
  nose: () => (
    <>
      <path d="M-2,-12 C-2,-6 -5,-2 -5,3 C-5,7 -2,8 1,8 C4,8 5,6 4,4" />
      <path d="M-9,4 C-6,6 -1,6 2,4" strokeOpacity="0.45" />
      <circle cx="-6" cy="5" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  foot: () => (
    <>
      <path d="M-6,-12 C-6,-4 -9,0 -9,5 C-9,10 -4,12 2,11 C9,10 12,6 10,2 C8,-2 4,-4 3,-12 Z" />
      <path d="M-7,2 C-4,3 1,3 4,1" strokeOpacity="0.4" />
      <path d="M8,6 l3,2 M8,2 l3.4,0" strokeOpacity="0.5" />
    </>
  ),
  hair: () => (
    <>
      <path d="M-11,6 C-13,-3 -6,-12 1,-11 C9,-10 13,-4 12,4 C10,-1 6,-4 2,-4 C-3,-4 -7,0 -11,6 Z" fill="currentColor" fillOpacity="0.14" />
      <path d="M-9,4 C-6,0 -2,-2 2,-2 M-6,7 C-3,3 1,1 5,1" strokeOpacity="0.45" />
    </>
  ),
  police: (c) => (
    <>
      <circle cx="0" cy="-6" r="4.2" />
      <path d="M-8,13 C-8,4 -4,0 0,0 C4,0 8,4 8,13" />
      <path d="M-9,-11 H9 L7,-6 H-7 Z" fill={c.hue} fillOpacity="0.18" />
      <path d="M-2.4,-9.4 h4.8 v2.6 h-4.8 Z M0,-13 v1.6" strokeOpacity="0.6" />
      <path d="M6,4 v4 M3.4,6 h5.2" stroke={c.hue} />
    </>
  ),
  cook: (c) => (
    <>
      <circle cx="-1" cy="-8" r="4" />
      <path d="M-8,13 C-8,3 -5,-1 -1,-1 C3,-1 6,3 6,13" />
      <path d="M-7,-13 C-7,-17 5,-17 5,-13 Z" fill={c.hue} fillOpacity="0.18" />
      <path d="M-8,-3 H7" strokeOpacity="0.4" />
      <path d="M8,-4 H13 M8,-1 H15 M8,2 H13" strokeOpacity="0.5" />
    </>
  ),
  driver: (c) => (
    <>
      <circle cx="-1" cy="-7" r="3.8" />
      <path d="M-7,10 C-7,2 -4,-1 -1,-1 C2,-1 5,2 5,10" />
      <path d="M-9,4 H9 L7,9 H-7 Z" strokeOpacity="0.7" />
      <circle cx="-5" cy="10" r="1.8" />
      <circle cx="5" cy="10" r="1.8" />
      <path d="M3,-3 H9" stroke={c.hue} strokeOpacity="0.8" />
    </>
  ),
  farmer: (c) => (
    <>
      <circle cx="0" cy="-6" r="4" />
      <path d="M-8,13 C-8,3 -4,-1 0,-1 C4,-1 8,3 8,13" />
      <path d="M-9,-8 H9 L6,-12 H-6 Z" fill={c.hue} fillOpacity="0.18" />
      <path d="M9,-6 L14,4 M11,-8 L16,2" strokeOpacity="0.55" />
    </>
  ),
  idea: (c) => (
    <>
      <path d="M0,-13 C6,-13 10,-8 10,-3 C10,2 6,4 5,8 H-5 C-6,4 -10,2 -10,-3 C-10,-8 -6,-13 0,-13 Z" fill={c.hue} fillOpacity="0.16" />
      <path d="M-5,9.4 H5 M-4,12 H4" strokeOpacity="0.6" />
      <path d="M-3,-1 q3,2 6,0" strokeOpacity="0.45" />
      <path d="M10,-11 l2.6,-2 M-10,-11 l-2.6,-2 M0,-16 v-2" stroke={c.hue} strokeOpacity="0.7" />
    </>
  ),
  question: (c) => (
    <>
      <path d="M-7,-4 C-7,-12 7,-13 8,-4 C9,1 2,1 1,6" />
      <circle cx="1" cy="11" r="1.6" fill={c.hue} fillOpacity="0.8" />
      <path d="M-13,12 h6 M6,12 h7" strokeOpacity="0.3" />
    </>
  ),
  plan: (c) => (
    <>
      <rect x="-11" y="-12" width="22" height="24" rx="1.6" fill={c.hue} fillOpacity="0.07" />
      <path d="M-7,-7 H7 M-7,-2.4 H7 M-7,2.2 H3" strokeOpacity="0.5" />
      <path d="M-9,-2.4 l2,2.2 l3.4,-3.6" stroke={c.hue} />
      <path d="M-9,2.2 l2,2.2" stroke={c.hue} strokeOpacity="0.6" />
    </>
  ),
  storm: (c) => (
    <>
      <path d="M-11,-4 C-16,-4 -16,-11 -9,-11 C-8,-17 1,-17 4,-12 C9,-14 14,-10 12,-5 C15,-4 14,0 10,0 L-10,0 C-13,0 -14,-4 -11,-4 Z" />
      <path d="M0,2 L-3,8 H1 L-2,14 L5,6 H1 L4,2 Z" fill={c.hue} fillOpacity="0.7" />
      <path d="M-8,5 l-1,4 M8,5 l1,4" strokeOpacity="0.45" />
    </>
  ),
  body: () => (
    <>
      <circle cx="0" cy="-10" r="4.4" />
      <path d="M0,-6 V6 M0,-2 L-8,2 M0,-2 L8,2 M0,6 L-5,14 M0,6 L5,14" />
    </>
  ),
  garden: (c) => (
    <>
      <path d="M-16,13 H16" strokeOpacity="0.4" />
      <path d="M-8,13 V2 M-8,6 C-12,5 -13,1 -11,-2 M-8,8 C-4,7 -3,3 -5,0" strokeOpacity="0.8" />
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="-8" cy="-6" rx="2.6" ry="4.4" transform={`rotate(${a} -8 0)`} fill={c.hue} fillOpacity="0.16" />
      ))}
      <circle cx="-8" cy="0" r="2" />
      <path d="M8,13 V4 M4,4 C4,-2 12,-2 12,4 Z" strokeOpacity="0.7" />
    </>
  ),
};

const FALLBACK = ["mountain", "wave", "cloud", "tree", "moon", "flower", "bird", "boat", "sea", "night"];

/* ------------------------------------------------------------------ */
/* 释义 → 题材                                                         */
/* ------------------------------------------------------------------ */

const RULES: [string, string[]][] = [
  ["cat", ["猫"]],
  ["dog", ["狗", "犬"]],
  ["pig", ["猪"]],
  ["cow", ["牛", "奶牛"]],
  ["sheep", ["羊"]],
  ["horse", ["马"]],
  ["rabbit", ["兔"]],
  ["panda", ["熊猫"]],
  ["tiger", ["虎", "狮", "豹"]],
  ["monkey", ["猴"]],
  ["elephant", ["象"]],
  ["bear", ["熊"]],
  ["snake", ["蛇", "龙"]],
  ["mouse", ["鼠"]],
  ["butterfly", ["蝴蝶", "蜻蜓", "翅膀", "飞蛾"]],
  ["bee", ["蜜蜂", "蜂"]],
  ["bird", ["鸟", "鸡", "鸭", "鹅", "鹰", "鸽", "燕", "孔雀", "企鹅", "羽毛"]],
  ["fish", ["鱼", "虾", "蟹", "鲸", "海豚"]],
  ["forest", ["森林", "树林", "丛林"]],
  ["tree", ["树", "木", "松", "柳", "竹"]],
  ["flower", ["花", "玫瑰", "莲", "荷"]],
  ["leaf", ["叶", "草", "植物", "种子", "苗"]],
  ["garden", ["花园", "公园", "菜园", "果园", "农场"]],
  ["farm", ["农", "牧场", "谷仓", "田地"]],
  ["sea", ["海", "洋", "沙滩", "岛", "帆", "港口"]],
  ["wave", ["水", "河", "湖", "波", "浪", "游泳", "洗澡", "喝", "饮", "饮料", "汁", "汤"]],
  ["mountain", ["山", "峰", "丘", "石", "岩", "谷", "洞"]],
  ["cloud", ["云"]],
  ["rain", ["雨", "淋"]],
  ["snow", ["雪", "冰", "霜"]],
  ["wind", ["风", "吹"]],
  ["cold", ["冷", "寒", "凉", "冻"]],
  ["hot", ["热", "烫", "暖", "温度", "度"]],
  ["sun", ["太阳", "阳光", "日", "晴", "晒"]],
  ["moon", ["月亮", "月", "月球"]],
  ["night", ["夜", "晚", "晚上", "午夜"]],
  ["star", ["星", "明星"]],
  ["time", ["时间", "钟", "点", "小时", "分钟", "刻", "早", "迟", "准时"]],
  ["clock", ["表", "钟表", "闹钟", "手表"]],
  ["person", ["人", "男", "女", "孩子", "男孩", "女孩", "少年", "成人"]],
  ["family", ["家庭", "家人", "父", "母", "爸", "妈", "哥", "姐", "弟", "妹", "爷爷", "奶奶", "叔", "姨", "亲"]],
  ["doctor", ["医生", "护士", "医院", "病", "药", "治", "健康"]],
  ["teacher", ["老师", "教师", "教", "课", "黑板", "讲"]],
  ["body", ["身体", "胳膊", "腿", "肩", "背", "腰", "膝", "脚", "足"]],
  ["head", ["头", "脸", "面", "脑", "发", "鼻"]],
  ["eye", ["眼", "看", "见", "瞧", "望", "观察"]],
  ["ear", ["耳", "听", "闻"]],
  ["hand", ["手", "指", "拿", "抓", "握", "帮", "推", "拉"]],
  ["tooth", ["牙", "齿", "咬"]],
  ["heart", ["心", "爱", "喜欢", "想念", "感情", "友谊", "友好"]],
  ["smile", ["笑", "微笑", "高兴", "快乐", "开心", "愉快", "幸福"]],
  ["sad", ["哭", "伤心", "难过", "悲", "生气", "怒", "害怕", "怕", "担心", "着急", "哭"]],
  ["sleep", ["睡", "床", "梦", "休息", "困", "躺"]],
  ["eat", ["吃", "餐", "饭", "食物", "饿", "尝", "味道"]],
  ["bowl", ["碗", "米饭", "面条", "粥", "筷"]],
  ["cup", ["杯", "茶", "咖啡", "牛奶", "水杯"]],
  ["bread", ["面包", "糕点", "饼干", "三明治", "汉堡"]],
  ["cake", ["蛋糕", "生日", "甜", "糖", "巧克力", "冰激凌", "冰淇淋"]],
  ["apple", ["苹果", "水果", "香蕉", "橙", "梨", "葡萄", "桃", "西瓜", "草莓", "柠檬"]],
  ["egg", ["蛋", "鸡蛋"]],
  ["car", ["汽车", "小车", "开车", "出租"]],
  ["bus", ["公共汽车", "公交车", "巴士", "校车"]],
  ["bike", ["自行车", "骑", "踏板"]],
  ["plane", ["飞机", "航班", "机场", "飞"]],
  ["boat", ["船", "帆船", "轮船", "划"]],
  ["train", ["火车", "地铁", "列车", "车站", "铁路"]],
  ["road", ["路", "街", "道路", "马路", "交通", "方向", "桥"]],
  ["city", ["城市", "镇", "楼", "建筑", "大厦", "街道"]],
  ["home", ["家", "房子", "房屋", "住", "居"]],
  ["house", ["屋", "房间", "门", "窗", "厨房", "浴室", "客厅", "卧室"]],
  ["shop", ["商店", "超市", "买", "卖", "购物", "市场", "店", "便宜", "贵", "钱", "价格"]],
  ["book", ["书", "读", "阅读", "故事", "小说", "词典", "单词", "页", "图书馆", "笔记", "单元", "课文"]],
  ["pencil", ["笔", "铅笔", "钢笔", "写", "画", "签字", "作文"]],
  ["bag", ["书包", "包", "箱", "袋"]],
  ["school", ["学校", "上学", "教室", "校园", "班级", "年级", "同学", "学生", "考试", "作业", "教师", "大学", "课"]],
  ["letter", ["信", "邮件", "信封", "邮", "寄", "明信片"]],
  ["phone", ["电话", "手机", "打", "拨", "号码"]],
  ["computer", ["电脑", "计算机", "网络", "上网", "网站", "程序", "软件"]],
  ["tv", ["电视", "节目", "屏幕", "影"]],
  ["camera", ["相机", "照片", "拍照", "摄像"]],
  ["robot", ["机器人", "机器", "人工智能"]],
  ["music", ["音乐", "歌", "唱", "乐器", "钢琴", "吉他", "舞", "鼓"]],
  ["sport", ["运动", "跑", "跳", "走", "踢", "比赛", "锻炼", "操", "爬"]],
  ["ball", ["球", "足球", "篮球", "乒乓", "排球", "网球"]],
  ["run", ["奔", "赶", "快速", "冲"]],
  ["shirt", ["衣服", "衬衫", "上衣", "裙", "裤", "穿", "外套"]],
  ["shoe", ["鞋", "袜", "靴"]],
  ["hat", ["帽", "头巾", "围巾", "手套"]],
  ["umbrella", ["伞", "遮"]],
  ["gift", ["礼物", "送", "赠", "庆祝", "节日", "圣诞", "新年"]],
  ["key", ["钥匙", "锁", "开", "关"]],
  ["map", ["地图", "旅行", "旅游", "地址", "位置", "在哪"]],
  ["flag", ["旗", "国家", "国"]],
  ["coin", ["钱", "币", "硬币", "价格", "贵", "便宜", "付", "银行", "存钱", "工资", "花费"]],
  ["color", ["颜色", "红", "黄", "蓝", "绿", "黑", "白", "紫", "粉", "灰", "棕", "橙"]],
  ["number", ["数", "几", "多少", "第一", "第二", "第三", "百", "千", "万", "半"]],
  ["bridge", ["桥", "渡"]],
  ["fire", ["火", "烧", "燃", "热"]],
  ["hospital", ["医院", "诊所", "看病"]],
  ["hot", ["夏天", "热"]],
  ["mouth", ["嘴", "唇", "说话", "交谈", "聊天", "发音"]],
  ["nose", ["鼻"]],
  ["foot", ["脚", "足", "袜", "步行"]],
  ["hair", ["头发", "发型", "胡子"]],
  ["police", ["警察", "消防", "小偷", "安全", "警车"]],
  ["cook", ["厨师", "烹饪", "做菜", "厨房", "煮", "炒"]],
  ["driver", ["司机", "驾驶", "开车", "出租车"]],
  ["farmer", ["农民", "耕种", "庄稼", "收成"]],
  ["idea", ["想法", "主意", "观点", "认为", "觉得", "思考", "发明", "创造", "聪明"]],
  ["question", ["问题", "疑问", "询问", "提问", "追问", "如果", "是否", "难道"]],
  ["plan", ["计划", "打算", "安排", "规则", "规章", "清单", "名单", "表格", "名单"]],
  ["storm", ["暴风雨", "雷", "闪电", "台风", "飓风", "风暴"]],
  ["snow", ["雪人", "下雪"]],
  ["cloud", ["雾", "阴天"]],
  ["apple", ["胡萝卜", "南瓜", "蔬菜", "萝卜", "土豆", "西红柿"]],
  ["dog", ["狐狸", "狼"]],
  ["horse", ["长颈鹿", "驴", "骆驼"]],
  ["eat", ["美味", "可口", "好吃", "刀", "叉", "勺", "餐", "牛肉", "饺子", "饥饿"]],
  ["bowl", ["饺子", "面条", "米饭", "汤"]],
  ["city", ["中国", "美国", "英国", "加拿大", "澳大利亚", "巴黎", "法国", "日本", "国家", "首都"]],
  ["home", ["村庄", "村子", "乡下", "旅馆", "酒店", "住处"]],
  ["shop", ["餐馆", "饭店", "餐厅", "咖啡厅", "商场"]],
  ["tv", ["电影", "节目", "动画", "新闻"]],
  ["book", ["报纸", "杂志", "例子", "课本", "作业", "练习册"]],
  ["gift", ["节日", "感恩节", "圣诞", "生日", "礼物", "假期", "红包", "分享", "庆祝"]],
  ["time", ["周末", "早上", "上午", "下午", "中午", "晚上", "星期", "月", "年", "季节", "春", "夏", "秋", "冬", "假"]],
  ["school", ["同班", "同学", "班级", "课", "学", "教", "考试", "成绩", "大学", "中学", "小学"]],
  ["person", ["成年", "邻居", "团队", "成员", "人们", "大家", "自己", "别人", "朋友", "婴儿", "宝宝", "青年", "老人", "名字", "姓名", "每个人"]],
  ["music", ["大声", "安静", "声音", "响", "叫", "喊"]],
  ["star", ["重要", "鼓舞", "优秀", "棒", "成功", "梦想", "希望"]],
  ["run", ["开始", "结束", "完成", "继续", "保持", "努力", "勤奋", "忙", "快"]],
  ["doctor", ["流感", "感冒", "发烧", "疼", "受伤", "健康", "锻炼"]],
  ["rain", ["湿", "潮"]],
  ["mountain", ["景色", "风景", "自然", "瀑布", "山谷"]],
  ["tree", ["竹", "根", "森林", "树", "叶", "植物"]],
  ["number", ["小", "大", "多", "少", "两", "都", "一些", "许多", "一半", "第一"]],
];

const CACHE = new Map<string, string>();

/** 依据中文释义猜题材；没有命中时按词形散列取一幅山水。 */
export function pickMotif(word: string, zh = ""): string {
  const key = `${word}\u0000${zh}`;
  const hit = CACHE.get(key);
  if (hit) return hit;
  const resolved = matchMotif(zh) || FALLBACK[hash(word.toLowerCase()) % FALLBACK.length];
  const safe = M[resolved] ? resolved : "mountain";
  CACHE.set(key, safe);
  return safe;
}

/** 去掉「（女子名）」这类括注，只留释义主体。 */
function cleanGloss(zh: string): string {
  return zh.replace(/[（(][^）)]*[）)]/g, "").replace(/\b[a-zA-Z]+\./g, "");
}

function matchMotif(zh: string): string {
  if (!zh) return "";
  if (/[（(][^）)]*(名|姓|地名)[^）)]*[）)]/.test(zh)) return "person";
  const text = cleanGloss(zh).trim();
  if (!text) return "";
  let best = "";
  let bestLen = 0;
  for (const [name, keys] of RULES) {
    for (const k of keys) {
      if (k && k.length > bestLen && text.includes(k)) {
        best = name;
        bestLen = k.length;
      }
    }
  }
  return best;
}

/** 一条起伏的山脊线（0..100 坐标系）。 */
function ridge(rand: () => number, base: number, amp: number, steps = 7): string {
  const pts: [number, number][] = [];
  let y = base - rand() * amp * 0.5;
  for (let i = 0; i <= steps; i++) {
    const x = (100 / steps) * i;
    y += (rand() - 0.55) * amp;
    y = Math.min(base + amp * 0.9, Math.max(base - amp * 1.6, y));
    pts.push([x, y]);
  }
  let d = `M0,100 L0,${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, py] = pts[i];
    const [px, ppy] = pts[i - 1];
    const cx = (px + x) / 2;
    d += ` Q${px.toFixed(1)},${ppy.toFixed(1)} ${cx.toFixed(1)},${((ppy + py) / 2).toFixed(1)}`;
    d += ` Q${x.toFixed(1)},${py.toFixed(1)} ${x.toFixed(1)},${py.toFixed(1)}`;
  }
  d += " L100,100 Z";
  return d;
}

export function WordArt({
  word,
  zh = "",
  hue,
  className = "",
}: {
  word: string;
  zh?: string;
  hue: string;
  className?: string;
}) {
  const seed = hash(word.toLowerCase());
  const rand = rng(seed);
  const ink = INKS[seed % INKS.length];
  const sky = 22 + rand() * 10;
  const sun = { x: 14 + rand() * 70, y: 14 + rand() * 18, r: 5 + rand() * 5 };
  const layers = [0.1, 0.16, 0.24].map((op, i) => ({
    d: ridge(rng(seed + i * 7919), 74 + i * 8, 10 + i * 4),
    op,
  }));
  const uid = `w${(seed % 99991).toString(36)}`;
  const motif = pickMotif(word, zh);
  const draw = M[motif];
  const tilt = (rand() - 0.5) * 6;
  const scale = 0.92 + rand() * 0.14;

  return (
    <svg className={`word-art ${className}`} viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id={`${uid}-paper`} cx="50%" cy="8%" r="105%">
          <stop offset="0%" stopColor="#f6f0e2" />
          <stop offset="58%" stopColor="#f0e8d9" />
          <stop offset="100%" stopColor="#e5dbc9" />
        </radialGradient>
        <linearGradient id={`${uid}-mist`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f8f3e8" stopOpacity="0" />
          <stop offset="50%" stopColor="#f8f3e8" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#f8f3e8" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${uid}-disc`} cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor="#fffaf0" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#f7efdf" stopOpacity="0.55" />
        </radialGradient>
        <filter id={`${uid}-soft`} x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="1.2" />
        </filter>
        <clipPath id={`${uid}-circle`}>
          <circle cx="50" cy="38" r="26" />
        </clipPath>
      </defs>

      <rect width="100" height="100" fill={`url(#${uid}-paper)`} />

      {/* 日／月 */}
      <circle cx={sun.x} cy={sun.y} r={sun.r} fill={hue} opacity="0.15" />
      <circle cx={sun.x} cy={sun.y} r={sun.r * 0.5} fill={hue} opacity="0.2" />

      {/* 远山 */}
      {layers.map((l, i) => (
        <path key={i} d={l.d} fill={ink} opacity={l.op} filter={i === 0 ? `url(#${uid}-soft)` : undefined} />
      ))}

      {/* 云带 */}
      <rect x="-10" y={sky + 20} width="120" height="14" fill={`url(#${uid}-mist)`} />

      {/* 月洞窗：题材小景 */}
      <g clipPath={`url(#${uid}-circle)`}>
        <circle cx="50" cy="38" r="26" fill={`url(#${uid}-disc)`} />
        <g
          transform={`translate(50 38) rotate(${tilt.toFixed(1)}) scale(${scale.toFixed(2)})`}
          stroke={ink}
          strokeWidth="1.45"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          color={ink}
        >
          {draw ? draw({ ink, hue }) : null}
        </g>
      </g>
      <circle cx="50" cy="38" r="26" fill="none" stroke={ink} strokeOpacity="0.26" strokeWidth="0.5" />
      <circle cx="50" cy="38" r="27.8" fill="none" stroke={ink} strokeOpacity="0.1" strokeWidth="0.35" />

      {/* 水面 */}
      <path d="M0,84 h100" stroke={ink} strokeOpacity="0.12" strokeWidth="0.5" />
      {Array.from({ length: 3 }).map((_, i) => {
        const y = 88 + i * 4;
        const w = 14 + ((seed >> (i + 2)) % 22);
        const x = 10 + ((seed >> (i + 5)) % 46);
        return (
          <path
            key={i}
            d={`M${x},${y} q${w / 4},-1.2 ${w / 2},0 t${w / 2},0`}
            fill="none"
            stroke={ink}
            strokeOpacity={0.14 + i * 0.03}
            strokeWidth="0.5"
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}
