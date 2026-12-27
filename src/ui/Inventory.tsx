import { useEffect, useRef, useState } from 'react';
import { useGame } from '../store/game';
import { GROUPS, groupOf, kit, part, PARTS, partsForTier, type Group } from '../data/parts';
import { LEVEL_GROUPS } from '../engine/steps';
import { BOARD_ASSEMBLY, installedKeys } from '../engine/rules';
import { fill, keyName } from '../i18n';
import { startDrag } from '../scene/stage';
import { brief, Icon, Thumb, useItem, useT } from './common';

export function Inventory() {
  const T = useT(), name = useItem();
  const s = useGame((g) => g.session)!;
  const step = useGame((g) => g.step());
  const lang = useGame((g) => g.lang);
  const guided = s.mode === 'guided';
  const [tab, setTab] = useState<Group | 'installed'>('chassis');
  const act = step?.next(s.build, kit(s.kitId)) ?? null;
  const want = act?.t === 'place' && act.item !== BOARD_ASSEMBLY ? act.item : null;
  const shelf = s.strictCatalog && s.tier !== null ? partsForTier(s.tier) : PARTS;
  const groups = GROUPS.filter((g) => s.tier !== null ? shelf.some((p) => groupOf(p.cat) === g.id) : !guided || LEVEL_GROUPS[s.level].includes(g.id) || (want && groupOf(part(want).cat) === g.id));
  const wantGroup = want ? groupOf(part(want).cat) : null;
  // Open the drawer that the current step needs.
  useEffect(() => { if (wantGroup) setTab(wantGroup); }, [wantGroup, step?.id]);
  const active = tab === 'installed' || groups.some((g) => g.id === tab) ? tab : groups[0]?.id ?? 'installed';
  useEffect(() => { if (s.mode === 'trouble') setTab('installed'); }, [s.mode]);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = want && list.current?.querySelector(`[data-item="${want}"]`);
    if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); else list.current?.scrollTo({ top: 0, left: 0 });
  }, [want, active]);
  const items = active === 'installed' ? [] : shelf.filter((p) => groupOf(p.cat) === active);
  const keys = installedKeys(s.build);

  return <section data-panel aria-label={T.ui.inventory} className="panel flex min-h-0 min-w-0 flex-col border-line [grid-area:parts] max-md:border-t md:flex-row md:border-e">
    <div role="tablist" aria-label={T.ui.inventory} className="flex shrink-0 gap-0.5 overflow-x-auto p-1.5 md:w-[104px] md:flex-col md:overflow-y-auto md:border-e md:border-line">
      {[...groups.map((g) => ({ id: g.id as Group | 'installed', t: T.groups[g.id] })), { id: 'installed' as const, t: `${T.ui.installed} (${keys.length})` }].map((g) =>
        <button key={g.id} role="tab" aria-selected={active === g.id} onClick={() => setTab(g.id)} className={`min-h-10 shrink-0 rounded-md px-2.5 text-start text-[13px] leading-tight font-medium whitespace-nowrap md:whitespace-normal ${active === g.id ? 'bg-bone text-ink' : 'text-mute hover:bg-raise hover:text-bone'} ${wantGroup === g.id && active !== g.id ? 'text-wait!' : ''}`}>{g.t}</button>)}
    </div>
    <div ref={list} role="tabpanel" className="flex min-h-0 min-w-0 flex-1 gap-1.5 overflow-auto p-1.5 max-md:h-[112px] md:flex-col">
      {items.map((p) => <Card key={p.id} id={p.id} title={name(p.id)} sub={brief(p, T)} star={want === p.id} />)}
      {active !== 'installed' && s.strictCatalog && <div className="flex shrink-0 flex-col justify-center gap-1.5 p-2 text-xs text-mute max-md:w-44"><span>{fill(T.ui.tShelf, { n: s.tier! })}</span><button className="btn text-start text-[13px]!" onClick={() => useGame.getState().openCatalog()}>{T.ui.tFull}</button></div>}
      {active === 'installed' && (keys.length ? keys.map((k) => <button key={k.key} onClick={() => useGame.getState().set({ info: k, card: null })} className="flex shrink-0 items-center gap-3 rounded-lg p-2 text-start hover:bg-raise max-md:w-52">
        <Thumb id={k.item} className="size-11 shrink-0" /><span className="min-w-0">{/* English names keep their beginning when shortened in the Arabic layout. */}<span dir="auto" className="block truncate text-sm font-medium rtl:text-right">{name(k.item)}</span><span className="block truncate text-xs text-mute">{keyName(lang, k.key)}</span></span>
      </button>) : <p className="p-3 text-sm text-mute">{T.ui.installedNone}</p>)}
    </div>
  </section>;
}

function Card({ id, title, sub, star }: { id: string; title: string; sub: string; star: boolean }) {
  const T = useT();
  const held = useGame((s) => s.held?.item === id);
  return <div data-item={id} className={`relative flex shrink-0 rounded-lg border transition-colors max-md:w-[168px] ${held ? 'border-sel bg-sel/15' : star ? 'border-wait/70 bg-raise' : 'border-transparent bg-raise/60 hover:bg-raise'}`}>
    <button aria-pressed={held} onPointerDown={(e) => startDrag(e, id)} onClick={(e) => { if (e.detail === 0) useGame.getState().hold(held ? null : id); }} onDragStart={(e) => e.preventDefault()}
      className="flex min-w-0 flex-1 cursor-grab touch-pan-x items-center gap-2.5 p-2 text-start select-none active:cursor-grabbing md:touch-pan-y">
      <Thumb id={id} className="size-14 shrink-0" />
      <span className="min-w-0 pe-5"><span className="block text-[13.5px] leading-snug font-medium">{title}</span>{sub && <span className="block text-xs text-mute"><bdi>{sub}</bdi></span>}{star && <span className="block text-xs font-medium text-wait">{T.ui.recommended}</span>}</span>
    </button>
    <button aria-label={`${T.ui.learn}: ${title}`} title={T.ui.learn} onClick={() => useGame.getState().set({ info: { item: id }, card: null })} className="absolute end-0.5 top-0.5 grid size-8 place-items-center rounded text-mute hover:text-bone"><Icon n="info" className="size-4" /></button>
  </div>;
}
