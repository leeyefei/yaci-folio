import { ArrowRight, CalendarClock, Flame, Keyboard, RotateCcw, Sparkles, Target, Trophy } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { prefetch, useAtlas, useEntry } from "../atlas/context";
import { go, openWord } from "../lib/router";
import { cue } from "../lib/sound";
import { hashSeed } from "../lib/text";
import { examPlan, tomorrowLoad } from "../lib/insight";
import { buildSession, masteredCount, todayPlan } from "../store/session";
import { currentLoop, loopClearedCount, loopDone, loopStages, nextStage, stageMeta } from "../lib/dailyLoop";
import { isMastered } from "../store/srs";
import { dayKey, store, useStore } from "../store/store";
import { Highlight, Pronounce } from "../ui/EntryView";
import { Illustration } from "../ui/Illustration";
import { Ring } from "../ui/Ring";

const Galaxy = lazy(() => import("../galaxy/Galaxy").then((m) => ({ default: m.Galaxy })));
const PlacementModal = lazy(() => import("../ui/PlacementModal").then((m) => ({ default: m.PlacementModal })));
const WeeklyTest = lazy(() => import("../ui/WeeklyTest").then((m) => ({ default: m.WeeklyTest })));

const BRAND = `${import.meta.env.BASE_URL}brand`;

function greeting(h: number) {
  if (h < 5) return "夜深了";
  if (h < 11) return "早上好";
  if (h < 14) return "中午好";
  if (h < 18) return "下午好";
  return "晚上好";
}

/** A day counts once the learner has done this many answers — the "minimum viable day". */
export const MIN_DAY_ANSWERS = 3;

export function streakOf(days: Record<string, { r: number }>, min = MIN_DAY_ANSWERS) {
  const kept = (k: string) => (days[k]?.r ?? 0) >= min;
  let n = 0;
  const d = new Date();
  if (!kept(dayKey(d))) d.setDate(d.getDate() - 1);
  while (kept(dayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function Today({ paused = false }: { paused?: boolean }) {
  const atlas = useAtlas();
  const progress = useStore((s) => s.progress);
  const settings = useStore((s) => s.settings);
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => setTick(Date.now());
    const id = window.setInterval(refresh, 60_000);
    const onVis = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  const plan = useMemo(() => todayPlan(atlas, progress, settings, tick), [atlas, progress, settings, tick]);
  // Warm the first cards of today's journey so the session opens instantly.
  const firstIds = [...plan.due.slice(0, 4), ...plan.fresh.slice(0, 6)].join(",");
  useEffect(() => {
    const ids = firstIds.split(",").filter(Boolean);
    const t = window.setTimeout(() => void prefetch(atlas, ids), 800);
    return () => window.clearTimeout(t);
  }, [atlas, firstIds]);
  const now = new Date(tick);
  const today = progress.days[dayKey(now)];
  const streak = streakOf(progress.days);
  const active = progress.session && !progress.session.finished ? progress.session : null;
  const loop = currentLoop(progress);
  const loopOpen = !!loop && !loopDone(loop);
  const loopIsDone = !!loop && loopDone(loop);
  const total = plan.due.length + plan.fresh.length;
  const goal = settings.dailyNew + Math.min(plan.due.length, 60);
  const doneToday = today?.r ?? 0;
  const [placementOpen, setPlacementOpen] = useState(false);
  const [weeklyOpen, setWeeklyOpen] = useState(false);
  const exam = useMemo(() => examPlan(atlas, progress, settings, tick), [atlas, progress, settings, tick]);
  const tomorrow = useMemo(() => tomorrowLoad(progress, tick), [progress, tick]);
  const lastTest = progress.tests?.length ? progress.tests[progress.tests.length - 1] : null;
  const testDue = !lastTest || tick - lastTest.at >= 7 * 86_400_000;
  // A long gap is not a debt to repay: name it, then hand back today's small step.
  const away = useMemo(() => {
    const last = (progress.revlog ?? []).reduce((m, r) => Math.max(m, r.at), 0);
    const days = Object.keys(progress.days).sort();
    const lastDay = days.length ? Date.parse(`${days[days.length - 1]}T12:00:00`) : 0;
    const at = Math.max(last, lastDay || 0);
    if (!at) return 0;
    return Math.floor((tick - at) / 86_400_000);
  }, [progress.revlog, progress.days, tick]);
  const mistakeIds = useMemo(() => progress.mistakes.filter((id) => atlas.byId.has(id)), [atlas, progress.mistakes]);

  const start = (opts?: { reviewOnly?: boolean; newOnly?: boolean; extra?: number }) => {
    if (!active) {
      const s = buildSession(
        atlas,
        progress,
        opts?.extra ? { ...settings, dailyNew: (today?.n ?? 0) + opts.extra } : settings,
        { reviewOnly: opts?.reviewOnly, newOnly: opts?.newOnly },
      );
      if (!s.steps.length) return;
      store.progress((p) => ({ ...p, session: s }));
    }
    if (settings.sfx) void cue("start");
    go({ page: "learn" });
  };

  const startMistakes = () => {
    if (active || !mistakeIds.length) return;
    const s = buildSession(atlas, progress, settings, { ids: mistakeIds.slice(0, 20) });
    if (!s.steps.length) return;
    store.progress((p) => ({ ...p, session: s }));
    if (settings.sfx) void cue("start");
    go({ page: "learn" });
  };

  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const k = dayKey(d);
    return { k, label: "日一二三四五六"[d.getDay()], v: progress.days[k]?.r ?? 0, today: i === 6 };
  });

  const learned = Object.keys(progress.cards).length;
  const mastered = masteredCount(progress);
  const teaser = (active ? active.newIds : plan.fresh).slice(0, 5).map((id) => atlas.byId.get(id)!).filter(Boolean);

  return (
    <div className="page today">
      <header className="greet">
        <p className="eyebrow">
          {now.getMonth() + 1}月{now.getDate()}日 · 星期{"日一二三四五六"[now.getDay()]}
        </p>
        <h1 className="display">{greeting(now.getHours())}，探索者。</h1>
      </header>

      {away >= 3 && !active && (
        <section className="comeback" role="status">
          <p className="comeback-title">你回来了。</p>
          <p className="comeback-text">
            隔了 {away} 天，记忆还在——只是有些词想再听你念一遍。今天不用补旧账，走完这一小段就好。
          </p>
        </section>
      )}

      <section className={`journey ${total === 0 && !active && !loopOpen ? "is-clear" : ""}`}>
        <img className="journey-art" src={`${BRAND}/hero.jpg`} alt="" fetchPriority="high" />
        <div className="journey-body">
          {active ? (
            <>
              <p className="eyebrow eyebrow-light">旅程进行中</p>
              <h2>
                还剩 <b>{active.steps.length - active.index}</b> 步
              </h2>
              <p className="journey-lede">进度已保存，随时接着走。</p>
            </>
          ) : total > 0 ? (
            <>
              <p className="eyebrow eyebrow-light">今日旅程</p>
              <h2>
                {plan.due.length > 0 && (
                  <>
                    复习 <b>{plan.due.length}</b>
                  </>
                )}
                {plan.due.length > 0 && plan.fresh.length > 0 && <i> · </i>}
                {plan.fresh.length > 0 && (
                  <>
                    新词 <b>{plan.fresh.length}</b>
                  </>
                )}
              </h2>
              <p className="journey-lede">
                约 {plan.minutes} 分钟。先温故，再知新，最后连过{loop ? loopStages(loop).length : atlas.examples > 0 ? 5 : 3}关。
              </p>
            </>
          ) : (
            <>
              <p className="eyebrow eyebrow-light">今日已完成</p>
              <h2>今天的星，都亮了。</h2>
              <p className="journey-lede">记忆需要一点留白。想多走一段，也可以。</p>
            </>
          )}
          {teaser.length > 0 && (
            <div className="teaser" aria-label="今天将遇见的新词">
              {teaser.map((w, i) => (
                <Illustration key={w.id} src={atlas.img(w, "thumb")} word={w.word} zh={w.zh} topic={w.topic} className={`teaser-${i}`} />
              ))}
              <span>今天会遇见它们</span>
            </div>
          )}
          <div className="journey-actions">
            {loopOpen ? (
              <button className="btn btn-primary btn-xl" onClick={() => go({ page: "loop" })}>
                继续第 {loopStages(loop).indexOf(nextStage(loop) ?? "quiz") + 1} 关 ·{" "}
                {nextStage(loop) ? stageMeta(nextStage(loop)!).name : ""} <ArrowRight size={20} />
              </button>
            ) : active || total > 0 ? (
              <button className="btn btn-primary btn-xl" onClick={() => start()}>
                {active ? "继续旅程" : "开始今天的旅程"} <ArrowRight size={20} />
              </button>
            ) : (
              <button className="btn btn-primary btn-xl" onClick={() => start({ extra: 5 })}>
                再认识 5 个新词 <Sparkles size={18} />
              </button>
            )}
            {!active && plan.due.length > 0 && plan.fresh.length > 0 && (
              <>
                <button className="btn btn-glass" onClick={() => start({ reviewOnly: true })}>
                  只复习
                </button>
                <button className="btn btn-glass" onClick={() => start({ newOnly: true })}>
                  只学新词
                </button>
              </>
            )}
            {!active && mistakeIds.length > 0 && (
              <button className="btn btn-glass" onClick={startMistakes}>
                <RotateCcw size={16} /> 复习错词 ({mistakeIds.length})
              </button>
            )}
            {!active && total === 0 && (
              <button className="btn btn-glass" onClick={() => go({ page: "practice" })}>
                <Keyboard size={18} /> 打字练习
              </button>
            )}
          </div>
        </div>
      </section>

      {loop && (
        <section className={`loop-strip ${loopIsDone ? "is-done" : ""}`} aria-label="今日闭环进度">
          <p className="eyebrow">
            今日{loopStages(loop).length}关 · {loopClearedCount(loop)}/{loopStages(loop).length}
            {loopIsDone ? " · 已完成" : ""}
          </p>
          <ol>
            {loopStages(loop).map((k, i) => {
              const st = stageMeta(k);
              return (
              <li key={k} className={`${loop.cleared[k] ? "is-done" : ""} ${!loop.cleared[k] && nextStage(loop) === k ? "is-now" : ""}`}>
                <span>{loop.cleared[k] ? "✓" : i + 1}</span>
                {st.name}
              </li>
              );
            })}
          </ol>
        </section>
      )}

      <div className="today-grid">
        <WordOfDay />

        {exam ? (
          <section className="panel exam-panel">
            <div className="panel-head">
              <h3 className="eyebrow">
                <Target size={14} /> 考试倒计时
              </h3>
              <span className="exam-days">
                <b>{exam.daysLeft}</b> 天
              </span>
            </div>
            <p className="exam-line">
              目标 {atlas.cefr[settings.exam?.level ?? 5]} · 已备 <b>{exam.learned.toLocaleString()}</b> / {exam.targetWords.toLocaleString()} 词
            </p>
            <div className="exam-bar" aria-hidden="true">
              <i style={{ width: `${Math.round(exam.coverage * 100)}%` }} />
            </div>
            <p className="exam-hint">
              {exam.phase === "exam-week"
                ? "最后一周：别再学新词，把要忘的复习稳。"
                : exam.phase === "review"
                  ? "该背的词都点亮了，剩下的是守住它们。"
                  : exam.needed <= 60
                    ? (
                      <>
                        还差 <b>{exam.remaining.toLocaleString()}</b> 词，照 <b>{exam.perDay}</b> 个/天 走，来得及。
                      </>
                    )
                    : (
                      <>
                        还差 <b>{exam.remaining.toLocaleString()}</b> 词，只剩 <b>{exam.daysLeft}</b> 天。每天 60 个也只能到{" "}
                        <b>{Math.round(exam.reach * 100)}%</b>——把目标降一档，会更从容。
                      </>
                    )}
            </p>
            <p className="exam-foot">
              {exam.phase === "exam-week"
                ? "这一周不开新词，只复习；考完记得回来改日期。"
                : `考试日 ${settings.exam?.date ?? ""} · 改目标或日期，去「我的 · 学习设置」。`}
            </p>
          </section>
        ) : (
          <section className="panel exam-panel is-empty">
            <div className="panel-head">
              <h3 className="eyebrow">
                <CalendarClock size={14} /> 有考试的日子
              </h3>
            </div>
            <p className="exam-hint muted">设一个考试日期，系统会反算每天该学多少、什么时候该停新词。可以在「我的 · 学习设置」里填。</p>
          </section>
        )}

        <section className="panel test-panel">
          <div className="panel-head">
            <h3 className="eyebrow">
              <Trophy size={14} /> 本周小测
            </h3>
            {lastTest && (
              <span className="test-last">
                上次 {lastTest.correct}/{lastTest.n}
              </span>
            )}
          </div>
          <p className="test-text">
            {learned === 0
              ? "先走一段旅程，小测才有题目可抽。"
              : testDue
                ? "20 个词，跨你学过的各档难度，冷抽一次——只看“还记得多少”。"
                : `本周已经测过了，${Math.max(1, 7 - Math.floor((tick - (lastTest?.at ?? tick)) / 86_400_000))} 天后再来也可以。`}
          </p>
          <button className="btn btn-ghost" onClick={() => setWeeklyOpen(true)} disabled={learned === 0}>
            {testDue ? "开始小测 · 约 3 分钟" : "再测一次"} <ArrowRight size={16} />
          </button>
        </section>

        <section className="panel streak-panel">
          <div className="panel-head">
            <h3 className="eyebrow">这一周</h3>
            <span className={`streak ${streak ? "is-on" : ""}`}>
              <Flame size={16} /> 连续 {streak} 天
            </span>
          </div>
          <div className="streak-body">
            <Ring value={goal ? doneToday / goal : 0} size={112} stroke={8} tone="terra">
              <b>{doneToday}</b>
              <small>{doneToday >= MIN_DAY_ANSWERS && doneToday < goal ? "已保签" : "今日答题"}</small>
            </Ring>
            <ol className="week">
              {week.map((d) => (
                <li key={d.k} className={`${d.v ? "is-on" : ""} ${d.today ? "is-today" : ""}`} title={`${d.k}：${d.v} 题`}>
                  <span style={{ "--h": Math.min(1, d.v / 40) } as React.CSSProperties} />
                  <small>{d.label}</small>
                </li>
              ))}
            </ol>
          </div>
          <dl className="mini-stats">
            <div>
              <dt>已点亮</dt>
              <dd>{learned.toLocaleString()}</dd>
            </div>
            <div>
              <dt>已掌握</dt>
              <dd>{mastered.toLocaleString()}</dd>
            </div>
            <div>
              <dt>明天约</dt>
              <dd>
                {tomorrow}
                <small>词</small>
              </dd>
            </div>
          </dl>
        </section>

        <LevelPath onOpenPlacement={() => setPlacementOpen(true)} />
        <GalaxyPanel learned={learned} total={atlas.count} paused={paused} />
        <Topics />
      </div>
      {placementOpen && (
        <Suspense fallback={null}>
          <PlacementModal open={placementOpen} onClose={() => setPlacementOpen(false)} />
        </Suspense>
      )}
      {weeklyOpen && (
        <Suspense fallback={null}>
          <WeeklyTest open={weeklyOpen} onClose={() => setWeeklyOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}

function GalaxyPanel({ learned, total, paused }: { learned: number; total: number; paused: boolean }) {
  const today = useStore((s) => s.progress.days[dayKey()]);
  const ids = useStore((s) => s.progress.cards);
  const todayIds = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return Object.entries(ids)
      .filter(([, c]) => c.seen >= start.getTime())
      .map(([id]) => id);
  }, [ids]);
  void today;
  return (
    <section className="galaxy-panel" onClick={() => go({ page: "atlas", view: "galaxy" })} role="link" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && go({ page: "atlas", view: "galaxy" })}>
      {paused ? (
        <div className="galaxy galaxy-mini" aria-hidden="true" />
      ) : (
        <Suspense fallback={<div className="galaxy galaxy-mini" aria-hidden="true" />}>
          <Galaxy mode="mini" highlight={todayIds} paused={paused} />
        </Suspense>
      )}
      <div className="galaxy-panel-copy">
        <p className="eyebrow eyebrow-light">你的词汇星图</p>
        <h3>
          已点亮 <b>{learned.toLocaleString()}</b> 颗星
        </h3>
        <p>{learned ? `还有 ${(total - learned).toLocaleString()} 颗在等你。朱红是今天刚点亮的。` : `${total.toLocaleString()} 个词是 ${total.toLocaleString()} 颗星。学会一个，就点亮一颗。`}</p>
        <span className="btn btn-glass">
          进入星图 <ArrowRight size={18} />
        </span>
      </div>
    </section>
  );
}

function WordOfDay() {
  const atlas = useAtlas();
  const pick = useMemo(() => {
    const pool = atlas.words.filter((w) => w.cefr >= 2 && w.media & 1);
    const list = pool.length ? pool : atlas.words;
    return list[hashSeed(dayKey()) % list.length];
  }, [atlas]);
  const { entry } = useEntry(pick?.id);
  if (!pick) return null;
  return (
    <section className="panel wotd" onClick={() => openWord(pick.id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && openWord(pick.id)} aria-label={`今日一词：${pick.word}`}>
      <Illustration src={atlas.img(pick)} word={pick.word} zh={pick.zh} topic={pick.topic} className="wotd-art" />
      <div className="wotd-body">
        <h3 className="eyebrow">今日一词</h3>
        <p className="wotd-word" lang="en">
          {pick.word}
        </p>
        {entry && (
          <div onClick={(e) => e.stopPropagation()}>
            <Pronounce entry={entry} refw={pick} />
          </div>
        )}
        <p className="wotd-zh">{pick.zh}</p>
        {entry?.ex[0] && (
          <p className="wotd-ex" lang="en">
            <Highlight text={entry.ex[0].en} word={entry.w} />
          </p>
        )}
      </div>
    </section>
  );
}

function LevelPath({ onOpenPlacement }: { onOpenPlacement: () => void }) {
  const atlas = useAtlas();
  const cards = useStore((s) => s.progress.cards);
  const start = useStore((s) => s.settings.startLevel);
  const levels = useMemo(() => {
    const out = atlas.cefr.map((name) => ({ name, total: 0, seen: 0, mastered: 0 }));
    for (const w of atlas.words) {
      const l = out[w.cefr];
      l.total++;
      const c = cards[w.id];
      if (c) {
        l.seen++;
        if (isMastered(c)) l.mastered++;
      }
    }
    return out;
  }, [atlas, cards]);
  const NAMES = ["入门", "基础", "进阶", "中高", "高级", "精通"];
  return (
    <section className="panel path-panel">
      <div className="panel-head">
        <h3 className="eyebrow">学习路线 · 从 A1 到 C2</h3>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", justifyContent: "flex-end" }}>
          <span className="legend">
            <i className="lg-seen" /> 已学 <i className="lg-done" /> 已掌握
          </span>
          <button type="button" className="link" onClick={onOpenPlacement}>
            <Sparkles size={14} /> 3 分钟测词汇量
          </button>
        </div>
      </div>
      <ol className="route">
        {levels.map((l, i) => {
          const seen = l.seen / Math.max(1, l.total);
          const done = l.mastered / Math.max(1, l.total);
          return (
            <li key={l.name} className={`${i === start ? "is-start" : ""} ${l.seen ? "is-on" : ""}`}>
              <button onClick={() => go({ page: "atlas", level: l.name })} aria-label={`${l.name} ${NAMES[i]}，已学 ${l.seen} / ${l.total}`}>
                <span className="station" style={{ "--seen": seen, "--done": done } as React.CSSProperties}>
                  <b>{l.name}</b>
                </span>
                <span className="station-name">{NAMES[i]}</span>
                <span className="station-count">
                  {l.seen}
                  <small>/{l.total}</small>
                </span>
                {i === start && <span className="station-flag">起点</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Topics() {
  const atlas = useAtlas();
  const counts = useMemo(() => {
    const c = new Array(atlas.topics.length).fill(0);
    atlas.words.forEach((w) => c[w.topic]++);
    return c;
  }, [atlas]);
  return (
    <section className="topics-panel">
      <div className="panel-head">
        <h3 className="eyebrow">{atlas.examples > 0 ? "按雅思话题探索" : "按年级分组"}</h3>
        <button className="link" onClick={() => go({ page: "atlas" })}>
          打开图鉴
        </button>
      </div>
      <ul className="topic-tiles">
        {atlas.topics.map(([key, name], i) => (
          <li key={key}>
            <button onClick={() => go({ page: "atlas", topic: key })}>
              <img src={`${BRAND}/topic-${key}.webp`} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
              <span>
                <b>{name}</b>
                <small>{counts[i]} 个词</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
