import { useEffect, useState } from 'react';
import { useGame } from '../store/game';
import { kit } from '../data/parts';
import Scene from '../scene/Scene';
import { Markers } from './Markers';
import { Inventory } from './Inventory';
import { ErrorCard, HeldBar, InfoCard, MissionPanel, Report, Toast, TopBar, ViewBar } from './Hud';
import { Boot } from './Boot';
import { useT } from './common';
import { Outcome, Pause } from './Menus';
import { IntroCard } from './Tiers';

const useWide = () => {
  const q = '(min-width: 1180px)';
  const [w, set] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return w;
};

export default function Game() {
  const wide = useWide();
  const T = useT();
  const ready = useGame((s) => s.ready);
  const { report, status, paused, settings, toast, tick, autoCam } = useGame();
  const step = useGame((s) => s.step());
  const target = useGame((s) => {
    const st = s.step(), a = st && s.session ? st.next(s.session.build, kit(s.session.kitId)) : null;
    return !a ? '' : a.t === 'place' ? a.target : a.t === 'act' ? a.id : a.key;
  });

  useEffect(() => { const t = setInterval(() => { if (!document.hidden) tick(); }, 1000); return () => clearInterval(t); }, [tick]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const g = useGame.getState();
      if (g.paused || g.settings || g.status !== 'play' || g.info || g.report) return;
      if (e.key.toLowerCase() === 'r' || e.key === 'ق') g.rotate();
      if (e.key === 'Escape') { if (g.held) g.hold(null); else if (g.card) g.set({ card: null }); else if (g.intro) g.closeIntro(); else g.set({ paused: true }); }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  // Guided mode: bring the camera to the place where the next step happens.
  useEffect(() => {
    if (!autoCam || !target || status !== 'play') return;
    const t = setTimeout(() => useGame.getState().look(target === 'inspect' || target === 'power' ? 'in' : target.startsWith('ident') ? (useGame.getState().session?.build.board?.loc !== 'case' ? 'bench' : target.startsWith('ident:case') ? 'over' : 'in') : target), 650);
    return () => clearTimeout(t);
  }, [step?.id, target, autoCam, status]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => useGame.setState({ toast: null }), 4200); return () => clearTimeout(t); }, [toast]);

  return <div className="game">
    <TopBar />
    <Inventory />
    <div className="relative min-h-0 min-w-0 overflow-hidden bg-[#24272c] [grid-area:view]">
      <div className="absolute inset-0" dir="ltr"><Scene /></div>
      {!ready && <div role="status" className="absolute inset-0 z-30 grid place-content-center justify-items-center gap-4 bg-[#24272c]"><span className="size-9 animate-spin rounded-full border-4 border-line border-t-bone" /><p className="text-mute">{T.ui.loading}</p></div>}
      <Markers />
      {!wide && status === 'play' && <MissionPanel floating />}
      <ViewBar /><HeldBar />{status === 'play' && <IntroCard />}<Toast /><ErrorCard />
      {status === 'boot' && <Boot />}
    </div>
    {wide && <MissionPanel floating={false} />}
    <InfoCard />
    {report && status === 'play' && <Report />}
    {status === 'done' && <Outcome />}
    {paused && !settings && <Pause />}
  </div>;
}
