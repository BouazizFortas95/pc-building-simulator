/**
 * Fast-changing data shared between pointer events, the render loop and the HTML markers.
 * It lives outside React on purpose: none of it should trigger a re-render.
 */
import type React from 'react';
import { useGame } from '../store/game';
import en from '../i18n/en';
import ar from '../i18n/ar';
import { sfx } from '../audio/audio';

export interface MarkerRef { el: HTMLElement; at: string; x: number; y: number; visible: boolean; target: boolean }
export const stage = { x: 0, y: 0, active: false, markers: new Map<string, MarkerRef>() };
if (import.meta.env.DEV) Object.assign(window, { __stage: stage });

/** Large targets catch a part from further away than a small header does. */
const reach = (id: string) => (['desk', 'bench', 'tray', 'psu'].includes(id) ? 210 : /^(cooler|pcie:|fan:|bay\d$|so:)/.test(id) ? 90 : 60);

export function nearestTarget(x: number, y: number): string | null {
  let best: string | null = null, d = 1;
  for (const [id, m] of stage.markers) {
    if (!m.target || !m.visible) continue;
    const q = Math.hypot(m.x - x, m.y - y) / reach(id);
    if (q < d) { d = q; best = id; }
  }
  return best;
}

/** Pointer-down on an inventory card or on a part that can be picked up. A tap selects, a move starts a drag. */
export function startDrag(e: React.PointerEvent, item: string) {
  if (e.button) return;
  const { clientX: x0, clientY: y0, pointerId } = e;
  let moved = false;
  const g = useGame.getState;
  const wasHeld = g().held?.item === item;
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    stage.x = ev.clientX; stage.y = ev.clientY; stage.active = true;
    if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) {
      moved = true;
      if (!wasHeld) g().hold(item);
      if (g().held?.item !== item) return end();
      g().set({ dragging: true });
    }
    if (moved) { const h = nearestTarget(ev.clientX, ev.clientY); if (h !== g().hover) g().set({ hover: h }); }
  };
  const up = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    end();
    if (!moved) { g().hold(wasHeld ? null : item); return; }
    const over = document.elementFromPoint(ev.clientX, ev.clientY);
    const target = nearestTarget(ev.clientX, ev.clientY);
    g().set({ dragging: false, hover: null });
    if (target) g().placeHeld(target);
    else if (over?.closest('[data-panel]')) g().hold(null);
    else { sfx('error'); g().say('bad', (g().lang === 'ar' ? ar : en).ui.missDrop); }
  };
  // The browser takes over when the gesture turns out to be a scroll of the parts list.
  const cancel = (ev: PointerEvent) => { if (ev.pointerId === pointerId) { end(); if (moved) g().set({ dragging: false, hover: null }); } };
  const end = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
}
