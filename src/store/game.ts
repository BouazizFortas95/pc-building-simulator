import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { emptyBuild, type Action, type Build, type Params, type Result, type SessionRules, type Tone } from '../engine/types';
import { apply, BOARD_ASSEMBLY, targetsFor } from '../engine/rules';
import { currentStep, isGuidedTier, LEVELS, settle, solve, tierStep, type Step } from '../engine/steps';
import { errorsOf, validate } from '../engine/validate';
import { simulateBoot, type BootResult } from '../engine/boot';
import { introCards, milestone, mistakeCost, order, orderChecks, rulesFor, scenarioBuild, timeLimit, type Mode } from '../engine/modes';
import { COMPAT_CODES, computeScore, type Score } from '../engine/score';
import { kit, part, TIER_KIT, type ProgressionTier } from '../data/parts';
import { doneForYou, errText, okText, type Lang } from '../i18n';
import { upgradeSave } from './save';
import { fanHum, sfx, type Sfx } from '../audio/audio';

export type Screen = 'home' | 'setup' | 'tiers' | 'game' | 'academy';
export type View = 'over' | 'in' | 'front' | 'rear' | 'bench';
export type OutcomeKind = 'level' | 'built' | 'repaired' | 'timeout' | 'submitted';
export interface Session extends SessionRules {
  mode: Mode; level: number; kitId: string; ref: string; build: Build;
  mistakes: number; compat: number; hints: number; seq: string[]; seconds: number; limit: number; start: Build;
  /** explanations shown, whether or not they count as mistakes */
  notes: number;
}
export interface Held { item: string; rot: number; turn: number }
interface Outcome { kind: OutcomeKind; score: Score | null }

interface State {
  lang: Lang; music: boolean; sound: boolean; autoCam: boolean; quality: 'high' | 'low'; /** set for this session only when the device cannot keep up */ autoLow: boolean;
  /** best number of mistakes per `kit:level`, and best score per `mode:ref` */
  levels: Record<string, number>; best: Record<string, number>;
  session: Session | null;
  /** last tier chosen, guided tiers finished, and introduction cards already opened */
  tier: ProgressionTier; tiersDone: ProgressionTier[]; cards: string[];

  /** introduction card on display */
  intro: string | null;
  screen: Screen; setup: Mode; held: Held | null; dragging: boolean; hover: string | null;
  toast: { id: number; tone: Tone; text: string } | null;
  card: { code: string; p: Params; tone: 'bad' | 'warn' } | null;
  flash: { target: string; tone: Tone; id: number } | null;
  report: boolean; info: { item: string; key?: string } | null; academyCat: string;
  view: { v: View | string; id: number }; exploded: boolean; glass: boolean; paused: boolean; settings: boolean;
  status: 'play' | 'boot' | 'done'; boot: BootResult | null; powered: boolean; outcome: Outcome | null; demo: boolean; ready: boolean;

  set: (p: Partial<State>) => void;
  go: (s: Screen, setup?: Mode) => void;
  start: (mode: Mode, opts: { level?: number; kitId?: string; ref?: string; keep?: boolean; tier?: ProgressionTier }) => void;
  introduce: () => void;
  openCard: (id: string) => void;
  closeIntro: () => void;
  openCatalog: () => void;
  restart: () => void;
  hold: (item: string | null) => void;
  rotate: () => void;
  run: (a: Action) => Result | null;
  placeHeld: (target: string) => void;
  say: (tone: Tone, text: string) => void;
  look: (v: View | string) => void;
  step: () => Step | null;
  showMe: () => void;
  powerOn: () => void;
  endBoot: () => void;
  finish: (kind: OutcomeKind) => void;
  tick: () => void;
  wipe: () => void;
}

let uid = 1;
let doneTimer = 0;
const SOUND: Partial<Record<string, Sfx>> = { fastener: 'screw', cable: 'plug', paste: 'paste' };
const fresh = { held: null, dragging: false, hover: null, toast: null, card: null, flash: null, report: false, info: null, exploded: false, glass: false, paused: false, settings: false, status: 'play' as const, intro: null, boot: null, powered: false, outcome: null, demo: false };

export const useGame = create<State>()(persist((set, get) => ({
  lang: typeof navigator !== 'undefined' && navigator.language?.startsWith('ar') ? 'ar' : 'en',
  music: true, sound: true, autoCam: true, quality: 'high', autoLow: false, levels: {}, best: {}, session: null, tier: 0, tiersDone: [], cards: [],
  screen: 'home', setup: 'guided', academyCat: 'cpu', ready: false, view: { v: 'over', id: 0 }, ...fresh,

  set: (p) => set(p),
  go: (screen, setup) => { fanHum(false); clearTimeout(doneTimer); set({ screen, ...(setup ? { setup } : {}), ...fresh }); },

  start: (mode, { level = 1, kitId = 'atx-intel', ref = '', keep = false, tier }) => {
    clearTimeout(doneTimer); fanHum(false);
    let build = emptyBuild();
    let kid = kitId;
    if (mode === 'guided') build = keep && get().session ? get().session!.build : solve(kit(kid), level - 1);
    const rules = rulesFor(mode, tier ?? null);
    let did: string[] = [];
    if (mode === 'guided' && isGuidedTier(rules.tier)) {
      // Everything outside the tier's own layer is really installed, and the player is told so.
      kid = TIER_KIT.id; level = LEVELS;
      ({ build, did } = settle(emptyBuild(), TIER_KIT, rules.tier));
    }
    if (mode === 'trouble') { const s = scenarioBuild(ref); build = s.build; kid = s.kitId; }
    set({
      screen: 'game', ...fresh, view: { v: mode === 'trouble' || (mode === 'guided' && level > 5 && build.board) ? 'in' : 'over', id: ++uid },
      ...(tier === undefined ? {} : { tier }),
      session: { mode, level, kitId: kid, ref, build, start: build, mistakes: 0, compat: 0, hints: 0, seq: [], seconds: 0, limit: timeLimit(mode, ref, rules), notes: 0, ...rules },
    });
    if (did.length) get().say('good', doneForYou(get().lang, did));
    get().introduce();
  },
  restart: () => {
    const s = get().session;
    if (!s) return;
    clearTimeout(doneTimer); fanHum(false);
    set({ ...fresh, screen: 'game', session: { ...s, build: s.start, mistakes: 0, compat: 0, hints: 0, seq: [], seconds: 0, notes: 0 }, view: { v: 'over', id: ++uid } });
  },

  /** Opens the first introduction card of the current step that has not been opened before. */
  introduce: () => {
    const { session: s, cards } = get();
    if (!s) return;
    const id = introCards(s.tier, s.mode, get().step()?.id ?? null).find((c) => !cards.includes(c));
    if (id) get().openCard(id);
  },
  openCard: (id) => set({ intro: id, cards: [...new Set([...get().cards, id])] }),
  closeIntro: () => { set({ intro: null }); if (get().screen === 'game') get().introduce(); },
  openCatalog: () => { const s = get().session; if (s) set({ session: { ...s, strictCatalog: false } }); },

  hold: (item) => {
    if (!item) return set({ held: null, dragging: false, hover: null });
    const s = get().session;
    if (!s || get().status !== 'play') return;
    if (item !== BOARD_ASSEMBLY && !targetsFor(s.build, item).length) {
      // Nothing to aim at: explain what is missing instead of letting the player wave the part around.
      const cat = part(item).cat;
      const occupied = (cat === 'case' && s.build.caseId) || (cat === 'board' && s.build.board) || (cat === 'cpu' && s.build.cpu) || (cat === 'cooler' && s.build.cooler) || (cat === 'psu' && s.build.psu) || (cat === 'gpu' && s.build.gpu);
      const L = get().lang;
      const why = occupied ? errText(L, 'occupied', {}).slice(0, 1).concat(errText(L, 'occupied', {})[3]).join(' ')
        : errText(L, !s.build.board && ['cpu', 'ram', 'm2', 'gpu', 'cooler', 'cable'].includes(cat) ? 'v.noBoard' : cat === 'paste' ? 'v.noCpu' : 'needCase', {})[3];
      sfx('warn');
      return get().say('warn', why);
    }
    sfx('pick');
    const cat = item === BOARD_ASSEMBLY ? 'board' : part(item).cat;
    const pickOne = (a: number[]) => a[Math.floor(Math.random() * a.length)];
    // Small parts are picked up in a random orientation; larger ones come out of the box the right way round.
    const rot = cat === 'cpu' ? pickOne([90, 180, 270]) : cat === 'ram' ? pickOne([0, 180]) : 0;
    set({ held: { item, rot, turn: 0 }, card: null, intro: null, info: null, report: false, hover: null });
  },
  rotate: () => {
    const h = get().held;
    if (!h) return;
    sfx('rotate');
    set({ held: { ...h, rot: (h.rot + 90) % 360, turn: (h.turn + 90) % 360 } });
  },

  run: (a) => {
    const { session: s, lang, status } = get();
    if (!s || status !== 'play') return null;
    if (a.t === 'act' && a.id === 'power') { get().powerOn(); return null; }
    const r = apply(s.build, a);
    const target = a.t === 'place' ? a.target : a.t === 'act' ? a.id : a.key;
    const flash = { target, tone: r.tone, id: ++uid };
    if (!r.ok) {
      sfx('error');
      set({ flash, card: { code: r.code, p: r.p, tone: 'bad' }, toast: null, session: { ...s, notes: s.notes + 1, mistakes: s.mistakes + mistakeCost(r, s), compat: s.compat + (COMPAT_CODES.includes(r.code) ? 1 : 0) } });
      return r;
    }
    const m = milestone(a);
    // With the full catalogue open, a part that was taken out stays out, so that another one can take its place.
    const swapping = a.t === 'remove' && !s.strictCatalog;
    const { build, did } = s.mode === 'guided' && isGuidedTier(s.tier) && !swapping ? settle(r.build, kit(s.kitId), s.tier) : { build: r.build, did: [] };
    const next: Session = { ...s, build, seq: m && !s.seq.includes(m) ? [...s.seq, m] : s.seq };
    sfx(r.tone === 'warn' ? 'warn' : a.t === 'place' && a.item !== BOARD_ASSEMBLY ? SOUND[part(a.item).cat] ?? 'snap' : a.t === 'act' && a.id.startsWith('cooler') ? 'screw' : 'click');
    set({
      flash, session: next, held: null, dragging: false, hover: null, info: null, intro: null,
      ...(r.tone === 'warn' ? { card: { code: r.code, p: r.p, tone: 'warn' as const }, toast: null } : { card: null, toast: { id: ++uid, tone: r.tone, text: [okText(lang, r.code, r.p), ...(did.length ? [doneForYou(lang, did)] : [])].join(' ') } }),
    });
    get().introduce();
    if (s.mode === 'guided' && s.level < LEVELS && !currentStep(r.build, kit(s.kitId), s.level)) {
      clearTimeout(doneTimer);
      doneTimer = window.setTimeout(() => get().finish('level'), 1300);
    }
    return r;
  },
  placeHeld: (target) => { const h = get().held; if (h) get().run({ t: 'place', item: h.item, target, rot: h.rot }); },
  say: (tone, text) => set({ toast: { id: ++uid, tone, text } }),
  look: (v) => set({ view: { v, id: ++uid } }),
  step: () => { const s = get().session; return s?.mode !== 'guided' ? null : isGuidedTier(s.tier) ? tierStep(s.build, kit(s.kitId), s.tier) : currentStep(s.build, kit(s.kitId), s.level); },

  showMe: () => {
    const s = get().session;
    const st = get().step();
    if (!s || !st || get().demo) return;
    const a = st.next(s.build, kit(s.kitId));
    if (!a) return;
    const target = a.t === 'place' ? a.target : a.t === 'act' ? a.id : a.key;
    set({ demo: true, card: null, intro: null, report: false, info: null, session: { ...s, hints: s.hints + 1 }, held: a.t === 'place' ? { item: a.item, rot: 0, turn: 0 } : null, hover: null });
    get().look(target);
    const alive = () => get().session?.build === s.build && get().screen === 'game';
    window.setTimeout(() => { if (alive() && a.t === 'place') set({ hover: a.target }); }, 700);
    window.setTimeout(() => { set({ demo: false }); if (alive()) get().run(a); }, 1900);
  },

  powerOn: () => {
    const s = get().session;
    if (!s || get().status !== 'play') return;
    const boot = simulateBoot(s.build);
    const clean = boot.ok && !errorsOf(s.build).length;
    sfx(boot.fail === 'dead' ? 'click' : 'powerOn');
    if (boot.fail !== 'dead') fanHum(true);
    set({
      status: 'boot', boot, powered: boot.fail !== 'dead', held: null, hover: null, dragging: false, card: null, intro: null, info: null, report: false, toast: null, exploded: false,
      session: { ...s, build: { ...s.build, booted: clean }, mistakes: s.mistakes + (boot.ok || s.mode === 'trouble' || !s.scoringEnabled ? 0 : 1) },
    });
  },
  endBoot: () => {
    const { session: s } = get();
    fanHum(false);
    if (s?.build.booted) return get().finish(s.mode === 'trouble' ? 'repaired' : 'built');
    sfx('powerOff');
    set({ status: 'play', boot: null, powered: false });
  },

  finish: (kind) => {
    const { session: s, levels, best, tiersDone } = get();
    if (!s || get().status === 'done') return;
    let score: Score | null = null;
    const b = { ...best }, l = { ...levels };
    if (s.mode === 'exam' || s.mode === 'challenge') {
      const checks = orderChecks(order(s.ref), s.build);
      const par = order(s.ref).minutes * 60 * (s.mode === 'challenge' ? 0.5 : 1);
      score = computeScore({
        build: s.build, issues: validate(s.build), mistakes: s.mistakes, compatMistakes: s.compat, seq: s.seq, seconds: s.seconds, parSeconds: par,
        booted: s.build.booted, requirementsMet: checks.filter((c) => c.ok).length / checks.length, hints: s.hints,
      });
      const k = `${s.mode}:${s.ref}`;
      b[k] = Math.max(b[k] ?? 0, score.total);
    }
    const inTier = s.mode === 'guided' && isGuidedTier(s.tier);
    if (!inTier && (kind === 'level' || (kind === 'built' && s.mode === 'guided'))) { const k = `${s.kitId}:${s.level}`; l[k] = Math.min(l[k] ?? 99, s.mistakes); }
    if (kind === 'repaired') b[`trouble:${s.ref}`] = 1;
    fanHum(kind === 'built' || kind === 'repaired');
    sfx(kind === 'timeout' ? 'error' : 'win');
    set({ status: 'done', outcome: { kind, score }, best: b, levels: l, tiersDone: inTier && !tiersDone.includes(s.tier!) ? [...tiersDone, s.tier!] : tiersDone, held: null, card: null, intro: null, report: false, info: null, boot: null, powered: kind === 'built' || kind === 'repaired', toast: null });
    if (kind === 'built' || kind === 'repaired') get().look('in');
  },
  tick: () => {
    const { session: s, status, paused, screen, intro } = get();
    // Reading an introduction card costs no time.
    if (!s || screen !== 'game' || status !== 'play' || paused || intro) return;
    const seconds = s.seconds + 1;
    set({ session: { ...s, seconds } });
    if (s.limit && seconds >= s.limit) get().finish('timeout');
  },
  wipe: () => set({ levels: {}, best: {}, session: null, tier: 0, tiersDone: [], cards: [] }),
}), {
  name: 'pc-building-simulator', version: 1,
  merge: (saved, current) => ({ ...current, ...upgradeSave(saved) }),
  partialize: (s) => ({ lang: s.lang, music: s.music, sound: s.sound, autoCam: s.autoCam, quality: s.quality, levels: s.levels, best: s.best, tier: s.tier, tiersDone: s.tiersDone, cards: s.cards, session: s.status === 'done' ? null : s.session }),
}));

// Test hooks for the development server only; removed from production builds.
if (import.meta.env?.DEV && typeof window !== 'undefined') Object.assign(window, { __game: useGame });

/** A finished build that was reloaded cannot be continued; everything else can. */
export const canContinue = (s: Session | null) => !!s && !s.build.booted;
