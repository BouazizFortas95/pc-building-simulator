import { TIER_CARDS, TIERS, type ProgressionTier } from '../data/parts';
import { rulesFor, tierPassed } from '../engine/modes';
import type { Session } from './game';

const isTier = (t: unknown): t is ProgressionTier => TIERS.includes(t as ProgressionTier);
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const CARDS = TIERS.flatMap((t) => TIER_CARDS[t]);

/**
 * Brings a saved game of any earlier release up to date. Fields that are missing or damaged get a safe default,
 * so a session saved before the tiers existed continues exactly as it was: no tier, full catalogue, full scoring.
 */
export function upgradeSave(saved: unknown): Record<string, unknown> {
  if (!saved || typeof saved !== 'object') return {};
  const s = saved as Record<string, unknown>;
  return {
    ...s,
    tier: isTier(s.tier) ? s.tier : 0,
    tiersDone: [...new Set(list(s.tiersDone).filter(isTier))],
    cards: [...new Set(list(s.cards).filter((c) => CARDS.includes(c as string)))],
    session: upgradeSession(s.session),
  };
}

function upgradeSession(raw: unknown): Session | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Session;
  if (!s.build || !s.mode) return null;
  const rules = rulesFor(s.mode, isTier(s.tier) ? s.tier : null);
  const flag = (k: 'strictCatalog' | 'scoringEnabled' | 'showHints') => (typeof s[k] === 'boolean' ? s[k] : rules[k]);
  return { ...s, tier: rules.tier, strictCatalog: flag('strictCatalog'), scoringEnabled: flag('scoringEnabled'), showHints: flag('showHints'), notes: s.notes ?? 0 };
}

/** Finished tiers. The last two are read from the saved results, so repairs and examinations done outside the ladder count too. */
export const finishedTiers = (tiersDone: ProgressionTier[], best: Record<string, number>) => TIERS.filter((t) => tiersDone.includes(t) || tierPassed(t, best));
