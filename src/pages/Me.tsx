import { Download, FileSpreadsheet, RotateCcw, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BOOKS, DEFAULT_BOOK } from "../atlas/books";
import { useAtlas } from "../atlas/context";
import { busyWindow, curveHeadline, leakWords, paceTrend, retentionCurve, stabilityBuckets } from "../lib/insight";
import { go } from "../lib/router";
import { exportAnkiCsv } from "../store/anki";
import { SPELL_ERROR_LABELS, SPELL_ERROR_TIPS } from "../lib/spelling-errors";
import { applySpellSetting, buildSession, leechIds, takeLeeches } from "../store/session";
import { isMastered } from "../store/srs";
import {
  clearKnown,
  dayKey,
  exportBackup,
  importBackup,
  resetProgress,
  SPELL_ERROR_KINDS,
  store,
  useStore,
  type Progress,
  type Settings,
} from "../store/store";
import { Heatmap } from "../ui/Heatmap";
import { OfflinePacks } from "../ui/OfflinePacks";
import { toast } from "../ui/Toast";
import "../styles/me-extras.css";
import { streakOf } from "./Today";

export function Me({ privateAvailable }: { privateAvailable: boolean }) {
  const atlas = useAtlas();
  const progress = useStore((s) => s.progress);
  const settings = useStore((s) => s.settings);
  const saveError = useStore((s) => s.saveError);
  const file = useRef<HTMLInputElement>(null);
  const [customDaily, setCustomDaily] = useState(() => String(settings.dailyNew));
  useEffect(() => {
    setCustomDaily(String(settings.dailyNew));
  }, [settings.dailyNew]);

  const stats = useMemo(() => {
    const cards = Object.values(progress.cards);
    const days = Object.values(progress.days);
    const r = days.reduce((n, d) => n + d.r, 0);
    const c = days.reduce((n, d) => n + d.c, 0);
    const t = days.reduce((n, d) => n + d.t, 0);
    const now = Date.now();
    const forecast = Array.from({ length: 7 }, (_, i) => {
      const end = new Date();
      end.setHours(23, 59, 59, 999);
      end.setDate(end.getDate() + i);
      const start = new Date(end);
      start.setHours(0, 0, 0, 0);
      return cards.filter((x) => (i === 0 ? x.due <= end.getTime() : x.due >= start.getTime() && x.due <= end.getTime())).length;
    });
    void now;
    const produced = Object.values(progress.pcards ?? {}).filter(isMastered).length;
    return {
      learned: cards.length,
      mastered: cards.filter(isMastered).length,
      produced,
      reviews: r,
      accuracy: r ? Math.round((c / r) * 100) : 0,
      minutes: Math.round(t / 60),
      forecast,
    };
  }, [progress]);

  const set = (patch: Partial<Settings>) => store.settings(patch);
  const download = () => {
    const blob = new Blob([exportBackup()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `word-atlas-backup-${dayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const downloadAnki = () => {
    const { csv, count } = exportAnkiCsv(atlas, progress);
    if (!count) return toast("还没有已学或收藏的词，先去学几个吧。", "warn");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `word-atlas-anki-${dayKey()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast(`已导出 ${count} 个词（Anki CSV）`, "ok");
  };
  const restore = async (f: File) => {
    if (f.size > 30 * 1024 * 1024) return toast("文件太大，不像是学习备份。", "warn");
    const existing = Object.keys(store.get().progress.cards).length;
    if (existing && !confirm(`导入备份会覆盖当前 ${existing} 个词的学习记录，确定继续？`)) return;
    const r = importBackup(await f.text());
    toast(r.ok ? `已恢复 ${r.cards} 个词的记忆` : r.error, r.ok ? "ok" : "warn");
  };
  const maxF = Math.max(1, ...stats.forecast);
  const leeches = useMemo(() => leechIds(progress).size, [progress]);
  const startLeaks = (ids: string[]) => {
    const usable = ids.filter((id) => atlas.byId.has(id));
    if (!usable.length) return;
    const { settings: current } = store.get();
    const session = buildSession(atlas, applySpellSetting(atlas, progress, current), current, { ids: usable, reviewOnly: true });
    if (!session.steps.length) return;
    store.progress((p) => ({ ...p, session }));
    go({ page: "learn" });
  };

  const startHardWords = () => {
    const ids = takeLeeches(progress, 10);
    if (!ids.length) return;
    const { settings: current } = store.get();
    const tidied = applySpellSetting(atlas, progress, current);
    const session = buildSession(atlas, tidied, current, { ids, reviewOnly: true });
    if (!session.steps.length) return;
    store.progress((p) => ({ ...p, session }));
    go({ page: "learn" });
  };

  return (
    <div className="page me">
      <header className="page-head">
        <p className="eyebrow">我的</p>
        <h1 className="display">你的星空</h1>
      </header>

      <dl className="stat-strip">
        <div>
          <dt>连续学习</dt>
          <dd>
            {streakOf(progress.days)}
            <small>天</small>
          </dd>
        </div>
        <div>
          <dt>已点亮</dt>
          <dd>{stats.learned.toLocaleString()}</dd>
        </div>
        <div>
          <dt>认得</dt>
          <dd>{stats.mastered.toLocaleString()}</dd>
        </div>
        <div>
          <dt>会用</dt>
          <dd>{stats.produced.toLocaleString()}</dd>
        </div>
        <div>
          <dt>首次正确率</dt>
          <dd>
            {stats.accuracy}
            <small>%</small>
          </dd>
        </div>
        <div>
          <dt>学习时长</dt>
          <dd>
            {stats.minutes}
            <small>分钟</small>
          </dd>
        </div>
      </dl>

      <section className="panel starlight-panel">
        <Heatmap days={progress.days} />
      </section>

      <HardWords count={leeches} onStart={startHardWords} />

      <Diagnosis progress={progress} onPractice={startLeaks} />

      <SpellDiagnosis progress={progress} />

      <div className="me-grid">
        <section className="panel">
          <h3 className="eyebrow">未来 7 天的复习量</h3>
          <ol className="forecast">
            {stats.forecast.map((n, i) => (
              <li key={i}>
                <span style={{ height: `${(n / maxF) * 100}%` }} />
                <b>{n}</b>
                <small>{i === 0 ? "今天" : i === 1 ? "明天" : `+${i}`}</small>
              </li>
            ))}
          </ol>
        </section>

        <section className="panel settings">
          <h3 className="eyebrow">学习设置</h3>
          <Field label="每日新词" hint="复习不设上限，算法只安排快要遗忘的词。">
            <div className="daily-new-control">
              <div className="segmented">
                {[5, 10, 15, 20, 30, 50].map((n) => (
                  <button key={n} className={settings.dailyNew === n ? "is-on" : ""} onClick={() => set({ dailyNew: n })}>
                    {n}
                  </button>
                ))}
              </div>
              <label className="daily-new-custom">
                <span>自定义</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  inputMode="numeric"
                  aria-label="自定义每日新词数"
                  value={customDaily}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setCustomDaily(raw);
                    const n = parseInt(raw, 10);
                    if (Number.isFinite(n) && n >= 1 && n <= 100) set({ dailyNew: n });
                  }}
                  onBlur={() => {
                    const n = parseInt(customDaily, 10);
                    if (!Number.isFinite(n)) {
                      setCustomDaily(String(settings.dailyNew));
                    } else {
                      const clamped = Math.max(1, Math.min(100, Math.round(n)));
                      set({ dailyNew: clamped });
                      setCustomDaily(String(clamped));
                    }
                  }}
                />
              </label>
            </div>
          </Field>
          <Field label="从哪个难度开始" hint="跳过已经熟悉的低级别词。">
            <div className="segmented">
              {atlas.cefr.map((l, i) => (
                <button key={l} className={settings.startLevel === i ? "is-on" : ""} onClick={() => set({ startLevel: i })}>
                  {l}
                </button>
              ))}
            </div>
          </Field>
          <Field label="考试日期" hint="填了之后，首页会反算每天该学多少、什么时候该停止加新词。">
            <div className="exam-set">
              <input
                type="date"
                aria-label="考试日期"
                value={settings.exam?.date ?? ""}
                onChange={(e) => {
                  const date = e.target.value;
                  if (!date) set({ exam: undefined });
                  else set({ exam: { date, level: settings.exam?.level ?? 5 } });
                }}
              />
              <div className="segmented">
                {atlas.cefr.map((l, i) => (
                  <button
                    key={l}
                    className={settings.exam?.level === i ? "is-on" : ""}
                    disabled={!settings.exam}
                    onClick={() => settings.exam && set({ exam: { date: settings.exam.date, level: i } })}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
          </Field>
          <Field label="目标记忆率" hint="越高复习越频繁。90% 是大多数人的甜点。">
            <div className="segmented">
              {[0.85, 0.9, 0.95].map((n) => (
                <button key={n} className={settings.retention === n ? "is-on" : ""} onClick={() => set({ retention: n })}>
                  {Math.round(n * 100)}%
                </button>
              ))}
            </div>
          </Field>
          <Field label="发音">
            <div className="segmented">
              <button className={settings.accent === "uk" ? "is-on" : ""} onClick={() => set({ accent: "uk" })}>
                英式
              </button>
              <button className={settings.accent === "us" ? "is-on" : ""} onClick={() => set({ accent: "us" })}>
                美式
              </button>
            </div>
          </Field>
          <Field label="外观">
            <div className="segmented">
              {(
                [
                  ["system", "跟随系统"],
                  ["light", "浅色"],
                  ["dark", "深色"],
                ] as const
              ).map(([k, l]) => (
                <button key={k} className={settings.theme === k ? "is-on" : ""} onClick={() => set({ theme: k })}>
                  {l}
                </button>
              ))}
            </div>
          </Field>
          <Toggle label="自动播放发音" on={settings.autoplay} set={(v) => set({ autoplay: v })} />
          <Toggle label="界面音效" on={settings.sfx} set={(v) => set({ sfx: v })} />
          <Toggle label="开屏动画（每天一次）" on={settings.splash} set={(v) => set({ splash: v })} />
          <Toggle
            label="复习时加入拼写题"
            on={settings.spell}
            set={(v) => {
              set({ spell: v });
              if (!v) {
                const nextSettings = { ...store.get().settings, spell: false };
                store.progress((p) => applySpellSetting(atlas, p, nextSettings));
              }
            }}
          />
          <Field
            label="词书"
            hint="换词书会切换整套图鉴与学习记录，各自独立；课本词书没有例句，所以只走「测验 · 打字 · 听写」三关。"
          >
            <div className="book-shelf" role="radiogroup" aria-label="选择词书">
              {BOOKS.map((b) => {
                const on = (settings.book ?? DEFAULT_BOOK) === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`book-card ${on ? "is-on" : ""}`}
                    onClick={() => {
                      if (on) return;
                      set({ book: b.id, startLevel: 0 });
                      toast(`已切换到「${b.short}」词书，进度各自独立`);
                    }}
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
          </Field>
          {privateAvailable && (
            <Field label="词库" hint="私人词库只在本机开发服务器中可用，不会被打包发布。">
              <div className="segmented">
                <button className={settings.dataset === "open" ? "is-on" : ""} onClick={() => set({ dataset: "open" })}>
                  开放图鉴
                </button>
                <button className={settings.dataset === "private" ? "is-on" : ""} onClick={() => set({ dataset: "private" })}>
                  私人 8000
                </button>
              </div>
            </Field>
          )}
        </section>

        <section className="panel">
          <h3 className="eyebrow">数据与离线</h3>
          <p className="muted">进度只存在这台设备的浏览器里：没有账号，没有服务器。换设备时，导出备份再导入即可。</p>
          {saveError && <p className="warn-text">浏览器拒绝保存（可能是隐私模式或空间已满）。请尽快导出备份。</p>}
          <div className="data-actions">
            <button className="btn btn-ghost" onClick={download}>
              <Download size={18} /> 导出备份
            </button>
            <button className="btn btn-ghost" onClick={downloadAnki}>
              <FileSpreadsheet size={18} /> 导出 Anki CSV
            </button>
            <button className="btn btn-ghost" onClick={() => file.current?.click()}>
              <Upload size={18} /> 导入备份
            </button>
            <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && restore(e.target.files[0]).finally(() => (e.target.value = ""))} />
            <button
              className="btn btn-ghost btn-danger"
              onClick={() => {
                if (confirm("确定清空这个词库的全部学习记录？此操作无法撤销，建议先导出备份。")) {
                  resetProgress();
                  toast("学习记录已清空");
                }
              }}
            >
              <RotateCcw size={18} /> 清空记录
            </button>
          </div>
          {(progress.known?.length ?? 0) > 0 && (
            <div className="known-row">
              <span>
                手动标熟：<b>{progress.known!.length}</b> 词
              </span>
              <button
                type="button"
                className="btn btn-ghost known-row-btn"
                onClick={() => {
                  const count = progress.known?.length ?? 0;
                  if (confirm(`确定将这 ${count} 个手动标熟的词全部恢复为待学？`)) {
                    clearKnown();
                    toast("已全部恢复为待学", "ok");
                  }
                }}
              >
                全部恢复待学
              </button>
            </div>
          )}
          <OfflinePacks />
        </section>
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <div>
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </div>
      {children}
    </div>
  );
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="field toggle">
      <b>{label}</b>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => set(e.target.checked)} />
      <span className="switch" aria-hidden="true" />
    </label>
  );
}

/** Words that keep slipping out of memory: parked here instead of clogging the daily queue. */
function SpellDiagnosis({ progress }: { progress: Progress }) {
  const rows = useMemo(() => {
    const counts = progress.spellErrors ?? {};
    return SPELL_ERROR_KINDS.map((k) => ({ kind: k, n: counts[k] ?? 0 }))
      .filter((r) => r.n > 0)
      .sort((a, b) => b.n - a.n)
      .slice(0, 3);
  }, [progress.spellErrors]);
  const total = rows.reduce((a, r) => a + r.n, 0);
  if (!rows.length) return null;
  const top = rows[0];
  return (
    <section className="panel spell-diagnosis">
      <div className="spell-diagnosis-head">
        <h3 className="eyebrow">拼写诊断</h3>
        <span className="muted">{total} 次书写失误</span>
      </div>
      <ul className="spell-rows">
        {rows.map((r) => (
          <li key={r.kind}>
            <b>{SPELL_ERROR_LABELS[r.kind]}</b>
            <span className="spell-bar" aria-hidden="true">
              <i style={{ width: `${Math.round((r.n / top.n) * 100)}%` }} />
            </span>
            <span className="spell-n">{r.n}</span>
          </li>
        ))}
      </ul>
      <p className="muted spell-tip">{SPELL_ERROR_TIPS[top.kind]}</p>
    </section>
  );
}

/** Four numbers that answer "how is my memory actually doing", plus the decay curve. */
function Diagnosis({ progress, onPractice }: { progress: Progress; onPractice: (ids: string[]) => void }) {
  const atlas = useAtlas();
  const now = Date.now();
  const curve = useMemo(() => retentionCurve(progress.cards, now), [progress.cards, now]);
  const buckets = useMemo(() => stabilityBuckets(progress.cards), [progress.cards]);
  const leaks = useMemo(() => leakWords(progress.cards, now, 6), [progress.cards, now]);
  const weeks = useMemo(() => paceTrend(progress.revlog, now), [progress.revlog, now]);
  const busy = useMemo(() => busyWindow(progress.revlog), [progress.revlog]);
  const keep = curveHeadline(curve);
  const thisWeek = weeks[weeks.length - 1];
  const speed = useMemo(() => {
    const a = thisWeek?.pick;
    // Compare against the earliest week that actually has answers — a learner in
    // their second week has no "four weeks ago" to beat.
    const base = weeks.slice(0, -1).find((x) => x.pick > 0);
    if (!a || !base) return null;
    return { now: a, delta: Math.round(((a - base.pick) / base.pick) * 100) };
  }, [thisWeek, weeks]);
  const total = Object.keys(progress.cards).length;
  if (!total) return null;
  const w = 214;
  const h = 54;
  const pts = curve.map((c, i) => `${(i / (curve.length - 1)) * w},${h - c.p * h}`).join(" ");
  return (
    <section className="panel diagnosis">
      <div className="panel-head">
        <h3 className="eyebrow">诊断</h3>
        <span className="muted">来自你自己的作答记录</span>
      </div>
      <div className="diag-curve">
        <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label="遗忘曲线">
          <polyline points={`0,${h} ${pts} ${w},${h}`} className="diag-curve-area" />
          <polyline points={pts} className="diag-curve-line" />
          {curve.map((c, i) => (
            <circle key={c.day} cx={(i / (curve.length - 1)) * w} cy={h - c.p * h} r={2.4} className="diag-curve-dot" />
          ))}
        </svg>
        <p className="diag-curve-label">
          <b>{Math.round(keep * 100)}%</b> 的词，一周后还能认出来
        </p>
        <p className="diag-curve-axis" aria-hidden="true">
          {curve.map((c) => (
            <span key={c.day}>{c.day} 天</span>
          ))}
        </p>
      </div>

      <dl className="diag-grid">
        <div>
          <dt>还能记多久</dt>
          <dd>
            {buckets.long}
            <small>个词撑过 3 个月</small>
          </dd>
          <p className="muted">
            {buckets.week} 个还在 7 天内 · {buckets.month + buckets.quarter} 个在一季之内
          </p>
        </div>
        <div>
          <dt>在漏的词</dt>
          <dd>
            {leaks.length ? `${leaks.length} 个词` : "没有"}
            <small>{leaks.length ? "反复溜走" : "记忆很稳"}</small>
          </dd>
          <p className="muted">{leaks.length ? `最滑的是 ${leaks[0].lapses} 次忘掉的词` : "继续保持现在的节奏"}</p>
        </div>
        <div>
          <dt>反应速度</dt>
          <dd>
            {speed ? `${(speed.now / 1000).toFixed(1)}s` : "—"}
            <small>{speed ? (speed.delta <= 0 ? `快了 ${-speed.delta}%` : `慢了 ${speed.delta}%`) : "本周还没答过选择题"}</small>
          </dd>
          <p className="muted">选择型题目从读题到作答的中位耗时</p>
        </div>
        <div>
          <dt>最专注的时段</dt>
          <dd>{busy?.label ?? "—"}</dd>
          <p className="muted">{busy ? `${Math.round(busy.share * 100)}% 的作答在这里，正确率 ${Math.round(busy.accuracy * 100)}%` : "多答几题就能看出来"}</p>
        </div>
      </dl>

      {leaks.length > 0 && (
        <div className="diag-leaks">
          <ul>
            {leaks.slice(0, 6).map((l) => {
              const ref = atlas.byId.get(l.id);
              return ref ? (
                <li key={l.id} lang="en">
                  {ref.word}
                  <small>{l.lapses} 次</small>
                </li>
              ) : null;
            })}
          </ul>
          <button className="btn btn-ghost" onClick={() => onPractice(leaks.map((l) => l.id))}>
            <RotateCcw size={16} /> 现在就把它们练一遍
          </button>
        </div>
      )}
    </section>
  );
}

function HardWords({ count, onStart }: { count: number; onStart: () => void }) {
  if (!count) return null;
  return (
    <section className="panel hard-words">
      <div className="hard-words-text">
        <h3 className="eyebrow">难词盒</h3>
        <p className="muted">
          有 {count} 个词反复忘。它们已经暂时退出每日队列，换个方式再见一次，往往就想起来了。
        </p>
      </div>
      <button className="btn btn-primary" onClick={onStart}>
        专项复习 · 最多 10 词
      </button>
    </section>
  );
}
