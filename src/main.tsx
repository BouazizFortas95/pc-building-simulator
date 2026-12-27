import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans-condensed/600.css';
import '@fontsource/ibm-plex-sans-condensed/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import './index.css';
import { Component, lazy, StrictMode, Suspense, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useGame } from './store/game';
import { useT } from './ui/common';
import { Home, Settings, Setup } from './ui/Menus';
import { Tiers } from './ui/Tiers';
import { setAudio } from './audio/audio';

const fonts = Promise.all(['600 24px "IBM Plex Sans Condensed"', '500 16px "IBM Plex Sans"'].map((f) => document.fonts.load(f))).catch(() => undefined);
// Labels on the 3D parts are drawn with these fonts, so the 3D chunks wait for them.
const Game = lazy(() => fonts.then(() => import('./ui/Game')));
const Academy = lazy(() => fonts.then(() => import('./ui/Academy')));
const Thumbs = lazy(() => fonts.then(() => import('./scene/Studio')));

const hasWebGL = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

function Loading() {
  const T = useT();
  return <div role="status" className="grid min-h-dvh place-content-center justify-items-center gap-4"><span className="h-1 w-56 overflow-hidden rounded-full bg-line"><span className="block h-full w-1/3 animate-pulse rounded-full bg-bone" /></span><p className="text-mute">{T.ui.loading}</p></div>;
}
function Crash({ text }: { text: string }) {
  const T = useT();
  return <div role="alert" className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center"><p className="max-w-md text-lg">{text}</p><button className="btn-main" onClick={() => location.reload()}>{T.ui.reload}</button></div>;
}
class Guard extends Component<{ children: ReactNode; fallback: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() { return this.state.bad ? this.props.fallback : this.props.children; }
}

function App() {
  const { screen, lang, sound, music, settings, ready } = useGame();
  const T = useT();
  const [gl] = useState(hasWebGL);
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; document.title = T.ui.title; }, [lang, T]);
  useEffect(() => setAudio(sound, music), [sound, music]);
  // Screens share one page, so without this a new one would open as far down as the last one was scrolled.
  useLayoutEffect(() => { scrollTo(0, 0); }, [screen]);
  if (!gl) return <Crash text={T.ui.webgl} />;
  return <Guard fallback={<Crash text={T.ui.crash} />}>
    <Suspense fallback={<Loading />}>
      {screen === 'home' && <Home />}{screen === 'setup' && <Setup />}{screen === 'tiers' && <Tiers />}{screen === 'game' && <Game />}{screen === 'academy' && <Academy />}
    </Suspense>
    {/* The workbench has priority: thumbnails wait until it is on screen. */}
    {(screen !== 'game' || ready) && <Guard fallback={null}><Suspense fallback={null}><Thumbs /></Suspense></Guard>}
    {settings && <Settings />}
  </Guard>;
}
// Hot reload runs this file again, so the root is kept on the element.
const el = document.getElementById('root') as HTMLElement & { root?: Root };
(el.root ??= createRoot(el)).render(<StrictMode><App /></StrictMode>);
