import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { playFile } from "../lib/sound";
import { store } from "../store/store";

const BASE = import.meta.env.BASE_URL;

const TIERS = [
  { amount: 5, src: `${BASE}brand/sponsor-5.png`, note: "一杯热豆浆", sub: "清晨的第一页" },
  { amount: 10, src: `${BASE}brand/sponsor-10.png`, note: "一杯咖啡", sub: "熬夜改稿的那盏灯" },
  { amount: 20, src: `${BASE}brand/sponsor-20.png`, note: "一顿午饭", sub: "给作者补一天的力气" },
];

/** Warm the QR files so the panel never shows a hole while it animates in. */
function preload() {
  TIERS.forEach((t) => {
    const img = new Image();
    img.src = t.src;
  });
}

export function Sponsor({ open, rounds, onClose }: { open: boolean; rounds: number; onClose: () => void }) {
  /** Kept mounted through the exit animation; `out` drives the leaving classes. */
  const [phase, setPhase] = useState<"in" | "out">("in");
  const [mounted, setMounted] = useState(open);
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const sfx = () => store.get().settings.sfx;

  useEffect(() => {
    if (open) {
      preload();
      setMounted(true);
      setPhase("in");
      if (sfx()) void playFile("twinkle.mp3", 0.34);
    }
  }, [open]);

  const dismiss = () => {
    if (phase === "out") return;
    setPhase("out");
    if (sfx()) void playFile("page.mp3", 0.34);
    window.setTimeout(() => {
      setMounted(false);
      onClose();
    }, 300);
  };

  useEffect(() => {
    if (!open || !mounted) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        dismiss();
      }
      if (e.key === "Tab" && panel.current) {
        const f = panel.current.querySelectorAll<HTMLElement>('button,[href],[tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    document.documentElement.classList.add("is-locked");
    requestAnimationFrame(() => closeRef.current?.focus({ preventScroll: true }));
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("is-locked");
      prev?.focus?.({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mounted]);

  if (!mounted) return null;

  return (
    <div className={`sponsor-root ${phase === "out" ? "is-out" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && dismiss()}>
      <div ref={panel} className="sponsor" role="dialog" aria-modal="true" aria-labelledby="sponsor-title" aria-describedby="sponsor-lede">
        <button ref={closeRef} className="icon-btn sponsor-close" onClick={dismiss} aria-label="关闭">
          <X size={19} />
        </button>

        <div className="sponsor-lantern" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>

        <p className="sponsor-eyebrow">开源赞助 · 全凭心意</p>
        <h2 className="sponsor-title" id="sponsor-title">
          留一盏灯，
          <br />
          给下一个清晨。
        </h2>

        <div className="sponsor-lede" id="sponsor-lede">
          <p>
            雅词的 7,298 张插画、7,298 段英音，还有每一行代码，都是从备课与批改之间一点点挤出来的。这里没有广告、没有会员、没有一句「升级解锁」。
          </p>
          <p>
            你已经在这里走完 <b>{rounds > 0 ? rounds : 7}</b> 轮学习。如果它曾在你困倦的夜里帮上一点忙，可以请作者喝一杯热的——名字不会出现在任何页面上，但会变成新的插画、更准的释义，和某个学生打开它时的那一段开机动画。
          </p>
        </div>

        <ul className="sponsor-tiers">
          {TIERS.map((t) => (
            <li key={t.amount} className="sponsor-tier">
              <img src={t.src} alt={`微信赞助 ${t.amount} 元收款码`} decoding="async" />
              <span className="sponsor-tier-text">
                <b>{t.note}</b>
                <small>{t.sub}</small>
              </span>
            </li>
          ))}
        </ul>

        <p className="sponsor-hint">微信「扫一扫」任选其一，金额已固定，无需填写</p>

        <div className="sponsor-actions">
          <button className="btn btn-primary sponsor-ok" onClick={dismiss}>
            合上这一页，继续背词
          </button>
        </div>

        <p className="sponsor-foot">赞助不换取任何功能 · 不赞助，也能一直用到最后一个词</p>
      </div>
    </div>
  );
}
