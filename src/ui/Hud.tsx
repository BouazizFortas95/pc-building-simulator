import { useEffect, useState, type ReactNode } from 'react';
import { useGame, type Session } from '../store/game';
import { askOptions, helpedSteps, isGuidedTier, levelSteps, ownSteps, progress, STEP_CARD, tierDoneSteps, type GuidedTier, type Step } from '../engine/steps';
import { kit, part } from '../data/parts';
import { order, orderChecks } from '../engine/modes';
import { BOARD_ASSEMBLY, removeBlockers } from '../engine/rules';
import { powerBudget, validate } from '../engine/validate';
import { errText, fill, keyName } from '../i18n';
import { BootChain } from './Tiers';
import { clock, Icon, Modal, SpecTable, Thumb, useItem, useT } from './common';

/** The steps of a guided session and the ones behind the player: a mission of the course, or a tier. */
const track = (s: Session): { steps: Step[]; done: (x: Step) => boolean; rung: GuidedTier | null } => {
  const k = kit(s.kitId);
  if (!isGuidedTier(s.tier)) return { steps: levelSteps(s.level), done: (x) => x.next(s.build, k) === null, rung: null };
  const behind = tierDoneSteps(s.build, k, s.tier);
  return { steps: ownSteps(s.tier), done: (x) => behind.has(x.id), rung: s.tier };
};

export function TopBar() {
  const T = useT();
  const s = useGame((g) => g.session)!;
  const { sound, music, set, powerOn, status } = useGame();
  const guided = s.mode === 'guided';
  const step = useGame((g) => g.step());
  const { steps, done, rung } = track(s);
  const pct = Math.round((guided ? steps.filter(done).length / steps.length : progress(s.build, kit(s.kitId))) * 100);
  // A tier only offers the tools that its own steps introduce.
  const canCheck = s.mode !== 'exam' && (rung === null || steps.some((x) => x.id === 'inspect'));
  const showPower = rung === null ? !guided || s.level === 10 : step?.id === 'power';
  const on = sound || music;
  const canPower = status === 'play' && showPower;
  return <header data-panel className="panel flex items-center gap-1.5 border-b border-line px-1.5 py-1 [grid-area:top] sm:gap-3 sm:px-3">
    <button className="icon-btn" onClick={() => set({ paused: true })} aria-label={T.ui.pause}><Icon n="pause" /></button>
    <div className="min-w-0 flex-1">
      <p className="head truncate text-[15px] leading-tight font-semibold sm:text-lg">{sessionTitle(T, s)}</p>
      <div className="mt-1 flex items-center gap-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={T.ui.progress}><span className="h-1 w-full max-w-60 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-bone transition-[width] duration-500" style={{ width: `${pct}%` }} /></span><span className="text-xs text-mute tabular-nums">{pct}%</span></div>
    </div>
    <Stat label={s.limit ? T.ui.timeLeft : T.ui.time} v={clock(s.limit ? Math.max(0, s.limit - s.seconds) : s.seconds)} hot={!!s.limit && s.limit - s.seconds < 60} />
    {s.scoringEnabled ? <Stat label={T.ui.mistakes} v={String(s.mistakes)} /> : <Stat label={T.ui.tNotes} v={String(s.notes)} />}
    {canCheck && <button className="btn max-sm:px-2.5" disabled={status !== 'play'} onClick={() => { useGame.getState().run({ t: 'act', id: 'inspect' }); set({ report: true, toast: null, info: null, card: null }); }}><Icon n="check" className="size-4.5" /><span className="max-sm:sr-only">{T.ui.check}</span></button>}
    {showPower && <button className="btn-main min-h-10! px-3.5! max-sm:px-2.5!" disabled={!canPower} onClick={powerOn}><Icon n="power" className="size-4.5" /><span className="max-sm:sr-only">{T.ui.power}</span></button>}
    <button className="icon-btn max-sm:hidden" aria-pressed={!on} aria-label={`${T.ui.sfx}, ${T.ui.music}`} onClick={() => set({ sound: !on, music: !on })}><Icon n={on ? 'sound' : 'mute'} /></button>
  </header>;
}
/** What the player is doing, for the top bar and the continue button. */
export const sessionTitle = (T: ReturnType<typeof useT>, s: Session) => s.tier !== null ? `${s.tier}. ${T.tiers[s.tier][0]}` : s.mode === 'guided' ? `${s.level}. ${T.levels[s.level - 1][0]}` : T.modes[s.mode][0];
/** Pictures for answers that name a kind of part instead of a model. */
const PIC: Record<string, string> = { ram: 'ram-d5-16', drive: 'nvme-g4', gpu: 'gpu-4060' };
const Stat = ({ label, v, hot = false }: { label: string; v: string; hot?: boolean }) => <div className="shrink-0 text-center leading-tight"><p className={`head text-base font-semibold tabular-nums sm:text-lg ${hot ? 'text-bad' : ''}`}>{v}</p><p className="text-[11px] text-mute">{label}</p></div>;

/** Mission panel: a column on wide screens, a collapsible card over the view on smaller ones. */
export function MissionPanel({ floating }: { floating: boolean }) {
  const T = useT(), name = useItem();
  const s = useGame((g) => g.session)!;
  const { demo, status } = useGame();
  const [open, setOpen] = useState(false);
  const guided = s.mode === 'guided', k = kit(s.kitId);
  const step = useGame((g) => g.step());
  const { steps: all, done: isDone, rung } = track(s);
  // Small screens keep the answers of a question in this folded card, so it opens by itself, but not over an introduction card.
  const ask = step?.id.startsWith('ask') ? step.id : null;
  const reading = useGame((g) => !!g.intro);
  useEffect(() => {
    if (!ask) return;
    setOpen(!reading);
    return () => setOpen(false);
  }, [ask, reading]);
  let title = '', body: ReactNode = null;
  if (guided) {
    const text = step ? T.steps[step.id] : null;
    const act = step?.next(s.build, k);
    const quiz = act?.t === 'act' && step!.id.startsWith('ask') ? askOptions(s.build, act.id.split(':')[1]) : [];
    const card = s.tier !== null && step ? STEP_CARD[step.id] : undefined;
    const target = act ? (act.t === 'place' ? act.target : act.t === 'act' ? act.id : act.key) : '';
    title = text?.[0] ?? T.ui.complete;
    body = <>
      {text && <><p className="text-[15px] leading-relaxed">{fill(text[1], { w: powerBudget(s.build).total })}</p>
        {!!quiz.length && <div className="mt-3 grid gap-2">{quiz.map((o) => <button key={o.act} disabled={demo || status !== 'play'} onClick={() => useGame.getState().run({ t: 'act', id: o.act })} className="flex min-h-12 items-center gap-3 rounded-lg border border-line bg-raise px-3 py-1.5 text-start text-[15px] font-medium hover:border-mute"><Thumb id={PIC[o.item] ?? o.item} className="size-10 shrink-0" />{T.answers[o.item] ?? name(o.item)}</button>)}</div>}
        {step!.id === 'askChain' && <div className="mt-4"><BootChain fail="dram" /></div>}
        <p className="mt-3 border-s-2 border-line ps-3 text-sm leading-relaxed text-mute"><span className="font-semibold text-bone">{T.ui.why}: </span>{text[2]}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {step!.id !== 'power' && step!.id !== 'inspect' && <button className="btn" disabled={demo || status !== 'play'} onClick={() => useGame.getState().showMe()}><Icon n="play" className="size-4" />{T.ui.showMe}</button>}
          {target && !['inspect', 'power'].includes(target) && !target.startsWith('ident') && <button className="btn" onClick={() => useGame.getState().look(target)}><Icon n="eye" className="size-4" />{T.ui.focus}</button>}
          {card && <button className="btn" onClick={() => useGame.getState().openCard(card)}><Icon n="info" className="size-4" />{fill(T.ui.cardOpen, { title: T.cards[card][0] })}</button>}
        </div></>}
      <ol className="mt-5 space-y-0.5">{all.map((x) => { const done = isDone(x), cur = x === step; return <li key={x.id} aria-current={cur ? 'step' : undefined} className={`flex items-center gap-2.5 rounded px-1 py-1 text-sm ${cur ? 'font-semibold text-bone' : done ? 'text-mute' : 'text-mute'}`}>
        <span className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${done ? 'border-ok text-ok' : cur ? 'border-wait' : 'border-line'}`}>{done && <Icon n="check" className="size-3" />}</span>{T.steps[x.id][0]}</li>; })}</ol>
      {rung !== null && <details className="mt-4 border-t border-line pt-3 text-sm text-mute"><summary className="cursor-pointer font-semibold">{T.ui.tHelped}</summary><ul className="mt-2 list-disc space-y-1 ps-5">{helpedSteps(rung).map((id) => <li key={id}>{T.steps[id][0]}</li>)}</ul></details>}
    </>;
  } else {
    title = { free: T.ui.freeGoal, exam: T.ui.examGoal, challenge: T.ui.challengeGoal, trouble: T.ui.troubleGoal }[s.mode as 'free'];
    const o = s.mode === 'exam' || s.mode === 'challenge' ? order(s.ref) : null;
    body = <>
      {s.mode === 'trouble' && <blockquote className="mb-3 rounded-lg bg-raise p-3 text-[15px] leading-relaxed">“{T.scenarios[s.ref][1]}”</blockquote>}
      <p className="text-sm leading-relaxed text-mute">{{ free: T.ui.freeText, exam: T.ui.examText, challenge: T.ui.challengeText, trouble: T.ui.troubleText }[s.mode as 'free']}</p>
      {s.mode === 'trouble' && s.showHints && <div className="mt-4"><BootChain /></div>}
      {o && <><h3 className="mt-4 mb-1.5 text-sm font-semibold">{T.orders[o.id][0]}: {T.ui.requirements}</h3><ul className="space-y-1.5">{orderChecks(o, s.build).map((c) => <li key={c.k} className="flex items-center gap-2.5 text-sm"><span className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${c.ok ? 'border-ok text-ok' : 'border-line'}`}>{c.ok && <Icon n="check" className="size-3" />}</span>{fill(T.reqs[c.k], { v: c.v })}</li>)}</ul></>}
      <PowerMeter />
      {s.mode === 'exam' && <button className="btn mt-4" onClick={() => useGame.getState().finish('submitted')}>{T.ui.finishExam}</button>}
    </>;
  }
  if (!floating) return <aside data-panel aria-label={T.ui.mission} className="panel min-h-0 overflow-y-auto border-s border-line p-4 [grid-area:side]"><h2 className="mb-2 text-xl font-semibold">{title}</h2>{body}</aside>;
  return <aside data-panel aria-label={T.ui.mission} className="panel absolute inset-x-2 top-2 z-20 max-h-[70%] overflow-y-auto rounded-lg border border-line md:end-2 md:start-auto md:w-80">
    <button className="flex min-h-11 w-full items-center gap-2 px-3 text-start" aria-expanded={open} onClick={() => setOpen(!open)}><span className="head flex-1 py-1 text-[15px] leading-tight font-semibold">{title}</span><span className="sr-only">{open ? T.ui.collapse : T.ui.expand}</span><Icon n={open ? 'up' : 'down'} className="size-4.5 text-mute" /></button>
    {open && <div className="px-3 pb-3">{body}</div>}
  </aside>;
}
function PowerMeter() {
  const T = useT();
  const b = useGame((g) => g.session!.build);
  const p = powerBudget(b);
  if (!p.total) return null;
  const max = Math.max(p.capacity, p.recommended, 1);
  return <div className="mt-5"><h3 className="mb-1.5 text-sm font-semibold">{T.ui.powerUse}: <span className="tabular-nums">{p.total} {T.ui.watts}</span></h3>
    <div className="h-2 overflow-hidden rounded-full bg-line"><div className={`h-full rounded-full ${!p.capacity ? 'bg-bone' : p.total > p.capacity ? 'bg-bad' : p.recommended > p.capacity ? 'bg-wait' : 'bg-ok'}`} style={{ width: `${Math.min(100, (p.total / max) * 100)}%` }} /></div>
    <p className="mt-1.5 text-xs text-mute">{T.ui.powerRec}: <span className="tabular-nums">{p.recommended} {T.ui.watts}</span></p></div>;
}

export function HeldBar() {
  const T = useT(), name = useItem();
  const h = useGame((s) => s.held);
  const { rotate, hold, demo } = useGame();
  const mode = useGame((s) => s.session?.mode);
  if (!h) return null;
  const cat = h.item === BOARD_ASSEMBLY ? 'board' : part(h.item).cat;
  // Examination and challenge do not reveal whether the part is aligned.
  const guide = !demo && mode !== 'exam' && mode !== 'challenge';
  const turnIt = guide && h.rot !== 0;
  const hint = turnIt ? (cat === 'cpu' ? T.ui.turnCpu : cat === 'ram' ? T.ui.turnRam : T.ui.turnAny)
    : guide && (cat === 'cpu' || cat === 'ram') ? T.ui.aligned
    : h.turn ? fill(T.ui.rotated, { deg: h.turn }) : T.ui.dragHint;
  return <div data-panel className="rise absolute inset-x-2 bottom-2 z-20 mx-auto flex max-w-lg items-center gap-2 rounded-lg border border-sel bg-panel p-2">
    <Thumb id={h.item === BOARD_ASSEMBLY ? useGame.getState().session!.build.board!.id : h.item} className="size-11 shrink-0" />
    <div className="min-w-0 flex-1"><p dir="auto" className="truncate text-sm font-semibold rtl:text-right">{name(h.item)}</p><p className={`text-xs leading-snug ${turnIt ? 'text-wait' : 'text-mute'}`}>{hint}</p></div>
    {!demo && <><button className={`${turnIt ? 'btn-main min-h-10! px-3.5! py-1.5! text-sm!' : 'btn'} shrink-0`} onClick={rotate} title="R"><Icon n="rotate" className="size-4.5" /><span className="max-sm:sr-only">{T.ui.rotate}</span></button>
      <button className="icon-btn" onClick={() => hold(null)} aria-label={T.ui.drop} title={`${T.ui.drop} (Esc)`}><Icon n="close" /></button></>}
  </div>;
}

export function ViewBar() {
  const T = useT();
  const { look, exploded, glass, set, held, status, view } = useGame();
  if (held || status !== 'play') return null;
  const V = [['over', T.ui.vOver], ['bench', T.ui.vBench], ['in', T.ui.vIn], ['front', T.ui.vFront], ['rear', T.ui.vRear]] as const;
  return <div data-panel role="toolbar" aria-label={T.ui.views} className="panel absolute bottom-2 left-1/2 z-10 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-lg border border-line p-1">
    {V.map(([v, t]) => <button key={v} aria-pressed={view.v === v} onClick={() => look(v)} className={`min-h-9 rounded px-2.5 text-[13px] font-medium whitespace-nowrap ${view.v === v ? 'bg-raise text-bone' : 'text-mute hover:text-bone'}`}>{t}</button>)}
    <span className="mx-0.5 h-5 w-px shrink-0 bg-line" />
    <button aria-pressed={exploded} title={T.ui.explode} aria-label={T.ui.explode} onClick={() => { set({ exploded: !exploded }); look('in'); }} className={`grid size-9 shrink-0 place-items-center rounded ${exploded ? 'bg-bone text-ink' : 'text-mute hover:text-bone'}`}><Icon n="layers" className="size-4.5" /></button>
    <button aria-pressed={glass} title={T.ui.panel} aria-label={T.ui.panel} onClick={() => set({ glass: !glass })} className={`grid size-9 shrink-0 place-items-center rounded ${glass ? 'bg-bone text-ink' : 'text-mute hover:text-bone'}`}><Icon n="glass" className="size-4.5" /></button>
  </div>;
}

const TONES = { good: 'border-ok text-ok', partial: 'border-wait text-wait', warn: 'border-wait text-wait', bad: 'border-bad text-bad' };
export function Toast() {
  const t = useGame((s) => s.toast);
  // An introduction card fills the bottom of the view, so the message moves up instead of covering it.
  const intro = useGame((s) => !!s.intro);
  return <div aria-live="polite" className={`pointer-events-none absolute inset-x-3 z-30 flex justify-center ${intro ? 'top-16' : 'bottom-20'}`}>
    {t && <p key={t.id} className={`rise flex max-w-md items-center gap-2.5 rounded-lg border bg-panel px-3.5 py-2 text-sm font-medium ${TONES[t.tone]}`}><Icon n={t.tone === 'bad' || t.tone === 'warn' ? 'warn' : 'check'} className="size-4.5 shrink-0" /><span className="text-bone">{t.text}</span></p>}
  </div>;
}

export const Explain = ({ code, p }: { code: string; p: Record<string, string | number> }) => {
  const T = useT(), lang = useGame((s) => s.lang);
  const x = errText(lang, code, p);
  return <dl className="space-y-3 text-[15px] leading-relaxed">{[T.ui.what, T.ui.whyWrong, T.ui.correct, T.ui.fix].map((h, i) => <div key={h}><dt className="text-[13px] font-semibold text-mute">{h}</dt><dd className={i === 3 ? 'font-medium' : ''}>{x[i]}</dd></div>)}</dl>;
};
/** Mistakes that are fixed by turning the part that is still in the player's hand. */
const TURN_CODES = ['cpuRot', 'ramNotch', 'm2Key', 'boardRot', 'driveRot', 'psuRot', 'gpuRot', 'fanRot'];
export function ErrorCard() {
  const T = useT();
  const c = useGame((s) => s.card);
  const held = useGame((s) => s.held);
  if (!c) return null;
  const close = () => useGame.getState().set({ card: null });
  const turn = !!held && TURN_CODES.includes(c.code);
  const bad = c.tone === 'bad';
  return <div role="alertdialog" aria-label={bad ? T.ui.errTitle : T.ui.warnTitle} data-panel className={`rise panel absolute inset-x-2 bottom-2 z-40 mx-auto max-h-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-xl border-2 p-4 ${bad ? 'border-bad' : 'border-wait'}`}>
    <h2 className={`mb-3 flex items-center gap-2 text-lg font-semibold ${bad ? 'text-bad' : 'text-wait'}`}><Icon n="warn" />{bad ? T.ui.errTitle : T.ui.warnTitle}</h2>
    <Explain code={c.code} p={c.p} />
    {/* The card covers the held-part bar, so the fix has to be available here too. */}
    <div className="mt-4 flex gap-2">
      {turn && <button autoFocus className="btn-main flex-1" onClick={() => { useGame.getState().rotate(); close(); }}><Icon n="rotate" className="size-4.5" />{T.ui.rotate}</button>}
      <button autoFocus={!turn} className={`${turn ? 'btn min-h-11!' : 'btn-main'} flex-1`} onClick={close}>{T.ui.gotIt}</button>
    </div>
  </div>;
}

export function InfoCard() {
  const T = useT(), name = useItem();
  const { info, set, run, lang, status, hold } = useGame();
  const b = useGame((s) => s.session?.build);
  if (!info || !b) return null;
  const p = part(info.item), t = T.topics[p.cat];
  const blockers = info.key ? removeBlockers(b, info.key) : [];
  return <Modal title={name(info.item)} onClose={() => set({ info: null })} wide>
    <div className="grid gap-6 sm:grid-cols-2">
      <div><Thumb id={info.item} className="mx-auto mb-4 h-44 w-full" /><h3 className="mb-1 font-semibold">{T.ui.specs}</h3><SpecTable p={p} />
        {info.key && <p className="mt-4 text-sm text-mute">{T.ui.installed}: {keyName(lang, info.key)}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {info.key && <button className="btn" disabled={status !== 'play'} onClick={() => { const k = info.key!; set({ info: null }); run({ t: 'remove', key: k }); }}>{T.ui.remove}</button>}
          {!info.key && <button className="btn-main" onClick={() => { set({ info: null }); hold(info.item); }}>{T.ui.select}</button>}
        </div>
        {!!blockers.length && <p className="mt-2 text-sm text-wait">{errText(lang, 'removeBlocked', { first: blockers.join(',') })[3]}</p>}
      </div>
      <TopicText t={t} />
    </div>
  </Modal>;
}
export const TopicText = ({ t }: { t: string[] }) => { const T = useT(); return <dl className="space-y-3.5 text-[15px] leading-relaxed">{[T.ui.description, T.ui.function, T.ui.location, T.ui.compat, T.ui.commonMistakes].map((h, i) => <div key={h}><dt className="text-[13px] font-semibold text-mute">{h}</dt><dd>{t[i + 1]}</dd></div>)}</dl>; };

export function Report() {
  const T = useT(), lang = useGame((s) => s.lang);
  const b = useGame((s) => s.session!.build);
  const set = useGame((s) => s.set);
  const issues = validate(b), err = issues.filter((i) => i.sev === 'error').length;
  const p = powerBudget(b);
  return <Modal title={T.ui.report} onClose={() => set({ report: false })} wide>
    <p className={`mb-4 text-[15px] font-medium ${err ? 'text-bad' : issues.length ? 'text-wait' : 'text-ok'}`}>{err ? fill(T.ui.reportBad, { n: err }) : issues.length ? fill(T.ui.reportWarn, { n: issues.length }) : T.ui.reportClean}</p>
    <ul className="divide-y divide-line">{issues.map((i, n) => { const x = errText(lang, i.code, i.p); return <li key={n}><details className="group"><summary className="flex cursor-pointer list-none items-start gap-3 py-2.5"><span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${i.sev === 'error' ? 'bg-bad' : 'bg-wait'}`} /><span className="flex-1 text-[15px]">{x[0]}<span className="block text-[13px] text-mute">{i.sev === 'error' ? T.ui.mandatory : T.ui.practice}: {x[3]}</span></span><Icon n="down" className="mt-1 size-4 text-mute group-open:rotate-180" /></summary><div className="space-y-1 ps-6 pb-3 text-sm leading-relaxed text-mute"><p>{x[1]}</p><p>{x[2]}</p></div></details></li>; })}</ul>
    {!!p.total && <div className="mt-5 rounded-lg bg-raise p-4 text-sm"><p className="mb-2 flex flex-wrap justify-between gap-x-4 font-semibold"><span>{T.ui.powerUse}: <span className="tabular-nums">{p.total} {T.ui.watts}</span></span><span>{T.ui.powerRec}: <span className="tabular-nums">{p.recommended} {T.ui.watts}</span></span></p><div className="grid grid-cols-2 gap-x-6 gap-y-1 text-mute sm:grid-cols-3">{p.rows.filter((r) => r.w).map((r) => <span key={r.k} className="flex justify-between gap-3">{T.budget[r.k]}<span className="text-bone tabular-nums">{r.w}</span></span>)}</div></div>}
  </Modal>;
}
