import { canContinue, useGame } from '../store/game';
import { finishedTiers } from '../store/save';
import { CARD_OF, newParts, TIER_CARDS, TIERS, type ProgressionTier } from '../data/parts';
import { TIER_PLAY, tierReached, type Mode } from '../engine/modes';
import { BOOT_CHAIN, type BootFail } from '../engine/boot';
import { isGuidedTier } from '../engine/steps';
import { fill } from '../i18n';
import { unlockAudio } from '../audio/audio';
import { Icon, Modal, Thumb, useItem, useT } from './common';

/** A part that illustrates a card. Cards about an idea have no picture. */
const PICTURE: Record<string, string> = {
  case: 'case-atx', board: 'mb-z790-atx', ram: 'ram-d5-16', drive: 'ssd-sata', fan: 'fan-120', cpu: 'cpu-14600k', screws: 'standoffs', paste: 'paste', cooler: 'cool-tower', psu: 'psu-650', budget: 'psu-650', cables: 'cb-atx24', gpu: 'gpu-4060',
};

const CardLines = ({ id }: { id: string }) => {
  const T = useT();
  return <dl className="space-y-1.5 text-[15px] leading-snug">{[T.ui.cardWhat, T.ui.cardWhere, T.ui.cardWrong].map((h, i) => <div key={h}><dt className={`inline font-semibold ${i === 2 ? 'text-wait' : 'text-mute'}`}>{h}: </dt><dd className="inline">{T.cards[id][i + 1]}</dd></div>)}</dl>;
};
/** The three-line introduction. Over the bench it never blocks the work: picking up a part puts it away. */
export function IntroCard({ modal = false }: { modal?: boolean }) {
  const T = useT();
  const { intro: id, card, closeIntro } = useGame();
  if (!id || card) return null;
  const picture = PICTURE[id] && <Thumb id={PICTURE[id]} className="size-20 shrink-0" />;
  if (modal) return <Modal title={T.cards[id][0]} onClose={closeIntro}><div className="flex items-start gap-4">{picture}<CardLines id={id} /></div><button className="btn-main mt-5 w-full" onClick={closeIntro}>{T.ui.gotIt}</button></Modal>;
  return <section data-panel data-intro={id} role="dialog" aria-label={T.cards[id][0]} className="rise panel absolute inset-x-2 bottom-2 z-30 mx-auto max-h-[calc(100%-4rem)] max-w-lg overflow-y-auto rounded-xl border-2 border-sel p-4">
    <div className="flex items-start gap-4">{picture}<div className="min-w-0 flex-1"><h2 className="mb-2 text-lg leading-tight font-semibold">{T.cards[id][0]}</h2><CardLines id={id} /></div></div>
    <button className="btn-main mt-3 w-full" onClick={closeIntro}>{T.ui.gotIt}</button>
  </section>;
}

/** The order in which a computer starts. After a failed boot it shows how far it came. */
export function BootChain({ fail }: { fail?: BootFail | null }) {
  const T = useT();
  const at = fail ? BOOT_CHAIN.findIndex((s) => s.fails.includes(fail)) : -1;
  return <div><h3 className="mb-2 text-sm font-semibold">{T.ui.chain}</h3>
    <ol className="flex flex-wrap items-center gap-1.5 text-[13px]">{BOOT_CHAIN.map((s, i) => { const bad = i === at, ok = i < at; return <li key={s.id} aria-current={bad ? 'step' : undefined} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 ${bad ? 'border-bad font-semibold text-bad' : ok ? 'border-ok text-ok' : 'border-line text-mute'}`}>{ok && <Icon n="check" className="size-3" />}{bad && <Icon n="warn" className="size-3.5" />}{T.chain[s.id]}</li>; })}</ol>
    <p className="mt-2 text-[13px] leading-snug text-mute">{T.ui.chainHint}</p></div>;
}

/** The ladder. Nothing is locked: progress only decides which rung is suggested. */
export function Tiers() {
  const T = useT();
  const { tier, tiersDone, best, session, go, set, start } = useGame();
  const done = finishedTiers(tiersDone, best);
  const next = TIERS.find((t) => !done.includes(t));
  return <main className="mx-auto min-h-dvh max-w-4xl px-5 py-5 sm:px-8">
    <button className="btn mb-6" onClick={() => go('home')}><Icon n="back" className="size-4.5" />{T.ui.back}</button>
    <h1 className="text-4xl font-bold">{T.ui.tiers}</h1>
    <p className="mt-1 max-w-2xl text-mute">{T.ui.tiersHint}</p>
    <p className="mt-2 max-w-2xl text-[15px]">{T.ui.tiersFree}</p>
    <div className="mt-4 mb-6 flex flex-wrap items-center gap-x-5 gap-y-3">
      <button className="btn" onClick={() => { unlockAudio(); start('free', {}); }}><Icon n="layers" className="size-4.5" />{T.ui.tFullFree}</button>
      <span className="text-sm text-mute">{fill(T.ui.tCount, { n: done.length, of: TIERS.length })}</span>
    </div>
    <ol>{TIERS.map((t) => { const open = t === tier; return <li key={t} className="relative ps-14 pb-3">
      {/* The rail that joins the rungs */}
      {t < 5 && <span aria-hidden className={`absolute start-[21px] top-11 bottom-0 w-0.5 ${done.includes(t) ? 'bg-ok' : 'bg-line'}`} />}
      <span className={`head absolute start-0 top-2 grid size-11 place-items-center rounded-full border-2 bg-ink text-xl font-bold tabular-nums ${done.includes(t) ? 'border-ok text-ok' : t === next ? 'border-bone' : 'border-line text-mute'}`}>{t}</span>
      <section className={`panel rounded-lg border ${open ? 'border-mute' : 'border-line'}`}>
        <h2><button aria-expanded={open} onClick={() => set({ tier: t })} className="flex min-h-15 w-full items-center gap-3 rounded-lg px-4 py-2.5 text-start hover:bg-raise">
          <span className="min-w-0 flex-1"><span className="sr-only">{fill(T.ui.tierN, { n: t })}. </span><span className="head block text-xl leading-tight font-semibold">{T.tiers[t][0]}</span><span className="block text-sm font-normal text-mute">{T.tiers[t][1]}</span></span>
          <span className={`shrink-0 text-end text-sm font-medium max-sm:max-w-24 ${done.includes(t) ? 'text-ok' : t === next ? '' : 'text-mute'}`}>{done.includes(t) ? <><Icon n="check" className="inline size-5" /><span className="sr-only">{T.ui.done}</span></> : t === next ? T.ui.tNextUp : tierReached(t, done) ? '' : fill(T.ui.tAfter, { n: t - 1 })}</span>
          <Icon n={open ? 'up' : 'down'} className="size-4.5 shrink-0 text-mute" />
        </button></h2>
        {open && <TierDetails t={t} best={best} />}
      </section>
    </li>; })}</ol>
    {canContinue(session) && session!.tier !== null && <button className="btn mt-3" onClick={() => { unlockAudio(); set({ screen: 'game', status: 'play', view: { v: 'over', id: 1 } }); }}><Icon n="play" className="size-4" />{T.ui.continue}: {session!.tier}. {T.tiers[session!.tier!][0]}</button>}
    <IntroCard modal />
  </main>;
}

function TierDetails({ t, best }: { t: ProgressionTier; best: Record<string, number> }) {
  const T = useT(), name = useItem();
  const { start, openCard } = useGame();
  const play = (mode: Mode, ref: string) => { unlockAudio(); start(mode, { ref, tier: t }); };
  const modes = [...new Set(TIER_PLAY[t].map((p) => p.mode))];
  return <div className="border-t border-line px-4 pt-4 pb-5">
    <dl className="grid gap-x-8 gap-y-3 text-[15px] leading-relaxed sm:grid-cols-2">{[[T.ui.tGoal, T.tiers[t][2]], [T.ui.tSimple, T.tiers[t][3]]].map(([h, x]) => <div key={h}><dt className="text-[13px] font-semibold text-mute">{h}</dt><dd>{x}</dd></div>)}</dl>
    {isGuidedTier(t) && <p className="mt-3 text-sm text-mute">{T.ui.tCalm}</p>}
    <h3 className="mt-5 mb-2 text-[13px] font-semibold text-mute">{T.ui.tNew}</h3>
    <ul className="flex flex-wrap gap-1.5">{newParts(t).map((p) => <li key={p.id}><button title={name(p.id)} aria-label={fill(T.ui.cardOpen, { title: name(p.id) })} onClick={() => openCard(CARD_OF[p.cat])} className="block rounded-md bg-raise p-1 hover:outline-2 hover:outline-mute"><Thumb id={p.id} className="size-12" /></button></li>)}</ul>
    <h3 className="mt-5 mb-2 text-[13px] font-semibold text-mute">{T.ui.tIdeas}</h3>
    <ul className="flex flex-wrap gap-2">{TIER_CARDS[t].map((c) => <li key={c}><button className="btn" onClick={() => openCard(c)}><Icon n="info" className="size-4" />{T.cards[c][0]}</button></li>)}</ul>
    {isGuidedTier(t) ? <button className="btn-main mt-6 w-full sm:w-auto sm:px-8!" onClick={() => play('guided', '')}><Icon n="play" className="size-4.5" />{T.ui.tStart}</button>
      : modes.map((m) => <div key={m} className="mt-6"><h3 className="mb-2 text-lg font-semibold">{T.modes[m][0]}</h3>
        <div className="grid gap-2 sm:grid-cols-3">{TIER_PLAY[t].filter((p) => p.mode === m).map(({ ref }) => { const [title, text] = m === 'trouble' ? T.scenarios[ref] : T.orders[ref], got = best[`${m}:${ref}`]; return <button key={ref} onClick={() => play(m, ref)} className="rounded-lg border border-line p-3 text-start hover:border-mute hover:bg-raise"><span className="flex items-start gap-2"><span className="head flex-1 text-base leading-tight font-semibold">{title}</span>{!!got && <span className="shrink-0 text-sm font-semibold text-ok">{m === 'trouble' ? <Icon n="check" className="size-4.5" /> : got}</span>}</span><span className="mt-1 block text-sm leading-snug text-mute">{text}</span></button>; })}</div></div>)}
  </div>;
}
