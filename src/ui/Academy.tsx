import { useState } from 'react';
import { useGame } from '../store/game';
import { part, partsOf } from '../data/parts';
import type { Cat } from '../engine/types';
import { Viewer } from '../scene/Studio';
import { Icon, SpecTable, Thumb, useItem, useT } from './common';
import { TopicText } from './Hud';

const CATS: Cat[] = ['case', 'board', 'cpu', 'ram', 'm2', 'sata', 'cooler', 'paste', 'fan', 'psu', 'gpu', 'fastener', 'cable'];
export default function Academy() {
  const T = useT(), name = useItem();
  const { academyCat, set, go } = useGame();
  const cat = academyCat as Cat;
  const [pick, setPick] = useState<Record<string, string>>({});
  const id = pick[cat] ?? partsOf(cat)[0].id;
  const t = T.topics[cat];
  return <main className="mx-auto flex min-h-dvh max-w-7xl flex-col px-4 py-4 sm:px-6">
    <div className="mb-4 flex items-center gap-4"><button className="btn" onClick={() => go('home')}><Icon n="back" className="size-4.5" />{T.ui.back}</button><h1 className="text-2xl font-bold sm:text-3xl">{T.ui.academy}</h1></div>
    <nav aria-label={T.ui.academy} className="mb-4 flex gap-1 overflow-x-auto pb-2">{CATS.map((c) => <button key={c} aria-current={c === cat} onClick={() => set({ academyCat: c })} className={`flex w-24 shrink-0 flex-col items-center gap-1 rounded-lg p-2 text-center text-xs leading-tight font-medium ${c === cat ? 'bg-bone text-ink' : 'text-mute hover:bg-panel hover:text-bone'}`}><Thumb id={partsOf(c)[0].id} className="size-14" />{T.topics[c][0]}</button>)}</nav>
    <div className="grid flex-1 grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="flex min-h-0 min-w-0 flex-col"><div className="panel h-[44dvh] min-h-64 rounded-xl lg:h-auto lg:flex-1"><Viewer id={id} /></div>
        <h2 className="mt-3 mb-2 text-sm font-semibold text-mute">{T.ui.models}</h2>
        <div className="flex gap-2 overflow-x-auto pb-1">{partsOf(cat).map((p) => <button key={p.id} aria-pressed={p.id === id} onClick={() => setPick({ ...pick, [cat]: p.id })} className={`flex w-36 shrink-0 items-center gap-2 rounded-lg border-2 p-2 text-start text-xs leading-tight font-medium ${p.id === id ? 'border-sel' : 'border-line hover:border-mute'}`}><Thumb id={p.id} className="size-10 shrink-0" />{name(p.id)}</button>)}</div></div>
      <div className="lg:max-h-[calc(100dvh-14rem)] lg:overflow-y-auto lg:pe-2"><h2 className="mb-3 text-3xl font-bold">{t[0]}</h2><TopicText t={t} /><h3 className="mt-6 mb-1 font-semibold">{name(id)}</h3><SpecTable p={part(id)} /></div>
    </div>
  </main>;
}
