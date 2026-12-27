import en, { type Dict, type Four } from './en';
import ar from './ar';
import type { Params } from '../engine/types';
import { PARTS } from '../data/parts';

export type Lang = 'en' | 'ar';
export const dicts: Record<Lang, Dict> = { en, ar };
const idByName = new Map(PARTS.map((p) => [p.name, p.id]));
const nameById = new Map(PARTS.map((p) => [p.id, p.name]));

export const itemName = (lang: Lang, id: string) => dicts[lang].items[id] ?? nameById.get(id) ?? id;
export const socketName = (lang: Lang, s: string) => {
  const D = dicts[lang];
  const [bay, what] = s.split(':');
  return what ? `${D.marks[bay]}: ${D.sockets[what]}` : D.sockets[s] ?? s;
};
/** Name of anything installed, addressed by its build key such as `ram:A2` or `plug:EPS`. */
export function keyName(lang: Lang, key: string): string {
  const D = dicts[lang];
  if (key.startsWith('plug:')) return socketName(lang, key.slice(5));
  const [k, slot] = key.split(':');
  if (D.marks[k] && /^bay/.test(k)) return D.marks[k];
  const topic: Record<string, string> = { standoffs: 'fastener' };
  const base = k === 'standoffs' ? itemName(lang, 'standoffs') : D.topics[topic[k] ?? k]?.[0] ?? k;
  const place = k === 'fan' && slot ? (slot === 'rear' ? D.marks.rear : fill(D.marks.front, { n: slot.replace('front', '') })) : slot;
  return k === 'fan' ? place : slot ? `${base} (${slot})` : base;
}
export const fill = (s: string, p: Params = {}) => s.replace(/\{(\w+)\}/g, (m, k) => (k in p ? String(p[k]) : m));

/** Engine results carry raw ids and catalogue names. Localise them just before display. */
export function locParams(lang: Lang, p: Params): Params {
  const sep = lang === 'ar' ? '، ' : ', ';
  return Object.fromEntries(Object.entries(p).map(([k, v]) => {
    if (typeof v !== 'string') return [k, v];
    if (k === 'socket') return [k, socketName(lang, v)];
    if (k === 'item') return [k, itemName(lang, v)];
    if (k === 'part') return [k, dicts[lang].topics[v]?.[0] ?? v];
    if (k === 'first') return [k, v.split(',').map((x) => keyName(lang, x)).join(sep)];
    const id = idByName.get(v);
    return [k, id ? itemName(lang, id) : v];
  }));
}
/** Names the steps the game has done, or only counts them when the list would be too long to read. */
export const doneForYou = (lang: Lang, steps: string[]) => {
  const D = dicts[lang];
  return steps.length > 3 ? fill(D.ui.tDidMany, { n: steps.length }) : fill(D.ui.tDid, { list: steps.map((s) => (lang === 'ar' ? `«${D.steps[s][0]}»` : `“${D.steps[s][0]}”`)).join(lang === 'ar' ? '، ' : ', ') });
};
export const okText = (lang: Lang, code: string, p: Params) => fill(dicts[lang].ok[code] ?? code, locParams(lang, p));
export const errText = (lang: Lang, code: string, p: Params): Four => dicts[lang].err[code].map((s) => fill(s, locParams(lang, p))) as Four;
