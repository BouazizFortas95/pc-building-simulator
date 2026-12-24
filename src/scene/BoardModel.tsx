import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { boardLayout, type BoardLayout, type V3 } from '../engine/layout';
import { partAs } from '../data/parts';
import type { BoardPart } from '../engine/types';
import { B, C, FONT, G, grid, Label, M, Many, mat, R, row, seeded, tex } from './kitlib';

function pcbTexture(b: BoardPart, L: BoardLayout) {
  const K = 420;
  return tex(`pcb|${b.id}`, Math.round(L.w * K), Math.round(L.h * K), (c, w, h) => {
    c.fillStyle = b.color!; c.fillRect(0, 0, w, h);
    const rnd = seeded(b.id.length * 7919 + w);
    const X = (x: number) => x * K, Y = (y: number) => -y * K;
    // Bundles of traces with 45 degree bends
    c.lineWidth = 1.6; c.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      let x = rnd() * w, y = rnd() * h;
      const n = 3 + Math.floor(rnd() * 7), dir = Math.floor(rnd() * 8);
      c.strokeStyle = `rgba(255,255,255,${0.035 + rnd() * 0.05})`;
      const pts: [number, number][] = [[x, y]];
      for (let s = 0, d = dir; s < 3; s++, d += rnd() > 0.5 ? 1 : -1) { const l = 40 + rnd() * 160; x += Math.cos((d * Math.PI) / 4) * l; y += Math.sin((d * Math.PI) / 4) * l; pts.push([x, y]); }
      for (let k = 0; k < n; k++) { c.beginPath(); pts.forEach(([a, e], j) => (j ? c.lineTo(a + k * 5, e + k * 5) : c.moveTo(a + k * 5, e + k * 5))); c.stroke(); }
    }
    c.fillStyle = 'rgba(214,190,130,.35)';
    for (let i = 0; i < 420; i++) { c.beginPath(); c.arc(rnd() * w, rnd() * h, 1.8, 0, 7); c.fill(); }
    // Tiny SMD parts
    for (let i = 0; i < 260; i++) { const x = rnd() * w, y = rnd() * h, v = rnd() > 0.5; c.fillStyle = rnd() > 0.5 ? '#8d7a58' : '#2b2c2f'; c.fillRect(x, y, v ? 9 : 5, v ? 5 : 9); c.fillStyle = '#b9bcc1'; c.fillRect(x, y, v ? 2 : 5, v ? 5 : 2); }
    // Mounting pads
    for (const [x, y] of L.holes) { c.fillStyle = '#a9a79d'; c.beginPath(); c.arc(X(x), Y(y), 21, 0, 7); c.fill(); c.fillStyle = '#0b0c0d'; c.beginPath(); c.arc(X(x), Y(y), 11, 0, 7); c.fill(); }
    // Silkscreen
    c.fillStyle = 'rgba(236,234,228,.92)'; c.strokeStyle = 'rgba(236,234,228,.7)'; c.lineWidth = 2; c.textAlign = 'center'; c.textBaseline = 'middle';
    const say = (t: string, x: number, y: number, px = 24, turn = false) => { c.save(); c.translate(X(x), Y(y)); if (turn) c.rotate(-Math.PI / 2); c.font = `600 ${px}px ${FONT}`; c.fillText(t, 0, 0); c.restore(); };
    for (const [k, [x, y]] of Object.entries(L.headers)) {
      if (k === 'ATX24') say('ATX_PWR', x - 0.12, y, 22, true);
      else if (x > L.w - 0.2) say(k, x - 0.2, y + 0.0, 19, false);
      else if (y > -0.2) say(k, x, y - 0.1, k.length > 7 ? 15 : 18);
      else say(k, x, y + 0.1, k.length > 7 ? 16 : 19);
    }
    L.dimms.forEach((d) => say(d.id, d.x, L.dimmY - 0.735, 20));
    L.m2.forEach((m) => { c.strokeRect(X(m.x - 0.42), Y(m.y + 0.125), K * 0.84, K * 0.25); say(m.id, m.x - 0.28, m.y + 0.165, 18); });
    L.pcie.forEach((s) => say(s.id, 0.36, s.y, 18));
    say(b.name.replace(/ (ATX|Micro-ATX|Mini-ITX)$/, '').toUpperCase(), L.w * 0.36, b.ff === 'ITX' ? -1.15 : -L.h + 0.28, b.ff === 'ITX' ? 22 : 40);
  });
}

function Header({ at, nx, ny, color = '#141517', shroud = false, d = 0.026 }: { at: V3; nx: number; ny: number; color?: string; shroud?: boolean; d?: number }) {
  const pins = useMemo(() => grid(nx, ny, [-(nx - 1) * d / 2, -(ny - 1) * d / 2, 0.045], d, d), [nx, ny, d]);
  const m = mat(color, { rough: 0.6 });
  return <G p={at}>
    <B s={[nx * d + 0.01, ny * d + 0.01, 0.025]} p={[0, 0, 0.0125]} m={m} noShadow />
    <Many at={pins} s={[0.008, 0.008, 0.07]} m={M.pin} />
    {shroud && <>{[-1, 1].map((k) => <B key={k} s={[nx * d + 0.05, 0.012, 0.085]} p={[0, k * (ny * d / 2 + 0.018), 0.043]} m={m} />)}{[-1, 1].map((k) => <B key={k} s={[0.012, ny * d + 0.05, 0.085]} p={[k * (nx * d / 2 + 0.018), 0, 0.043]} m={m} />)}</>}
  </G>;
}
/** Latched power socket: open box with a grid of cavities. */
function PowerSocket({ at, nx, ny, vertical = false }: { at: V3; nx: number; ny: number; vertical?: boolean }) {
  const d = 0.042, w = nx * d + 0.012, h = ny * d + 0.012;
  const holes = useMemo(() => grid(nx, ny, [-(nx - 1) * d / 2, -(ny - 1) * d / 2, 0.122], d, d), [nx, ny]);
  return <G p={at} r={[0, 0, vertical ? Math.PI / 2 : 0]}>
    <R s={[w, h, 0.12]} p={[0, 0, 0.06]} m={M.plastic} q={0.008} />
    <Many at={holes} s={[0.028, 0.028, 0.004]} m={mat('#050506', { rough: 1 })} />
    <B s={[0.06, 0.014, 0.05]} p={[0, h / 2 + 0.007, 0.095]} m={M.plastic} />
  </G>;
}

function CpuSocket({ b, L, open, filled }: { b: BoardPart; L: BoardLayout; open: boolean; filled: boolean }) {
  const lever = useRef<THREE.Group>(null), plate = useRef<THREE.Group>(null);
  const intel = b.socket.startsWith('LGA1');
  const pga = b.socket === 'AM4';
  useFrame((_, dt) => {
    if (lever.current) lever.current.rotation.x = THREE.MathUtils.damp(lever.current.rotation.x, open ? 1.75 : 0, 7, dt);
    if (plate.current) plate.current.rotation.x = THREE.MathUtils.damp(plate.current.rotation.x, open ? -1.95 : 0, 6, dt);
  });
  const w = intel ? 0.375 : 0.4, h = intel ? 0.45 : 0.4;
  const pads = useMemo(() => grid(22, 24, [-w / 2 + 0.024, -h / 2 + 0.026, 0.0375], (w - 0.048) / 21, (h - 0.052) / 23).filter(([x, y]) => Math.abs(x) > 0.06 || Math.abs(y) > 0.07), [w, h]);
  return <G p={[L.socket[0], L.socket[1], 0]}>
    <R s={[w + 0.12, h + 0.14, 0.035]} p={[0, 0, 0.018]} m={pga ? M.white : M.plastic} q={0.01} />
    <Many at={pads} s={[0.008, 0.008, 0.004]} m={pga ? M.rubber : M.gold} />
    {/* Alignment triangle, lower-left corner */}
    <mesh position={[-w / 2 - 0.034, -h / 2 - 0.044, 0.037]} material={M.gold}><shapeGeometry args={[TRI]} /></mesh>
    {/* Backplate screws / cooler holes */}
    {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => <C key={`${x}${y}`} a={0.026} h={0.03} p={[x * 0.36, y * 0.36, 0.015]} m={M.darkSteel} seg={14} />)}
    {!pga && <group position={[0, h / 2 + 0.075, 0.05]}><group ref={plate}>
      <G p={[0, -h / 2 - 0.075, filled ? 0.034 : 0.012]}>
        {[-1, 1].map((k) => <B key={k} s={[0.062, h + 0.16, 0.014]} p={[k * (w / 2 + 0.018), 0, 0]} m={M.steel} />)}
        {[-1, 1].map((k) => <B key={k} s={[w + 0.09, 0.06, 0.014]} p={[0, k * (h / 2 + 0.048), 0]} m={M.steel} />)}
        {!filled && <B s={[w - 0.03, h + 0.04, 0.012]} p={[0, 0, 0.004]} m={M.plastic} />}
        {!filled && <Label text={`${b.socket}\nREMOVE AFTER CPU IS IN`} s={[0.26, 0.1]} p={[0, 0, 0.0115]} size={0.55} />}
      </G>
    </group></group>}
    {/* Retention lever: hinged at the top on the right */}
    <group position={[w / 2 + 0.085, h / 2 + 0.05, 0.045]}><group ref={lever}>
      <C a={0.011} h={h + 0.12} p={[0, -(h + 0.12) / 2, 0]} r={[0, 0, 0]} m={M.steel} seg={10} />
      <C a={0.011} h={0.07} p={[0.03, -(h + 0.12), 0]} r={[0, 0, Math.PI / 2]} m={M.steel} seg={10} />
      <C a={0.011} h={0.12} p={[-0.05, 0, 0]} r={[0, 0, Math.PI / 2]} m={M.steel} seg={10} />
    </group></group>
  </G>;
}
const TRI = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.05, 0), new THREE.Vector2(0, 0.05)]);

function Dimm({ x, y, open, accent, ddr5 }: { x: number; y: number; open: boolean; accent: string; ddr5: boolean }) {
  const a = useRef<THREE.Group>(null), c = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (a.current) a.current.rotation.x = THREE.MathUtils.damp(a.current.rotation.x, open ? -0.6 : 0, 12, dt);
    if (c.current) c.current.rotation.x = THREE.MathUtils.damp(c.current.rotation.x, open ? 0.6 : 0, 12, dt);
  });
  return <G p={[x, y, 0]}>
    {[-1, 1].map((k) => <B key={k} s={[0.022, 1.36, 0.08]} p={[k * 0.021, 0, 0.04]} m={mat(accent, { rough: 0.5 })} />)}
    <B s={[0.03, 1.34, 0.03]} p={[0, 0, 0.015]} m={M.rubber} />
    <Many at={row(60, [0, -0.62, 0.033], [0, 0.021, 0])} s={[0.018, 0.009, 0.008]} m={M.gold} />
    {/* Key that must meet the notch in the module */}
    <B s={[0.03, 0.02, 0.07]} p={[0, ddr5 ? 0.02 : 0.055, 0.04]} m={mat(accent, { rough: 0.5 })} />
    <group position={[0, 0.69, 0.02]}><group ref={a}><R s={[0.05, 0.05, 0.17]} p={[0, 0.005, 0.085]} m={M.plasticGrey} q={0.01} /></group></group>
    <group position={[0, -0.69, 0.02]}><group ref={c}><R s={[0.05, 0.05, 0.17]} p={[0, -0.005, 0.085]} m={M.plasticGrey} q={0.01} /></group></group>
  </G>;
}

export function BoardModel({ id, socketOpen = false, cpuIn = false, dimmOpen = {}, led = null, powered = false }: { id: string; socketOpen?: boolean; cpuIn?: boolean; dimmOpen?: Record<string, boolean>; led?: string | null; powered?: boolean }) {
  const b = partAs('board', id);
  const L = boardLayout(b.ff);
  const itx = b.ff === 'ITX';
  const surface = useMemo(() => mat('#ffffff', { map: pcbTexture(b, L), rough: 0.55, metal: 0.05 }), [b, L]);
  const edge = mat(b.color!, { rough: 0.7 });
  const H = L.headers;
  const sx = L.socket[0], sy = L.socket[1];
  const caps = useMemo<V3[]>(() => [...row(6, [sx - 0.3, sy + 0.46, 0.05], [0.12, 0, 0]), ...row(4, [sx + 0.42, sy - 0.2, 0.05], [0, 0.13, 0]).filter(() => !itx), ...(itx ? [] : [...row(4, [0.3, -L.h + 0.42, 0.05], [0.1, 0, 0]), [2.2, -0.35, 0.05] as V3, [2.2, -0.48, 0.05] as V3])], [sx, sy, itx, L.h]);
  const chokes = useMemo<V3[]>(() => [...row(itx ? 5 : 8, [sx - 0.47, sy - 0.36, 0.045], [0, itx ? 0.13 : 0.105, 0]), ...row(5, [sx - 0.3, sy + 0.56, 0.045], [0.13, 0, 0]).filter(() => !itx)], [sx, sy, itx]);
  const heat = mat('#3a3d43', { metal: 0.85, rough: 0.38 });
  const fins = useMemo(() => row(itx ? 8 : 11, [0, itx ? -0.38 : -0.5, 0.17], [0, 0.1, 0]), [itx]);
  return <group>
    <mesh position={[L.w / 2, -L.h / 2, -0.008]} material={[edge, edge, edge, edge, surface, edge]} castShadow receiveShadow><boxGeometry args={[L.w, L.h, 0.016]} /></mesh>

    {/* Rear I/O block and its ports */}
    <R s={[0.34, itx ? 1.08 : 1.24, 0.36]} p={[0.17, itx ? -0.76 : -0.8, 0.18]} m={mat('#24262a', { metal: 0.5, rough: 0.5 })} q={0.03} />
    <G p={[0.005, itx ? -0.76 : -0.8, 0.17]} r={[0, -Math.PI / 2, 0]}>
      {[-0.42, -0.27, 0.05, 0.2].map((y, i) => <G key={y} p={[0, y, 0]}><B s={[0.24, 0.12, 0.02]} m={M.steel} /><B s={[0.2, 0.034, 0.022]} p={[0, 0.028, 0.002]} m={mat(i < 2 ? '#2f66b0' : '#b3362b')} /><B s={[0.2, 0.034, 0.022]} p={[0, -0.028, 0.002]} m={mat(i < 2 ? '#2f66b0' : '#b3362b')} /></G>)}
      <B s={[0.24, 0.15, 0.02]} p={[0, -0.11, 0]} m={M.steel} /><B s={[0.13, 0.11, 0.024]} p={[0, -0.11, 0]} m={M.rubber} />
      {[['#6fae5b', -0.07], ['#6ea7d6', 0.01], ['#d68a9b', 0.09]].map(([c, x]) => <C key={c} a={0.03} h={0.03} p={[x as number, 0.36, 0.002]} r={[Math.PI / 2, 0, 0]} m={mat(c as string)} seg={16} />)}
    </G>
    <Label text={b.chipset} s={[0.24, 0.12]} p={[0.17, itx ? -0.5 : -0.5, 0.362]} fg="#9a9da3" />

    {/* Voltage regulators and their heatsinks */}
    <G p={[sx - 0.6 + (itx ? 0.02 : 0), sy, 0]}>
      <R s={[0.16, itx ? 0.92 : 1.12, 0.16]} p={[itx ? 0.02 : 0.0, 0, 0.09]} m={heat} q={0.02} />
      <Many at={fins} s={[0.15, 0.035, 0.12]} m={heat} />
    </G>
    {!itx && <R s={[0.72, 0.13, 0.2]} p={[sx, sy + 0.61, 0.11]} m={heat} q={0.02} />}
    <Many at={chokes} s={[0.075, 0.08, 0.075]} m={M.plasticGrey} shadow />
    <Many at={caps} s={[0.06, 0.06, 0.1]} m={mat('#2b2d31', { metal: 0.3, rough: 0.4 })} shape="cyl" shadow />
    <Many at={caps.map(([x, y]) => [x, y, 0.101] as V3)} s={[0.05, 0.05, 0.003]} m={M.alu} shape="cyl" />

    <CpuSocket b={b} L={L} open={socketOpen} filled={cpuIn} />
    {L.dimms.map((d) => <Dimm key={d.id} x={d.x} y={L.dimmY} open={!!dimmOpen[d.id]} accent={/2$/.test(d.id) ? '#55595f' : '#1b1c1f'} ddr5={b.ram === 'DDR5'} />)}

    {/* Expansion slots */}
    {L.pcie.map((s) => {
      const len = s.type === 'x1' ? 0.25 : 0.89, x0 = 0.52;
      return <G key={s.id} p={[x0 + len / 2, s.y, 0]}>
        {[-1, 1].map((k) => <B key={k} s={[len, 0.026, 0.11]} p={[0, k * 0.022, 0.055]} m={s.type === 'x16' ? M.darkSteel : M.plastic} />)}
        <B s={[len, 0.03, 0.03]} p={[0, 0, 0.015]} m={M.rubber} />
        <B s={[0.02, 0.06, 0.11]} p={[-len / 2 + 0.13, 0, 0.055]} m={M.plastic} />
        {s.type !== 'x1' && <R s={[0.07, 0.07, 0.13]} p={[len / 2 + 0.04, 0, 0.065]} m={M.plasticGrey} q={0.012} />}
      </G>;
    })}

    {/* M.2: connector on the left, brass stand-off on the right */}
    {L.m2.map((m) => <G key={m.id} p={[m.x, m.y, 0]}>
      <R s={[0.08, 0.24, 0.05]} p={[-0.42, 0, 0.025]} m={M.plastic} q={0.008} />
      <C a={0.028} h={0.04} p={[0.42, 0, 0.02]} m={M.brass} seg={6} />
    </G>)}

    {/* Chipset heatsink, battery, controllers */}
    {!itx && <>
      <R s={[0.62, 0.5, 0.09]} p={[1.86, b.ff === 'ATX' ? -2.42 : -2.0, 0.05]} m={heat} q={0.02} />
      <Label text={b.chipset} s={[0.36, 0.2]} p={[1.86, b.ff === 'ATX' ? -2.42 : -2.0, 0.0965]} fg="#b9bcc1" />
      <C a={0.1} h={0.035} p={[0.36, b.ff === 'ATX' ? -2.24 : -2.02, 0.02]} m={M.steel} />
      <B s={[0.14, 0.14, 0.02]} p={[0.32, -L.h + 0.26, 0.01]} m={M.chip} />
    </>}
    {itx && <C a={0.1} h={0.035} p={[0.52, -1.5, 0.02]} m={M.steel} />}
    <B s={[0.12, 0.12, 0.02]} p={[itx ? 1.24 : 1.5, itx ? -1.62 : -1.72, 0.01]} m={M.chip} noShadow />

    {/* Connectors */}
    <PowerSocket at={[H.ATX24[0], H.ATX24[1], 0]} nx={12} ny={2} vertical />
    <PowerSocket at={[H.EPS[0], H.EPS[1], 0]} nx={4} ny={2} />
    <Header at={[H.CPU_FAN[0], H.CPU_FAN[1], 0]} nx={4} ny={1} color="#d8d6cf" />
    <Header at={[H.AIO_PUMP[0], H.AIO_PUMP[1], 0]} nx={4} ny={1} color="#3a3d42" />
    <Header at={[H.SYS_FAN[0], H.SYS_FAN[1], 0]} nx={4} ny={1} />
    <Header at={[H.PWR_SW[0], H.PWR_SW[1], 0]} nx={2} ny={1} color="#3b7a4b" d={0.036} />
    <Header at={[H.PWR_LED[0], H.PWR_LED[1], 0]} nx={2} ny={1} color="#d8d6cf" d={0.036} />
    <Header at={[H.USB2[0], H.USB2[1], 0]} nx={5} ny={2} />
    <Header at={[H.HD_AUDIO[0], H.HD_AUDIO[1], 0]} nx={5} ny={2} color="#4a5a48" />
    <Header at={[H.USB3[0], H.USB3[1], 0]} nx={2} ny={10} color="#2b4f9a" shroud d={0.022} />
    {['SATA1', 'SATA2'].map((k) => <G key={k} p={[H[k][0], H[k][1], 0]}>
      <R s={[0.15, 0.13, 0.09]} p={[0, 0, 0.045]} m={M.plastic} q={0.008} /><B s={[0.02, 0.1, 0.012]} p={[-0.02, 0, 0.091]} m={M.gold} /><B s={[0.05, 0.016, 0.012]} p={[0, -0.042, 0.091]} m={M.rubber} />
    </G>)}

    {/* Debug lights */}
    <G p={[L.w - (itx ? 0.24 : 0.5), itx ? -0.12 : -0.14, 0]}>
      {['CPU', 'DRAM', 'VGA', 'BOOT'].map((k, i) => <G key={k} p={[i * 0.055, 0, 0]}>
        <B s={[0.026, 0.018, 0.012]} p={[0, 0, 0.006]} noShadow m={powered && led === k ? mat('#ff5a3c', { emissive: k === 'BOOT' ? '#7dff6a' : '#ff3b1f', glow: 5 }) : mat('#d8d6cf')} />
      </G>)}
    </G>
    {powered && <B s={[0.03, 0.02, 0.012]} p={[L.w - 0.12, -L.h + 0.2, 0.006]} m={mat('#9dff9a', { emissive: '#4dff5a', glow: 4 })} noShadow />}
    {b.ff !== 'ITX' && <Label text={b.name.split(' ')[1].toUpperCase()} s={[0.6, 0.16]} p={[sx, sy + 0.61, 0.2115]} fg="#cfd2d6" />}
  </group>;
}
