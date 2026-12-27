import { useEffect, useState } from 'react';
import { useGame } from '../store/game';
import { errorsOf, powerBudget } from '../engine/validate';
import { part, partAs } from '../data/parts';
import { sfx } from '../audio/audio';
import { Icon, useT } from './common';
import { Explain } from './Hud';
import { BootChain } from './Tiers';

type Phase = 'spin' | 'post' | 'bios' | 'os' | 'fail';

/** Monitor view of the first boot. The content comes from the boot simulation, not from a script. */
export function Boot() {
  const T = useT();
  const boot = useGame((s) => s.boot)!;
  const s = useGame((g) => g.session)!;
  const endBoot = useGame((g) => g.endBoot);
  const [phase, setPhase] = useState<Phase>('spin');
  const [n, setN] = useState(0);
  const lines = boot.display ? boot.lines : [];
  useEffect(() => { useGame.getState().look('in'); }, []);
  useEffect(() => {
    let t = 0;
    if (phase === 'spin') t = window.setTimeout(() => setPhase(boot.display ? 'post' : 'fail'), boot.fail === 'dead' ? 1100 : 2600);
    if (phase === 'post') {
      if (n === 0) sfx('beep');
      t = window.setTimeout(() => (n < lines.length ? setN(n + 1) : setPhase(boot.ok ? 'bios' : 'fail')), n < lines.length ? 420 : 1100);
    }
    if (phase === 'os') t = window.setTimeout(endBoot, 2600);
    return () => clearTimeout(t);
  }, [phase, n, boot, lines.length, endBoot]);

  if (phase === 'spin') return <div data-panel className="absolute inset-x-0 bottom-3 z-30 flex justify-center"><button className="btn" onClick={() => setPhase(boot.display ? 'post' : 'fail')}>{T.ui.skip}</button></div>;
  const errors = errorsOf(s.build);
  const secret = !s.showHints;
  // A repair is about finding the cause, so there the chain is the hint and the cause stays folded.
  const repair = s.mode === 'trouble';
  return <div data-panel role="dialog" aria-modal="true" aria-label={T.ui.monitor} className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/60 p-3">
    <div className="rise w-full max-w-2xl">
      <div className="overflow-hidden rounded-xl border-[10px] border-[#0a0b0c] bg-black" dir="ltr">
        <div className="min-h-[280px] p-5 font-sans text-[15px] text-[#dfe5ea] sm:min-h-[330px]">
          {!boot.display && <p className="grid h-[250px] place-items-center text-lg text-[#7d858d]" dir="auto">{T.ui.noSignal}</p>}
          {boot.display && (phase === 'post' || phase === 'fail') && <div>
            <p className="head text-xl font-semibold">{partAs('board', s.build.board!.id).name}</p><p className="mb-4 text-[#7d858d]">UEFI BIOS 2.41, POST</p>
            <table className="w-full"><tbody>{lines.slice(0, phase === 'fail' ? undefined : n).map((l, i) => <tr key={i} className={l.ok ? '' : 'text-bad'}><td className="w-28 py-0.5 text-[#7d858d]">{l.k}</td><td>{l.v}</td><td className={`text-end font-semibold ${l.ok ? 'text-ok' : 'text-bad'}`}>{l.ok ? 'OK' : 'ERROR'}</td></tr>)}</tbody></table>
          </div>}
          {phase === 'bios' && <Bios />}
          {phase === 'os' && <div className="grid h-[250px] place-content-center justify-items-center gap-4"><span className="size-10 animate-spin rounded-full border-4 border-[#30363b] border-t-bone" /><p dir="auto">{T.ui.loadingOs}</p></div>}
        </div>
      </div>
      <div className="mx-auto h-4 w-24 bg-[#0a0b0c]" /><div className="mx-auto mb-3 h-2 w-52 rounded-full bg-[#0a0b0c]" />
      {phase === 'bios' && (errors.length ? <div className="panel rounded-xl border-2 border-wait p-4"><p className="mb-3 font-semibold text-wait">{T.ui.bootOkErr}</p>{!secret && !repair && <Explain code={errors[0].code} p={errors[0].p} />}<button className="btn-main mt-4 w-full" onClick={endBoot}>{T.ui.backToBench}</button></div>
        : <button autoFocus className="btn-main w-full" onClick={() => { sfx('click'); setPhase('os'); }}>{T.ui.exitBios}</button>)}
      {phase === 'post' && <button className="btn w-full" onClick={() => { setN(lines.length); setPhase(boot.ok ? 'bios' : 'fail'); }}>{T.ui.skip}</button>}
      {phase === 'fail' && boot.fail && <div className="panel rounded-xl border-2 border-bad p-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-bad"><Icon n="warn" />{T.ui.bootFailed}: {T.boot[boot.fail][0]}</h2>
        <p className="mt-1 text-[15px]">{T.boot[boot.fail][1]}</p>
        <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-mute"><span>{T.ui.debugLeds}</span>{['CPU', 'DRAM', 'VGA', 'BOOT'].map((l) => <span key={l} className={`flex items-center gap-1.5 font-semibold ${boot.led === l ? 'text-bad' : ''}`}><span className={`size-2.5 rounded-full ${boot.led === l ? 'bg-bad' : 'bg-line'}`} />{l}</span>)}</div>
        {!secret && s.tier !== null && <div className="mt-4 border-t border-line pt-3"><BootChain fail={boot.fail} /></div>}
        {!secret && boot.causes[0] && <details className="mt-3 border-t border-line pt-3" open={!repair}><summary className="mb-2 cursor-pointer text-sm font-semibold">{T.ui.cause}</summary><Explain code={boot.causes[0]} p={errors.find((e) => e.code === boot.causes[0])?.p ?? {}} /></details>}
        <button autoFocus className="btn-main mt-4 w-full" onClick={endBoot}>{T.ui.backToBench}</button>
      </div>}
    </div>
  </div>;
}

function Bios() {
  const T = useT();
  const b = useGame((g) => g.session!.build);
  const boot = useGame((g) => g.boot)!;
  const L = (k: string) => boot.lines.find((l) => l.k === k)?.v ?? '';
  const rows: [string, string][] = [
    [T.ui.processor, L('CPU')], [T.ui.memory, L('DRAM')], [T.ui.graphics, L('VGA')], [T.ui.cpuTemp, `${boot.cpuTemp} °C`], [T.ui.fanSpeed, `${600 + boot.cpuTemp * 14} RPM`], [T.ui.powerUse, `${powerBudget(b).total} W`],
    ...boot.lines.filter((l) => l.k === 'BOOT').map((l, i) => [`${T.ui.bootPriority} ${i + 1}`, l.v] as [string, string]),
  ];
  return <div>
    <div className="mb-4 flex items-baseline justify-between border-b border-[#30363b] pb-2"><p className="head text-xl font-semibold">{T.ui.bios}</p><p className="text-[#7d858d]">{b.board && part(b.board.id).name}</p></div>
    <dl>{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-6 border-b border-[#1c2125] py-1.5"><dt className="shrink-0 text-[#8f979e]">{k}</dt><dd className="text-end">{v}</dd></div>)}</dl>
  </div>;
}
