import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BOOKS, DEFAULT_BOOK, bookById } from "../atlas/books";
import { store, useStore } from "../store/store";
import { ChevronDown, Layers } from "lucide-react";

/**
 * 顶栏「词书」下拉：点开即换书，整套图鉴与学习进度一起切。
 * 桌面端挂在导航栏「我的」右边；手机端挂在底部导航最后一项，弹出为底部卡片。
 */
export function BookMenu({ variant = "top" }: { variant?: "top" | "tab" }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement | null>(null);
  const book = useStore((s) => s.settings.book);
  const cur = bookById(book ?? DEFAULT_BOOK);
  const sheet = variant === "tab";

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (wrap.current?.contains(el) || el.closest(".book-menu-pop")) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (id: string) => {
    setOpen(false);
    if (id === cur.id) return;
    store.settings({ book: id, startLevel: 0 });
    if (location.hash.includes("#/atlas/") || location.hash.includes("#/learn")) location.hash = "#/atlas";
  };

  const popover = (
    <>
      <div className="book-menu-scrim" onClick={() => setOpen(false)} />
      <div className={`book-menu-pop ${sheet ? "is-sheet" : ""}`} role="menu" aria-label="选择词书">
        <p className="book-menu-title">
          换一本词书 <small>图鉴与学习记录各自独立</small>
        </p>
        <div className="book-menu-list">
          {BOOKS.map((b) => {
            const on = b.id === cur.id;
            return (
              <button
                key={b.id}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                className={`book-menu-item ${on ? "is-on" : ""}`}
                onClick={() => pick(b.id)}
              >
                <span className="book-seal" aria-hidden="true">
                  {b.seal}
                </span>
                <span className="book-text">
                  <b>{b.label}</b>
                  <small>{b.note}</small>
                  <em>
                    {b.words.toLocaleString()} 词 · {b.stages} 关
                  </em>
                </span>
                <span className="book-state">{on ? "在读" : "切换"}</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  return (
    <div className={`book-menu book-menu--${variant} ${open ? "is-open" : ""}`} ref={wrap}>
      <button
        type="button"
        className={`book-menu-btn ${sheet ? "book-menu-btn--tab" : ""}`}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`切换词书，当前 ${cur.label}`}
      >
        {sheet && <Layers size={22} strokeWidth={1.7} />}
        <span className="book-menu-cur">词书</span>
        {!sheet && <span className="book-menu-now">{cur.short}</span>}
        {!sheet && <ChevronDown size={14} className="book-menu-caret" />}
      </button>

      {open && (sheet ? createPortal(popover, document.body) : popover)}
    </div>
  );
}
