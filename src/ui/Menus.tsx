import { useState } from 'react';
import { canContinue, useGame } from '../store/game';
import { finishedTiers } from '../store/save';
import { KITS, kit, TIERS, type ProgressionTier } from '../data/parts';
import { isGuidedTier, LEVELS } from '../engine/steps';
import { ORDERS, SCENARIOS, TIER_PLAY, type Mode } from '../engine/modes';
import { fill } from '../i18n';
import { sessionTitle } from './Hud';
import { clock, Icon, Modal, Thumb, useT } from './common';
import { unlockAudio } from '../audio/audio';

const LangSwitch = () => { const { lang, set } = useGame(); return <button className="btn" lang={lang === 'en' ? 'ar' : 'en'} onClick={() => set({ lang: lang === 'en' ? 'ar' : 'en' })}>{lang === 'en' ? 'العربية' : 'English'}</button>; };

export function Home() {
  const T = useT();
  const { go, session, set, levels, best, tiersDone } = useGame();
  const rungs = finishedTiers(tiersDone, best).length;
  const doneCount = new Set(Object.keys(levels).filter((k) => k.startsWith('atx-intel:'))).size;
  const top = (m: Mode) => Math.max(0, ...Object.entries(best).filter(([k]) => k.startsWith(m + ':')).map(([, v]) => v));
  const status: Partial<Record<Mode, string>> = {
    guided: doneCount ? `${doneCount} / ${LEVELS}` : '', challenge: top('challenge') ? `${T.ui.best}: ${top('challenge')}` : '', exam: top('exam') ? `${T.ui.best}: ${top('exam')}` : '',
    trouble: Object.keys(best).filter((k) => k.startsWith('trouble:')).length ? `${Object.keys(best).filter((k) => k.startsWith('trouble:')).length} / ${SCENARIOS.length}` : '',
  };
  const pick = (m: Mode) => { unlockAudio(); if (m === 'free') useGame.getState().start('free', {}); else go('setup', m); };
  return <main className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5 py-5 sm:px-8">
    <div className="flex justify-end gap-2"><LangSwitch /><button className="btn" onClick={() => set({ settings: true })}><Icon n="gear" className="size-4.5" />{T.ui.settings}</button></div>
    <div className="grid flex-1 items-center gap-8 py-6 lg:grid-cols-[1.05fr_1fr]">
      <div>
        <h1 className="text-5xl leading-[1.02] font-bold sm:text-7xl">{T.ui.title}</h1>
        <p className="mt-4 max-w-md text-lg text-mute">{T.ui.subtitle}</p>
        <div className="mt-8 grid max-w-lg grid-cols-4 gap-2" aria-hidden>{['mb-z790-atx', 'cpu-14600k', 'gpu-4070s', 'cool-tower', 'ram-d5-16', 'psu-850', 'nvme-g4', 'fan-120'].map((i) => <Thumb key={i} id={i} className="aspect-square w-full" />)}</div>
      </div>
      <nav className="flex flex-col gap-2" aria-label={T.ui.title}>
        {canContinue(session) && <button className="mb-1 flex items-center gap-4 rounded-lg bg-bone p-4 text-start text-ink hover:bg-white" onClick={() => { unlockAudio(); set({ screen: 'game', status: 'play', view: { v: 'over', id: 1 } }); }}>
          <Icon n="play" className="size-6" /><span><span className="head block text-xl font-semibold">{T.ui.continue}</span><span className="text-sm opacity-75">{session!.tier !== null ? `${T.ui.tiers}: ${sessionTitle(T, session!)}` : `${T.modes[session!.mode][0]}${session!.mode === 'guided' ? `: ${sessionTitle(T, session!)}` : ''}`}</span></span></button>}
        <button onClick={() => { unlockAudio(); go('tiers'); }} className="panel flex items-center gap-4 rounded-lg border border-mute p-4 text-start transition-colors hover:border-bone hover:bg-raise">
          <span className="flex-1"><span className="head block text-xl font-semibold">{T.ui.tiers}</span><span className="block text-sm leading-snug text-mute">{T.ui.tiersHint}</span></span>{!!rungs && <span className="shrink-0 text-sm font-semibold tabular-nums">{rungs} / {TIERS.length}</span>}</button>
        {(['guided', 'free', 'challenge', 'trouble', 'exam'] as Mode[]).map((m) => <button key={m} onClick={() => pick(m)} className="panel flex items-center gap-4 rounded-lg border border-line p-4 text-start transition-colors hover:border-mute hover:bg-raise">
          <span className="flex-1"><span className="head block text-xl font-semibold">{T.modes[m][0]}</span><span className="block text-sm leading-snug text-mute">{T.modes[m][1]}</span></span>{status[m] && <span className="shrink-0 text-sm font-semibold tabular-nums">{status[m]}</span>}</button>)}
        <button className="flex items-center gap-4 rounded-lg p-4 text-start hover:bg-panel" onClick={() => go('academy')}><span className="flex-1"><span className="head block text-xl font-semibold">{T.ui.academy}</span><span className="block text-sm leading-snug text-mute">{T.ui.academyHint}</span></span></button>
      </nav>
    </div>
  </main>;
}

export function Setup() {
  const T = useT();
  const { setup, go, start, levels, best } = useGame();
  const [kid, setKid] = useState(() => { const id = useGame.getState().session?.kitId; return KITS.some((k) => k.id === id) ? id! : 'atx-intel'; });
  const title = { guided: T.ui.chooseMission, challenge: T.ui.chooseOrder, exam: T.ui.chooseOrder, trouble: T.ui.chooseFault, free: '' }[setup];
  const run = (o: Parameters<typeof start>[1]) => { unlockAudio(); start(setup, o); };
  const cell = 'panel rounded-lg border border-line p-4 text-start transition-colors hover:border-mute hover:bg-raise';
  return <main className="mx-auto min-h-dvh max-w-5xl px-5 py-5 sm:px-8">
    <button className="btn mb-6" onClick={() => go('home')}><Icon n="back" className="size-4.5" />{T.ui.back}</button>
    <h1 className="text-4xl font-bold">{T.modes[setup][0]}</h1><p className="mt-1 mb-6 max-w-2xl text-mute">{T.modes[setup][1]}</p>
    {setup === 'guided' && <>
      <button className="btn mb-8" onClick={() => go('tiers')}><Icon n="layers" className="size-4.5" />{T.ui.tiers} (0–5)</button>
      <h2 className="mb-2 text-lg font-semibold">{T.ui.chooseKit}</h2>
      <div role="radiogroup" className="mb-8 grid gap-2 sm:grid-cols-3">{KITS.map((k) => <button key={k.id} role="radio" aria-checked={kid === k.id} onClick={() => setKid(k.id)} className={`flex items-center gap-3 rounded-lg border-2 p-3 text-start ${kid === k.id ? 'border-sel bg-sel/10' : 'border-line hover:border-mute'}`}><Thumb id={k.case} className="h-20 w-16 shrink-0" /><span><span className="head block text-lg font-semibold">{T.kits[k.id][0]}</span><span className="text-sm leading-snug text-mute">{T.kits[k.id][1]}</span></span></button>)}</div>
    </>}
    <h2 className="mb-2 text-lg font-semibold">{title}</h2>
    <div className="grid gap-2 sm:grid-cols-2">
      {setup === 'guided' && T.levels.map(([t, d], i) => { const m = levels[`${kit(kid).id}:${i + 1}`]; return <button key={t} className={`${cell} flex gap-4`} onClick={() => run({ level: i + 1, kitId: kid })}><span className="head w-8 shrink-0 text-3xl leading-none font-bold text-mute tabular-nums">{i + 1}</span><span className="flex-1"><span className="head block text-lg leading-tight font-semibold">{t}</span><span className="block text-sm leading-snug text-mute">{d}</span></span>{m !== undefined && <span className="shrink-0 text-end text-sm text-ok"><Icon n="check" className="ms-auto size-5" />{T.ui.mistakes}: {m}</span>}</button>; })}
      {(setup === 'exam' || setup === 'challenge') && ORDERS.map((o) => { const sc = best[`${setup}:${o.id}`]; return <button key={o.id} className={cell} onClick={() => run({ ref: o.id, kitId: o.ff === 'ITX' ? 'itx-amd' : o.ff === 'mATX' ? 'matx-amd' : 'atx-intel' })}><span className="head block text-lg font-semibold">{T.orders[o.id][0]}</span><span className="block text-sm text-mute">{T.orders[o.id][1]}</span><span className="mt-2 flex gap-5 text-sm font-medium">{setup === 'challenge' && <span className="tabular-nums">{T.ui.timeLeft}: {clock(o.minutes * 60)}</span>}{!!sc && <span className="text-ok">{T.ui.best}: {sc}</span>}</span></button>; })}
      {setup === 'trouble' && SCENARIOS.map((x) => <button key={x.id} className={`${cell} flex items-start gap-3`} onClick={() => run({ ref: x.id })}><span className="flex-1"><span className="head block text-lg font-semibold">{T.scenarios[x.id][0]}</span><span className="block text-sm text-mute">{T.scenarios[x.id][1]}</span></span>{best[`trouble:${x.id}`] && <Icon n="check" className="size-5 text-ok" />}</button>)}
    </div>
  </main>;
}

export function Settings() {
  const T = useT();
  const g = useGame();
  const [sure, setSure] = useState(false);
  const Row = ({ t, on, k }: { t: string; on: boolean; k: 'music' | 'sound' | 'autoCam' }) => <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 border-b border-line"><span>{t}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => { unlockAudio(); g.set({ [k]: e.target.checked }); }} className="size-5 accent-[#5cabff]" /></label>;
  return <Modal title={T.ui.settings} onClose={() => g.set({ settings: false })}>
    <div className="flex min-h-12 items-center justify-between gap-4 border-b border-line pb-2"><span>{T.ui.language}</span><LangSwitch /></div>
    <Row t={T.ui.music} on={g.music} k="music" /><Row t={T.ui.sfx} on={g.sound} k="sound" /><Row t={T.ui.autoCam} on={g.autoCam} k="autoCam" />
    <div className="flex min-h-14 items-center justify-between gap-4 border-b border-line"><span>{T.ui.quality}</span><button className="btn" onClick={() => g.set({ quality: g.quality === 'high' ? 'low' : 'high', autoLow: false })}>{g.quality === 'high' && !g.autoLow ? T.ui.high : T.ui.low}</button></div>
    {g.screen === 'home' && <button className={`btn mt-4 w-full ${sure ? 'border-bad! text-bad!' : ''}`} onClick={() => { if (sure) g.wipe(); setSure(!sure); }}>{sure ? T.ui.resetConfirm : T.ui.resetProgress}</button>}
  </Modal>;
}

export function Pause() {
  const T = useT();
  const { set, restart, go } = useGame();
  return <Modal title={T.ui.paused} onClose={() => set({ paused: false })}>
    <div className="grid gap-2"><button autoFocus className="btn-main" onClick={() => set({ paused: false })}>{T.ui.resume}</button><button className="btn" onClick={restart}>{T.ui.restart}</button><button className="btn" onClick={() => set({ settings: true })}>{T.ui.settings}</button><button className="btn" onClick={() => go('home')}>{T.ui.menu}</button></div>
  </Modal>;
}

export function Outcome() {
  const T = useT();
  const { outcome: o, session: s, start, restart, go, set, best } = useGame();
  if (!o || !s) return null;
  const next = o.kind === 'level' && s.level < LEVELS;
  const t = s.tier;
  // Where a tier leads: the next broken computer of the clinic first, then the tier above.
  const pc = t === 4 ? TIER_PLAY[4].find((p) => !best[`${p.mode}:${p.ref}`]) : undefined;
  const up = t !== null && t < 5 && !pc ? ((t + 1) as ProgressionTier) : null;
  const climb = () => { if (pc) start(pc.mode, { ref: pc.ref, tier: 4 }); else if (isGuidedTier(up)) start('guided', { tier: up }); else if (up !== null) { set({ tier: up }); go('tiers'); } };
  const climbs = !!pc || up !== null;
  const title = t !== null && t < 5 && !pc ? fill(T.ui.tDone, { n: t }) : { level: T.ui.complete, built: T.ui.built, repaired: T.ui.repaired, timeout: T.ui.timeUp, submitted: T.ui.submitted }[o.kind];
  const text = t !== null && t < 5 && !pc ? T.tiers[t][4] : { level: `${s.level}. ${T.levels[s.level - 1][0]}`, built: T.ui.builtText, repaired: T.ui.repairedText, timeout: T.ui.timeUpText, submitted: '' }[o.kind];
  return <Modal title={title} tone={o.kind === 'timeout' ? 'bad' : 'ok'}>
    {text && <p className="mb-4 text-[15px]">{text}</p>}
    {o.score && <><div className="mb-4 flex items-end gap-5"><p className="head text-6xl leading-none font-bold tabular-nums">{o.score.total}<span className="text-2xl text-mute"> / 100</span></p><p className="text-mute">{T.ui.grade} <span className="head text-3xl font-bold text-bone">{o.score.grade}</span></p></div>
      <ul className="mb-4 space-y-2.5">{o.score.rows.map((r) => <li key={r.k} className="text-sm"><span className="flex justify-between"><span>{T.score[r.k]}</span><span className="tabular-nums">{r.got} / {r.max}</span></span><span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-line"><span className={`block h-full rounded-full ${r.got >= r.max * 0.8 ? 'bg-ok' : r.got >= r.max * 0.5 ? 'bg-wait' : 'bg-bad'}`} style={{ width: `${(r.got / r.max) * 100}%` }} /></span></li>)}</ul></>}
    <dl className="mb-5 flex flex-wrap gap-x-8 gap-y-2 text-sm">{([[T.ui.time, clock(s.seconds)], s.scoringEnabled ? [T.ui.mistakes, s.mistakes] : [T.ui.tNotes, s.notes], ...(s.mode === 'guided' ? [[T.ui.hintsUsed, s.hints]] : [])] as [string, string][]).map(([k, v]) => <div key={k}><dt className="text-mute">{k}</dt><dd className="head text-2xl font-semibold tabular-nums">{v}</dd></div>)}</dl>
    <div className="grid gap-2">
      {next && <button autoFocus className="btn-main" onClick={() => start('guided', { level: s.level + 1, kitId: s.kitId, keep: true })}>{T.ui.next}: {T.levels[s.level][0]}</button>}
      {climbs && <button autoFocus className="btn-main" onClick={climb}>{pc ? `${T.ui.tNextPc}: ${T.scenarios[pc.ref][0]}` : `${T.ui.tNext}: ${up}. ${T.tiers[up!][0]}`}</button>}
      <button className={next || climbs ? 'btn' : 'btn-main'} onClick={restart}>{T.ui.replay}</button>
      {t !== null ? <button className="btn" onClick={() => go('tiers')}>{T.ui.tiers}</button> : s.mode !== 'free' && <button className="btn" onClick={() => go('setup', s.mode)}>{T.ui.allMissions}</button>}
      <button className="btn" onClick={() => go('home')}>{T.ui.menu}</button>
    </div>
  </Modal>;
}
