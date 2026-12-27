import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import en from '../src/i18n/en';
import ar from '../src/i18n/ar';
import { askOptions, STEPS, TIER_STEPS } from '../src/engine/steps';
import { emptyBuild } from '../src/engine/types';
import { BOOT_CHAIN } from '../src/engine/boot';
import { ORDERS, SCENARIOS } from '../src/engine/modes';
import { CARD_OF, KITS, PARTS, TIER_CARDS, TIERS } from '../src/data/parts';

const flat = (o: unknown, p = ''): [string, string][] => typeof o === 'string' ? [[p, o]] : Object.entries(o as object).flatMap(([k, v]) => flat(v, `${p}/${k}`));

it('Arabic covers every English key with the same placeholders', () => {
  const A = new Map(flat(ar));
  for (const [k, v] of flat(en)) {
    expect(A.has(k), `missing ${k}`).toBe(true);
    const vars = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort();
    if (k !== '/ui/webgl') expect(vars(A.get(k)!), k).toEqual(vars(v));
  }
});
it('every code the engine can produce is explained', () => {
  const src = readFileSync('src/engine/rules.ts', 'utf8') + readFileSync('src/engine/validate.ts', 'utf8') + readFileSync('src/engine/boot.ts', 'utf8');
  const bad = [...src.matchAll(/'(?:bad|warn)', '([\w.]+)'/g), ...src.matchAll(/\b(?:err|warn)\('([\w.]+)'/g), ...src.matchAll(/'(v\.\w+)'/g)].map((m) => m[1]);
  expect(bad.length).toBeGreaterThan(80);
  for (const c of new Set([...bad, 'ident.socket', 'ident.dimm', 'needAio', 'needCooler'])) expect(en.err[c], c).toHaveLength(4);
  for (const m of src.matchAll(/'(?:good|partial)', '(\w+)'/g)) expect(en.ok[m[1]], m[1]).toBeTruthy();
});
it('steps, kits, orders, scenarios and part topics have text', () => {
  for (const s of STEPS) expect(en.steps[s.id], s.id).toHaveLength(3);
  for (const k of KITS) expect(en.kits[k.id]).toBeTruthy();
  for (const o of ORDERS) expect(en.orders[o.id]).toBeTruthy();
  for (const s of SCENARIOS) expect(en.scenarios[s.id]).toBeTruthy();
  for (const p of PARTS) expect(en.topics[p.cat], p.cat).toHaveLength(6);
});
it('tiers, introduction cards and tier questions have text in both languages', () => {
  for (const D of [en, ar]) {
    expect(D.tiers).toHaveLength(TIERS.length);
    for (const t of D.tiers) expect(t.filter(Boolean)).toHaveLength(5);
    const cards = TIERS.flatMap((t) => TIER_CARDS[t]);
    for (const c of [...cards, ...Object.values(CARD_OF)]) expect(D.cards[c]?.filter(Boolean), c).toHaveLength(4);
    expect(Object.keys(D.cards).sort()).toEqual([...cards].sort());
    for (const s of BOOT_CHAIN) expect(D.chain[s.id], s.id).toBeTruthy();
    for (const s of TIER_STEPS) {
      const a = s.next(emptyBuild(), KITS[0]);
      const q = a?.t === 'act' ? a.id.split(':')[1] : '';
      expect(D.steps[s.id]?.filter(Boolean), s.id).toHaveLength(3);
      expect(D.err[`ident.${q}`]?.filter(Boolean), q).toHaveLength(4);
      expect(D.ok[`identOk.${q}`], q).toBeTruthy();
      for (const o of askOptions(emptyBuild(), q)) expect(D.answers[o.item] ?? PARTS.find((p) => p.id === o.item)?.name, o.item).toBeTruthy();
    }
  }
});
