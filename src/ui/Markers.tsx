import { useEffect, useMemo, useRef } from 'react';
import { useGame } from '../store/game';
import { apply, availableActs, BOARD_ASSEMBLY, targetsFor } from '../engine/rules';
import { identMarkers } from '../engine/steps';
import { kit } from '../data/parts';
import { fill, socketName, type Lang } from '../i18n';
import { stage, startDrag } from '../scene/stage';
import { useT } from './common';
import { CONNECTORS } from '../data/parts';

export function useMarkerLabel() {
  const T = useT(); const lang = useGame((s) => s.lang) as Lang;
  return (id: string): string => {
    const m = T.marks, [k, a, s] = id.split(':');
    if (id in CONNECTORS) return socketName(lang, id);
    if (k === 'sc') return m.screw;
    if (k === 'so') return fill(m.so, { n: a });
    if (k === 'ram' || k === 'm2' || k === 'pcie') return a;
    if (k === 'fan') return a === 'rear' ? m.rear : fill(m.front, { n: a.slice(5) });
    if (k === 'socket') return a === 'open' ? m.socketOpen : m.socketClose;
    if (k === 'dimm') return fill({ open: m.dimmOpen, close: m.dimmClose, latch: m.dimmLatch }[a]!, { n: s });
    if (k === 'ident') return m.ident;
    if (k === 'covers') return m.covers;
    if (k === 'cooler' && a) return m.tighten;
    if (k === 'board' && a) return m.pickup;
    return m[k] ?? id;
  };
}

interface Mk { id: string; at: string; target: boolean; next: boolean; label: string; color: string; show: boolean; click: () => void; drag?: string }

export function Markers() {
  const session = useGame((s) => s.session)!;
  const held = useGame((s) => s.held);
  const hover = useGame((s) => s.hover);
  const dragging = useGame((s) => s.dragging);
  const status = useGame((s) => s.status);
  const exploded = useGame((s) => s.exploded);
  const label = useMarkerLabel();
  const b = session.build, guided = session.mode === 'guided';
  const step = useGame((s) => s.step());

  const list = useMemo<Mk[]>(() => {
    const g = useGame.getState();
    if (status !== 'play' || exploded) return [];
    const act = guided && step ? step.next(b, kit(session.kitId)) : null;
    if (held) {
      const want = act?.t === 'place' && act.item === held.item ? act.target : null;
      return targetsFor(b, held.item).map((id) => ({ id, at: id, target: true, next: id === want, label: label(id), color: 'var(--color-sel)', show: false, click: () => g.placeHeld(id) }));
    }
    if (act?.t === 'act' && act.id.startsWith('ident:'))
      return identMarkers(b, act.id.split(':')[1]).map((m) => ({ id: m.act + m.at, at: m.at, target: false, next: false, label: label('ident'), color: 'var(--color-sel)', show: false, click: () => g.run({ t: 'act', id: m.act }) }));
    let acts = availableActs(b);
    const tray = act?.t === 'place' && act.item === BOARD_ASSEMBLY;
    // Guided mode shows only what the current step needs.
    if (guided) acts = acts.filter((a) => (act?.t === 'act' && a.replace(/:[AB][12]$/, '') === act.id.replace(/:[AB][12]$/, '') && (a === act.id || a.startsWith('dimm:'))) || (tray && a === 'board:pickup'));
    if (guided && act?.t === 'act' && act.id.startsWith('dimm:open')) acts = acts.filter((a) => /[AB]2$/.test(a));
    const out: Mk[] = acts.map((id) => ({
      id, at: id, target: false, next: guided, label: label(id), color: id === 'esd' || guided ? 'var(--color-wait)' : id.startsWith('dimm:latch') || id === 'cooler:tighten' ? 'var(--color-wait)' : 'var(--color-bone)', show: guided || /^(esd|dimm:latch|cooler:tighten|board:pickup)/.test(id),
      click: () => (id === 'board:pickup' ? g.hold(BOARD_ASSEMBLY) : g.run({ t: 'act', id })), drag: id === 'board:pickup' ? BOARD_ASSEMBLY : undefined,
    }));
    if (b.caseId && b.board?.loc === 'case' && (!guided || step?.id === 'power')) out.push({ id: 'power', at: 'power', target: false, next: guided, label: label('power'), color: 'var(--color-ok)', show: true, click: () => g.powerOn() });
    return out;
  }, [b, held, status, exploded, guided, step, session.kitId, label]); // eslint-disable-line react-hooks/exhaustive-deps

  const tone = useMemo(() => {
    if (!held || !hover || session.mode === 'exam' || session.mode === 'challenge') return null;
    const r = apply(b, { t: 'place', item: held.item, target: hover, rot: held.rot });
    return !r.ok ? 'var(--color-bad)' : r.tone === 'warn' ? 'var(--color-wait)' : 'var(--color-ok)';
  }, [held, hover, b, session.mode]);

  return <div className="pointer-events-none absolute inset-0 overflow-hidden" dir="ltr">
    {list.map((m) => <Marker key={m.id} m={m} hover={hover === m.id} color={hover === m.id && tone ? tone : m.color} quiet={dragging} />)}
  </div>;
}

function Marker({ m, hover, color, quiet }: { m: Mk; hover: boolean; color: string; quiet: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  const { id, at, target } = m;
  useEffect(() => {
    stage.markers.set(id, { el: ref.current!, at, x: 0, y: 0, visible: false, target });
    return () => { stage.markers.delete(id); };
  }, [id, at, target]);
  const set = (h: string | null) => { if (target && !quiet) useGame.getState().set({ hover: h }); };
  return <button ref={ref} type="button" aria-label={m.label} data-marker={id} data-next={m.next} data-hover={hover} style={{ '--c': color, visibility: 'hidden' } as React.CSSProperties}
    className="marker group pointer-events-auto grid size-11 touch-none place-items-center rounded-full"
    onPointerDown={m.drag ? (e) => startDrag(e, m.drag!) : undefined}
    onClick={m.drag ? (e) => { if (e.detail === 0) m.click(); } : m.click}
    onPointerEnter={() => set(id)} onPointerLeave={() => set(null)} onFocus={() => set(id)} onBlur={() => set(null)}>
    <span className="marker-dot" />
    <span className={`pointer-events-none absolute top-[38px] z-10 rounded bg-ink/90 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-bone ${m.show || hover || m.next ? '' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'}`}>{m.label}</span>
  </button>;
}
