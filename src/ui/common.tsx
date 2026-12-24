import { useEffect, useRef, type ReactNode } from 'react';
import { create } from 'zustand';
import { useGame } from '../store/game';
import { dicts, itemName } from '../i18n';
import type { Part } from '../engine/types';

export const useT = () => dicts[useGame((s) => s.lang)];
export const useItem = () => { const l = useGame((s) => s.lang); return (id: string) => itemName(l, id); };
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Pictures of the real 3D models, rendered once in the browser. */
export const useThumbs = create<{ map: Record<string, string>; add: (id: string, url: string) => void }>()((set) => ({ map: {}, add: (id, url) => set((s) => ({ map: { ...s.map, [id]: url } })) }));
export function Thumb({ id, className = '' }: { id: string; className?: string }) {
  const url = useThumbs((s) => s.map[id]);
  return url ? <img src={url} alt="" draggable={false} className={`object-contain ${className}`} /> : <span className={`block animate-pulse rounded bg-line/50 ${className}`} />;
}

const PATHS = {
  pause: 'M8 5v14M16 5v14', sound: 'M4 9v6h4l5 4V5L8 9H4M16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12', mute: 'M4 9v6h4l5 4V5L8 9H4M17 9l5 6M22 9l-5 6', rotate: 'M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7', close: 'M6 6l12 12M18 6L6 18',
  info: 'M12 11v6M12 7.5v.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18', power: 'M12 3v9M7 6.5a8 8 0 1 0 10 0', check: 'M5 12.5l4.5 4.5L19 7.5', layers: 'M12 3l9 5-9 5-9-5 9-5M3 13l9 5 9-5', glass: 'M5 3h14v18H5zM9 7l3-2M9 12l6-5', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  down: 'M6 9l6 6 6-6', up: 'M6 15l6-6 6 6', back: 'M15 5l-7 7 7 7', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M8 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5', play: 'M7 4l13 8-13 8z', warn: 'M12 4l9.5 16h-19zM12 10v4.5M12 17.3v.01',
};
export const Icon = ({ n, className = 'size-5' }: { n: keyof typeof PATHS; className?: string }) => (
  <svg viewBox="0 0 24 24" className={`${className} ${n === 'back' || n === 'play' ? 'rtl:-scale-x-100' : ''}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={PATHS[n]} /></svg>
);

/** Modal dialog: traps nothing exotic, but takes focus, closes on Escape and gives focus back. */
export function Modal({ title, onClose, children, wide = false, tone }: { title: string; onClose?: () => void; children: ReactNode; wide?: boolean; tone?: 'ok' | 'bad' }) {
  const T = useT();
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && close.current) { e.stopPropagation(); close.current(); } };
    window.addEventListener('keydown', k, true);
    return () => { window.removeEventListener('keydown', k, true); before?.focus?.(); };
  }, []);
  return <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/75 p-3" data-panel>
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`rise panel max-h-[calc(100dvh-1.5rem)] w-full overflow-y-auto rounded-xl border border-line p-5 outline-none sm:p-6 ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
      <div className="mb-4 flex items-start justify-between gap-4">
        <h2 className={`text-2xl font-semibold ${tone === 'ok' ? 'text-ok' : tone === 'bad' ? 'text-bad' : ''}`}>{title}</h2>
        {onClose && <button className="icon-btn -me-2 -mt-1.5" onClick={onClose} aria-label={T.ui.close}><Icon n="close" /></button>}
      </div>
      {children}
    </div>
  </div>;
}

export function specs(p: Part, T: ReturnType<typeof useT>): [string, string][] {
  const S = T.specs, W = T.ui.watts;
  const out: [string, string][] = [];
  const add = (k: string, v: string | number) => out.push([S[k], String(v)]);
  const cap = (g: number) => (g >= 1000 ? `${g / 1000} TB` : `${g} GB`);
  switch (p.cat) {
    case 'case': add('supports', p.supports.join(', ')); add('maxGpu', `${p.maxGpu} mm`); add('maxCooler', `${p.maxCooler} mm`); add('maxRad', `${p.maxRad} mm`); add('maxFan', `${p.maxFan} mm`); add('slots', p.slots); break;
    case 'board': add('ff', p.ff); add('socket', p.socket); add('chipset', p.chipset); add('ram', p.ram); add('maxRam', `${p.maxRam} GB`); break;
    case 'cpu': add('socket', p.socket); add('cores', p.cores); add('boost', `${p.boost} GHz`); add('tdp', `${p.tdp} ${W}`); add('maxW', `${p.maxW} ${W}`); add('igpu', p.igpu ? S.yes : S.no); add('ram', p.ram.join(', ')); break;
    case 'ram': add('type', p.type); add('size', `${p.size} GB`); add('speed', `${p.speed} MT/s`); break;
    case 'm2': add('iface', p.iface); if (p.gen) add('gen', `${p.gen}.0`); add('size', cap(p.size)); add('read', `${p.read} MB/s`); break;
    case 'sata': add('kind', p.kind); add('iface', 'SATA 6 Gb/s'); add('size', cap(p.size)); add('read', `${p.read} MB/s`); break;
    case 'gpu': add('vram', `${p.vram} GB`); add('watts', `${p.watts} ${W}`); add('len', `${p.len} mm`); add('slots', p.slots); if (p.pcie8) add('pcie8', p.pcie8); if (p.pcie16) add('pcie16', p.pcie16); add('minPsu', `${p.minPsu} ${W}`); break;
    case 'psu': add('watts', `${p.watts} ${W}`); add('rating', p.rating); add('pcie8', p.pcie8); add('pcie16', p.pcie16 || S.no); break;
    case 'cooler': add('kind', S[p.kind]); add('sockets', p.sockets.join(', ')); if (p.rad) add('rad', `${p.rad} mm`); else add('height', `${p.height} mm`); add('rated', `${p.rated} ${W}`); break;
    case 'fan': add('size', `${p.size} mm`); add('rpm', `${p.rpm} RPM`); break;
    case 'cable': add('pins', p.pins); add('from', S[p.from]); break;
  }
  return out;
}
/** One line under the part name in the inventory. */
export function brief(p: Part, T: ReturnType<typeof useT>): string {
  switch (p.cat) {
    case 'case': return p.supports.join(' / ');
    case 'board': return `${p.socket}, ${p.ram}`;
    case 'cpu': return `${p.socket}, ${p.maxW} ${T.ui.watts}`;
    case 'gpu': return `${p.watts} ${T.ui.watts}, ${p.len} mm`;
    case 'psu': return p.rating;
    case 'cooler': return `${p.rated} ${T.ui.watts}, ${p.sockets.length > 2 ? p.sockets.length + ' ' + T.specs.sockets : p.sockets.join(' / ')}`;
    case 'cable': return T.specs[p.from];
    case 'm2': case 'sata': return `${p.read} MB/s`;
    default: return '';
  }
}
export const SpecTable = ({ p }: { p: Part }) => {
  const rows = specs(p, useT());
  return rows.length ? <dl className="grid grid-cols-[auto_1fr] gap-x-6 text-sm">{rows.map(([k, v]) => <div key={k} className="col-span-2 grid grid-cols-subgrid border-b border-line/70 py-1.5"><dt className="text-mute">{k}</dt><dd className="text-end font-medium tabular-nums"><bdi>{v}</bdi></dd></div>)}</dl> : null;
};
