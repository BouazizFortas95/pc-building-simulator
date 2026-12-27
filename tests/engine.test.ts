import { describe, expect, it } from 'vitest';
import { emptyBuild, type Action, type Build } from '../src/engine/types';
import { apply, BOARD_ASSEMBLY, availableActs, installedKeys, removeBlockers, targetsFor } from '../src/engine/rules';
import { askOptions, currentStep, helpedSteps, identMarkers, isGuidedTier, ownSteps, settle, solve, STEP_CARD, STEPS, tierDoneSteps, tierStep, type GuidedTier } from '../src/engine/steps';
import { errorsOf, powerBudget, validate } from '../src/engine/validate';
import { BOOT_CHAIN, simulateBoot, type BootFail } from '../src/engine/boot';
import { finishedTiers, upgradeSave } from '../src/store/save';
import { KITS, kit, newParts, PARTS, CONNECTORS, partAs, partsForTier, partsOf, TIER_CARDS, TIER_KIT, TIERS, type Kit } from '../src/data/parts';
import { pose } from '../src/engine/layout';
import { introCards, mistakeCost, ORDERS, orderChecks, rulesFor, scenarioBuild, SCENARIOS, sequenceViolations, TIER_PLAY, tierPassed, tierReached, timeLimit, type Mode } from '../src/engine/modes';
import { computeScore, timeFactor } from '../src/engine/score';

const place = (item: string, target: string, rot = 0): Action => ({ t: 'place', item, target, rot });
const act = (id: string): Action => ({ t: 'act', id });
const run = (b: Build, ...as: Action[]) => as.reduce((s, a) => { const r = apply(s, a); if (!r.ok) throw new Error(r.code); return r.build; }, b);
const code = (b: Build, a: Action) => apply(b, a).code;
const atx = kit('atx-intel');

describe('complete assembly', () => {
  it.each(KITS)('$id: empty case to a clean first boot', (k) => {
    const b = solve(k, 10);
    expect(validate(b)).toEqual([]);
    expect(simulateBoot(b)).toMatchObject({ ok: true, fail: null });
    expect(currentStep(b, k, 10)?.id).toBe('power');
  });
  it('every level can start from the result of the previous one', () => {
    for (const k of KITS) for (let l = 1; l <= 10; l++) expect(() => solve(k, l)).not.toThrow();
  });
  it('does not mutate its input and survives a JSON round trip', () => {
    const b = solve(atx, 5); const before = JSON.stringify(b);
    apply(b, place('paste', 'paste'));
    expect(JSON.stringify(b)).toBe(before);
    expect(validate(JSON.parse(before))).toEqual(validate(b));
  });
});

describe('every component', () => {
  // For each catalogue part, some kit must exist in which the part installs and the PC boots.
  const base: Partial<Record<string, Partial<Kit>>> = {};
  const candidates = (cat: string, id: string): Kit[] => KITS.flatMap((k) => partsOf('board').flatMap((m) => partsOf('cpu').flatMap((c) => partsOf('cooler').map((co) => ({ ...k, ram: partsOf('ram').find((r) => partAs('ram', r.id).type === partAs('board', m.id).ram)!.id, psu: 'psu-1200', gpu: 'gpu-3050', board: m.id, cpu: c.id, cooler: co.id, ...base[cat], [cat]: id })))));
  const cats = ['case', 'board', 'cpu', 'ram', 'm2', 'sata', 'gpu', 'psu', 'cooler', 'fan'];
  it.each(PARTS.filter((p) => cats.includes(p.cat) && p.id !== 'm2-sata').map((p) => [p.id, p.cat]))('%s installs and boots', (id, cat) => {
    const ok = candidates(cat, id).some((k) => { try { const b = solve(k, 10); return installedKeys(b).some((x) => x.item === id) && simulateBoot(b).ok; } catch { return false; } });
    expect(ok).toBe(true);
  });
  it('M.2 SATA drive only works in the slot that supports it', () => {
    const b = solve(atx, 3);
    expect(code(b, place('m2-sata', 'm2:M2_1'))).toBe('m2Sata');
    expect(apply(b, place('m2-sata', 'm2:M2_2')).ok).toBe(true);
  });
});

describe('compatibility', () => {
  it('rejects every CPU / board pair with different sockets and accepts matching ones', () => {
    for (const m of partsOf('board')) for (const c of partsOf('cpu')) {
      const b = run(emptyBuild(), place(m.id, 'bench'), act('socket:open'));
      const same = partAs('board', m.id).socket === partAs('cpu', c.id).socket;
      expect(code(b, place(c.id, 'cpu'))).toBe(same ? 'cpuIn' : 'cpuSocket');
    }
  });
  it('rejects DDR4 in DDR5 boards and DDR5 in DDR4 boards', () => {
    for (const m of partsOf('board')) for (const r of partsOf('ram')) {
      const b = run(emptyBuild(), place(m.id, 'bench'), act('dimm:open:A2'));
      const same = partAs('board', m.id).ram === partAs('ram', r.id).type;
      expect(code(b, place(r.id, 'ram:A2'))).toBe(same ? 'ramIn' : 'ramGen');
    }
  });
  it('enforces orientation, levers and clips', () => {
    let b = run(emptyBuild(), place('mb-z790-atx', 'bench'));
    expect(code(b, place('cpu-14600k', 'cpu'))).toBe('socketClosed');
    b = run(b, act('socket:open'));
    expect(code(b, place('cpu-14600k', 'cpu', 90))).toBe('cpuRot');
    expect(code(b, place('ram-d5-16', 'ram:A2'))).toBe('dimmClosed');
    b = run(b, act('dimm:open:A2'));
    expect(code(b, place('ram-d5-16', 'ram:A2', 180))).toBe('ramNotch');
  });
  it('enforces form factor and standoffs', () => {
    const itx = run(emptyBuild(), place('case-itx', 'desk'), place('mb-z790-atx', 'bench'));
    expect(code(itx, place(BOARD_ASSEMBLY, 'tray'))).toBe('boardTooBig');
    const b = run(emptyBuild(), place('case-atx', 'desk'), place('mb-b550m-d4', 'bench'));
    expect(code(b, place(BOARD_ASSEMBLY, 'tray'))).toBe('noStandoffs');
    expect(code(b, place('standoffs', 'so:ATX'))).toBe('standoffMismatch');
    expect(code(run(b, place('standoffs', 'so:mATX')), place(BOARD_ASSEMBLY, 'tray'))).toBe('boardInCase');
  });
  it('checks cooler height, radiator size and GPU length against the case', () => {
    const k = kit('itx-amd');
    const b = run(solve(k, 5), place('paste', 'paste'));
    expect(code(b, place('cool-dual', 'cooler'))).toBe('coolerHeight');
    expect(code(b, place('cool-aio360', 'cooler'))).toBe('radiatorSize');
    expect(code(b, place('cool-stock-intel', 'cooler'))).toBe('coolerSocket');
    const g = run(solve(k, 7), act('covers:PCIE1'));
    expect(code(g, place('gpu-5090', 'pcie:PCIE1'))).toBe('gpuLong');
  });
  it('checks screw types', () => {
    expect(code(solve(atx, 1), place('screw-m3', 'sc:board'))).toBe('wrongPlace');
    const b = run(solve(atx, 4), place(BOARD_ASSEMBLY, 'tray'));
    expect(code(b, place('screw-m3', 'sc:board'))).toBe('wrongScrew');
    expect(code(b, place('screw-632', 'sc:board'))).toBe('screwed');
  });
});

describe('GPU installation', () => {
  const b = solve(atx, 7);
  it('needs covers removed, the x16 slot and the case', () => {
    expect(code(b, place('gpu-4070s', 'pcie:PCIE1'))).toBe('coversOn');
    expect(code(b, place('gpu-4070s', 'pcie:PCIE2'))).toBe('gpuSlotX1');
    expect(code(solve(atx, 4), place('gpu-4070s', 'pcie:PCIE1'))).toBe('gpuNeedsCase');
    expect(code(run(b, act('covers:PCIE1')), place('gpu-4070s', 'pcie:PCIE1'))).toBe('gpuIn');
    expect(apply(run(b, act('covers:PCIE3')), place('gpu-4070s', 'pcie:PCIE3'))).toMatchObject({ ok: true, tone: 'warn', code: 'gpuX4' });
  });
});

describe('cables', () => {
  const full = solve(kit('itx-amd'), 10);
  it('accepts exactly one cable type per connector', () => {
    const bare: Build = { ...full, plugs: { 'bay1:data': 'cb-satadata', 'bay1:power': 'cb-satapwr' } };
    for (const item of partsOf('cable')) for (const s of targetsFor(bare, item.id)) {
      const r = apply(bare, place(item.id, s));
      const fits = CONNECTORS[s].accepts === item.id;
      if (item.id === 'cb-cpufan' && s === 'SYS_FAN') expect(r).toMatchObject({ ok: true, tone: 'warn' });
      else expect(r.ok, `${item.id} -> ${s}: ${r.code}`).toBe(fits);
    }
  });
  it('explains the two classic mix-ups', () => {
    const b: Build = { ...full, plugs: {} };
    expect(code(b, place('cb-pcie8', 'EPS'))).toBe('epsVsPcie');
    expect(code(b, place('cb-eps', 'GPU8_1'))).toBe('epsVsPcie');
    expect(code(b, place('cb-audio', 'USB2'))).toBe('audioUsb');
  });
  it('needs a PSU that has the cable', () => {
    const b = { ...solve(atx, 8), plugs: {}, psu: { id: 'psu-650', screwed: true } };
    expect(code(b, place('cb-pcie16', 'GPU16'))).toBe('psuNoCable');
  });
});

describe('first boot', () => {
  const good = solve(atx, 10);
  const without = (f: (b: Build) => void) => { const b = structuredClone(good); f(b); return simulateBoot(b); };
  it.each([
    ['ATX24', 'dead'], ['PWR_SW', 'dead'], ['EPS', 'cpu'], ['GPU16', 'vga'], ['CPU_FAN', 'fan'],
  ])('missing %s -> %s', (plug, fail) => expect(without((b) => { delete b.plugs[plug]; }).fail).toBe(fail));
  it('reports memory, heat, load and boot-device faults at the right stage', () => {
    expect(without((b) => { b.ram = {}; })).toMatchObject({ fail: 'dram', led: 'DRAM', display: false });
    expect(without((b) => { b.paste = false; }).fail).toBe('thermal');
    expect(without((b) => { b.cooler = null; }).fail).toBe('thermal');
    expect(without((b) => { b.psu!.id = 'psu-450'; b.gpu!.id = 'gpu-5090'; }).fail).toBe('power');
    expect(without((b) => { b.m2 = {}; b.bays = {}; })).toMatchObject({ fail: 'noboot', led: 'BOOT', display: true });
    expect(without((b) => { b.gpu = null; }).ok).toBe(true); // 14600K has integrated graphics
    expect(without((b) => { b.gpu = null; b.cpu = 'cpu-12100f'; }).fail).toBe('vga');
  });
  it('every failure names at least one cause that validation also reports', () => {
    for (const p of Object.keys(good.plugs)) {
      const b = structuredClone(good); delete b.plugs[p];
      const r = simulateBoot(b);
      if (!r.ok) for (const c of r.causes) expect(validate(b).map((i) => i.code)).toContain(c);
    }
  });
  it('an empty build never boots', () => expect(simulateBoot(emptyBuild()).ok).toBe(false));
  it('power budget adds up', () => { const p = powerBudget(good); expect(p.rows.reduce((n, r) => n + r.w, 0)).toBe(p.total); expect(p.capacity).toBeGreaterThan(p.recommended - 1); });
});

describe('removal', () => {
  it.each(KITS)('$id can be completely taken apart again', (k) => {
    let b = solve(k, 10);
    for (let i = 0; i < 200 && installedKeys(b).length; i++) {
      const key = installedKeys(b).map((x) => x.key).find((x) => !removeBlockers(b, x).length);
      expect(key, `stuck with ${installedKeys(b).map((x) => x.key)}`).toBeTruthy();
      b = run(b, { t: 'remove', key: key! });
    }
    expect(installedKeys(b)).toEqual([]);
  });
  it('lifting the cooler ruins the paste', () => {
    const b = run(solve(atx, 10), { t: 'remove', key: 'plug:CPU_FAN' }, { t: 'remove', key: 'cooler' });
    expect(b.paste).toBe(false);
  });
});

describe('modes', () => {
  it.each(SCENARIOS)('scenario $id fails to boot and is repairable with normal actions', (s) => {
    let seed = 7;
    const { build, kitId } = scenarioBuild(s.id, () => ((seed = (seed * 16807) % 2147483647) / 2147483647));
    expect(simulateBoot(build).ok).toBe(false);
    let b = build;
    if (s.id === 'overload') {
      for (const p of ['ATX24', 'EPS', 'GPU8_1', 'GPU8_2', 'PSU_SATA']) b = run(b, { t: 'remove', key: `plug:${p}` });
      b = run(b, { t: 'remove', key: 'psu' });
    }
    if (!b.paste) b = run(b, ...(b.plugs.CPU_FAN ? [{ t: 'remove', key: 'plug:CPU_FAN' } as Action] : []), ...(b.plugs.AIO_PUMP ? [{ t: 'remove', key: 'plug:AIO_PUMP' } as Action] : []));
    b = solve(kit(kitId), 10, b);
    expect(errorsOf(b)).toEqual([]);
    expect(simulateBoot(b).ok).toBe(true);
  });
  it('every order can be fulfilled', () => {
    const answer: Record<string, Partial<Kit>> = {
      office: { board: 'mb-b760m-d4', case: 'case-matx', cpu: 'cpu-14600k' },
      compact: kit('itx-amd'),
      extreme: { ram: 'ram-d5-32', gpu: 'gpu-5090', psu: 'psu-1200', cooler: 'cool-aio360' },
    };
    for (const o of ORDERS) {
      const b = solve({ ...kit(o.id === 'office' ? 'matx-amd' : 'atx-intel'), ...answer[o.id] }, 10);
      expect(orderChecks(o, b).filter((c) => !c.ok)).toEqual([]);
      expect(errorsOf(b)).toEqual([]);
      expect(simulateBoot(b).ok).toBe(true);
    }
  });
  it('scores a clean run 100 and punishes order, mistakes and time', () => {
    const b = { ...solve(atx, 10), booted: true };
    const perfect = { build: b, issues: validate(b), mistakes: 0, compatMistakes: 0, seq: ['esd', 'cpu', 'ram', 'm2', 'tray', 'paste', 'cooler', 'psu', 'gpu'], seconds: 100, parSeconds: 900, booted: true, requirementsMet: 1, hints: 0 };
    expect(computeScore(perfect)).toMatchObject({ total: 100, grade: 'A' });
    expect(computeScore({ ...perfect, mistakes: 4 }).total).toBeLessThan(100);
    expect(computeScore({ ...perfect, booted: false }).total).toBeLessThanOrEqual(50);
    expect(sequenceViolations(['tray', 'cpu'])).toEqual([['esd', 'cpu'], ['cpu', 'tray']]);
    expect(sequenceViolations(['esd', 'cpu', 'ram', 'tray'])).toEqual([]);
    expect(timeFactor(0, 60)).toBe(1); expect(timeFactor(120, 60)).toBe(0);
  });
});

describe('geometry', () => {
  it('every target, action and connector of every state has a 3D position', () => {
    for (const k of KITS) for (let l = 0; l <= 10; l++) {
      const b = solve(k, l);
      for (const p of [...PARTS.map((x) => x.id), BOARD_ASSEMBLY]) for (const t of targetsFor(b, p)) expect(pose(b, t), t).toBeTruthy();
      for (const a of availableActs(b)) expect(pose(b, a), a).toBeTruthy();
    }
    expect(STEPS).toHaveLength(new Set(STEPS.map((s) => s.id)).size);
  });
});

describe('saved games', () => {
  /** Exactly the fields that version 1.0.1 wrote. */
  const old = () => ({
    lang: 'ar', music: false, sound: true, autoCam: true, quality: 'low', levels: { 'atx-intel:3': 2 }, best: { 'exam:office': 81, 'trouble:hot': 1 },
    session: { mode: 'exam', level: 1, kitId: 'matx-amd', ref: 'office', build: solve(kit('matx-amd'), 5), start: emptyBuild(), mistakes: 3, compat: 1, hints: 0, seq: ['case'], seconds: 95, limit: 0 },
  });
  it('a save from before the tiers continues unchanged, with safe defaults for the new fields', () => {
    const before = JSON.parse(JSON.stringify(old()));
    const s = upgradeSave(before) as Record<string, any>;
    for (const k of ['lang', 'music', 'sound', 'autoCam', 'quality', 'levels', 'best'] as const) expect(s[k]).toEqual(old()[k]);
    expect(s).toMatchObject({ tier: 0, tiersDone: [], cards: [] });
    expect(s.session).toEqual({ ...before.session, notes: 0, ...rulesFor('exam', null) });
    expect(s.session.build).toEqual(old().session.build);
    for (const m of ['guided', 'free', 'challenge', 'trouble'] as Mode[]) expect((upgradeSave({ session: { ...before.session, mode: m } }) as any).session).toMatchObject(rulesFor(m, null));
  });
  it('a tier session survives saving, including an opened full catalogue', () => {
    const session = { ...old().session, mode: 'guided', kitId: 'path', notes: 4, ...rulesFor('guided', 2), strictCatalog: false };
    const saved = JSON.parse(JSON.stringify({ tier: 2, tiersDone: [0, 1], cards: ['case', 'paste'], session }));
    expect(upgradeSave(saved)).toEqual(saved);
    expect(kit('path')).toBe(TIER_KIT);
  });
  it('damaged values fall back instead of breaking the game', () => {
    for (const x of [null, undefined, 7, 'text']) expect(upgradeSave(x)).toEqual({});
    expect(upgradeSave({ tier: 9, tiersDone: [1, 1, 'x', 8], cards: ['case', 'nope', 3], session: { mode: 'guided' } })).toEqual({ tier: 0, tiersDone: [1], cards: ['case'], session: null });
    expect(upgradeSave({ tiersDone: 'all', cards: {}, session: 5 })).toEqual({ tier: 0, tiersDone: [], cards: [], session: null });
  });
  it('repairs and examinations done outside the ladder count for tiers 4 and 5', () => {
    expect(finishedTiers([0], { 'trouble:silent': 1, 'trouble:memory': 1, 'trouble:hot': 1, 'exam:compact': 72 })).toEqual([0, 4, 5]);
    expect(finishedTiers([], old().best)).toEqual([5]);
  });
});

describe('progression tiers', () => {
  const guided = TIERS.filter(isGuidedTier);
  const ids = (t: (typeof TIERS)[number]) => partsForTier(t).map((p) => p.id);
  /** Plays a tier exactly as the store does: one player action, then the prepared work. */
  const play = (t: GuidedTier, onStep?: (b: Build, id: string, a: Action) => void) => {
    let b = settle(emptyBuild(), TIER_KIT, t).build;
    for (let i = 0; i < 80; i++) {
      const s = tierStep(b, TIER_KIT, t);
      if (!s || s.id === 'power') return { b, end: s?.id };
      const a = s.next(b, TIER_KIT)!;
      onStep?.(b, s.id, a);
      b = settle(run(b, a), TIER_KIT, t).build;
    }
    throw new Error(`tier ${t} never ends`);
  };

  it('the catalogue only grows, and tier 5 is the whole catalogue', () => {
    for (const t of TIERS.slice(1)) {
      expect(ids(t)).toEqual(expect.arrayContaining(ids((t - 1) as 0)));
      expect(newParts(t).length, `tier ${t}`).toBeGreaterThan(0);
    }
    expect(partsForTier(5)).toBe(PARTS);
    expect(TIERS.flatMap((t) => newParts(t))).toHaveLength(PARTS.length);
  });
  it.each(guided)('tier %i: the player has every part needed, and the computer really boots', (t) => {
    const own: string[] = [];
    const { b, end } = play(t, (_, id, a) => { own.push(id); if (a.t === 'place' && a.item !== BOARD_ASSEMBLY) expect(ids(t), id).toContain(a.item); });
    expect(end).toBe('power');
    expect(new Set(own)).toEqual(new Set(ownSteps(t).map((s) => s.id).filter((x) => x !== 'power')));
    expect(validate(b)).toEqual([]);
    expect(simulateBoot(b).ok).toBe(true);
    expect(helpedSteps(t).filter((x) => own.includes(x))).toEqual([]);
    // The path computer is cooled by air: a pump that was never connected must not be listed as done.
    expect(helpedSteps(t)).not.toContain('pump');
    expect(helpedSteps(t).length, `tier ${t}`).toBeGreaterThan(5);
  });
  it('from tier 3 on, the catalogue alone is enough for a computer without errors', () => {
    for (const t of [3, 4, 5] as const) {
      let b = emptyBuild();
      for (const s of STEPS.filter((x) => !['inspect', 'power'].includes(x.id))) for (let a = s.next(b, TIER_KIT); a; a = s.next(b, TIER_KIT)) {
        if (a.t === 'place' && a.item !== BOARD_ASSEMBLY && !ids(t).includes(a.item)) break;
        b = run(b, a);
      }
      expect(errorsOf(b), `tier ${t}`).toEqual([]);
      expect(simulateBoot(b).ok).toBe(true);
    }
  });
  it('every broken computer of tier 4 can be taken apart and rebuilt from its catalogue', () => {
    for (const p of TIER_PLAY[4]) for (const x of installedKeys(scenarioBuild(p.ref).build)) expect(ids(4), p.ref).toContain(x.item);
  });
  it('taking a prepared part out never locks the player out', () => {
    for (const t of guided) {
      const start = settle(emptyBuild(), TIER_KIT, t).build;
      for (const { key } of installedKeys(start)) {
        const r = apply(start, { t: 'remove', key });
        if (r.ok) expect(simulateBoot(solve(TIER_KIT, 10, settle(r.build, TIER_KIT, t).build)).ok, `${t} ${key}`).toBe(true);
      }
    }
  });
  it('tier 3 can be finished with a graphics card that needs a stronger power supply', () => {
    const finish = (from: Build) => {
      let b = from;
      for (let i = 0; i < 200; i++) {
        const st = tierStep(b, TIER_KIT, 3);
        if (!st || st.id === 'power') return { b, at: st?.id };
        const next = st.next(b, TIER_KIT)!;
        const r = apply(b, st.id === 'gpu' && next.t === 'place' ? { ...next, item: 'gpu-4070s' } : next);
        if (!r.ok) return { b, at: st.id, code: r.code };
        b = settle(r.build, TIER_KIT, 3).build;
      }
      return { b, at: 'loop' };
    };
    const stuck = finish(settle(emptyBuild(), TIER_KIT, 3).build);
    expect(stuck).toMatchObject({ at: 'gpuPower', code: 'psuNoCable' });
    // Take the supply out with everything that hangs on it, without the automatic steps in between.
    let b = stuck.b;
    const takeOut = (key: string) => { for (const x of removeBlockers(b, key)) takeOut(x); const r = apply(b, { t: 'remove', key }); if (r.ok) b = r.build; };
    takeOut(installedKeys(b).find((x) => x.item === 'psu-650')!.key);
    expect(installedKeys(b).some((x) => x.item === 'psu-650')).toBe(false);
    b = run(b, { t: 'place', item: 'psu-850', target: 'psu' });
    const end = finish(settle(b, TIER_KIT, 3).build);
    expect(end.at).toBe('power');
    expect(simulateBoot(end.b).ok).toBe(true);
  });
  it('steps are ticked in order, never before the player gets there', () => {
    for (const t of guided) {
      expect(tierDoneSteps(settle(emptyBuild(), TIER_KIT, t).build, TIER_KIT, t).size).toBe(0);
      let last = 0;
      play(t, (b) => { const n = tierDoneSteps(b, TIER_KIT, t).size; expect(n).toBeGreaterThanOrEqual(last); last = n; });
    }
  });
  it('questions have one right answer, and wrong ones explain with the numbers of this build', () => {
    const asked: string[] = [];
    for (const t of guided) play(t, (b, id, a) => {
      if (!/^(ask|find)/.test(id) || a.t !== 'act') return;
      const q = a.id.split(':')[1];
      asked.push(q);
      const options: { act: string; item?: string }[] = id.startsWith('ask') ? askOptions(b, q) : identMarkers(b, q);
      if (id.startsWith('ask')) expect(identMarkers(b, q)).toEqual([]); else for (const m of identMarkers(b, q)) expect(pose(b, m.at), m.at).toBeTruthy();
      const results = options.map((o) => apply(b, act(o.act)));
      expect(results.filter((r) => r.ok), q).toHaveLength(1);
      for (const r of results.filter((x) => !x.ok)) { expect(r.code).toBe(`ident.${q}`); expect(PARTS.map((p) => p.id)).toContain(r.p.item); }
      if (q === 'budget') {
        const p = powerBudget(b);
        expect(options.map((o) => partAs('psu', o.item!).watts >= p.recommended)).toEqual([false, true, true]);
        expect(partAs('psu', options[0].item!).watts).toBeGreaterThan(p.total); // it would start, but without a margin
        expect(options.findIndex((o) => o.act === 'ident:budget:budget')).toBe(1);
      }
    });
    expect(asked).toEqual(['case', 'board', 'ram', 'drive', 'keep', 'slow', 'budget', 'chain']);
  });
  it('tiers 0 to 3 explain without counting mistakes or time; tier 5 is the full game', () => {
    const wrong = apply(run(emptyBuild(), place('mb-z790-atx', 'bench')), place('cpu-14600k', 'cpu'));
    expect(wrong.ok).toBe(false);
    for (const t of guided) {
      const r = rulesFor('guided', t);
      expect(r).toEqual({ tier: t, strictCatalog: true, scoringEnabled: false, showHints: true });
      expect(mistakeCost(wrong, r)).toBe(0);
      expect(timeLimit('challenge', 'office', r)).toBe(0);
    }
    expect(rulesFor('trouble', 4)).toMatchObject({ strictCatalog: true, scoringEnabled: true, showHints: true });
    for (const m of ['guided', 'free', 'challenge', 'trouble', 'exam'] as Mode[]) {
      expect(rulesFor(m, 5)).toEqual({ ...rulesFor(m, null), tier: 5 });
      expect(mistakeCost(wrong, rulesFor(m, null))).toBe(1);
      expect(rulesFor(m, null).strictCatalog).toBe(false);
    }
    expect(mistakeCost({ ok: false, code: 'removeBlocked' }, rulesFor('exam', 5))).toBe(0);
    expect(timeLimit('challenge', 'office', rulesFor('challenge', 5))).toBe(15 * 60);
    expect(timeLimit('exam', 'office', rulesFor('exam', 5))).toBe(0);
  });
  it('tier 4 needs its three repairs, tier 5 a passed examination', () => {
    expect(tierPassed(4, { 'trouble:silent': 1, 'trouble:hot': 1 })).toBe(false);
    expect(tierPassed(4, { 'trouble:silent': 1, 'trouble:hot': 1, 'trouble:memory': 1 })).toBe(true);
    expect(tierPassed(5, { 'exam:office': 59, 'challenge:office': 100 })).toBe(false);
    expect(tierPassed(5, { 'exam:office': 60 })).toBe(true);
    expect(TIERS.map((t) => tierReached(t, [0, 1]))).toEqual([true, true, true, false, false, false]);
  });
  it('the boot chain covers every failure once, and introduction cards exist for every step that names one', () => {
    const fails: BootFail[] = ['dead', 'cpu', 'dram', 'vga', 'fan', 'pump', 'thermal', 'power', 'noboot'];
    expect(BOOT_CHAIN.flatMap((s) => s.fails).sort()).toEqual([...fails].sort());
    const cards = TIERS.flatMap((t) => TIER_CARDS[t]);
    expect(new Set(cards).size).toBe(cards.length);
    expect(introCards(null, 'guided', 'case')).toEqual([]);
    for (const p of [...TIER_PLAY[4].map((x) => ({ ...x, t: 4 as const })), ...TIER_PLAY[5].map((x) => ({ ...x, t: 5 as const }))]) for (const c of introCards(p.t, p.mode, null)) expect(TIER_CARDS[p.t], p.ref).toContain(c);
    expect(new Set(TIER_PLAY[5].flatMap((p) => introCards(5, p.mode, null)))).toEqual(new Set(TIER_CARDS[5]));
    for (const t of guided) for (const s of ownSteps(t)) if (STEP_CARD[s.id]) expect(TIERS.filter((x) => x <= t).flatMap((x) => TIER_CARDS[x]), s.id).toContain(STEP_CARD[s.id]);
    for (const t of guided) for (const c of TIER_CARDS[t]) expect(ownSteps(t).map((s) => STEP_CARD[s.id]), `tier ${t}`).toContain(c);
  });
});
