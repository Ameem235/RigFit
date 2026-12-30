// Draws the PC on the work mat. One SVG unit is one millimetre, so parts are to scale.
//
// Animation: parts that are new since the last drawing drop in and snap into place, one after
// another in assembly order. When every part fits, the PC "powers on": a light sweeps the case,
// then fans spin, current runs along the power cables, air flows front to back and the memory glows.
// Looping animations use one shared clock (--ad), so they keep their place when the drawing is redrawn.
import { s } from './ui.js';
import { radiatorSpot } from './compat.js';

const VIEW = 560;
const BOARDS = { ATX: [244, 305], 'Micro-ATX': [244, 244], 'Mini-ITX': [170, 170] };
const GHOST_CASE = { l: 450, h: 466, layout: 'standard', gpu: 360, top: 240 };
const ORDER = ['case', 'board', 'cpu', 'ram', 'cooler', 'storage', 'storage2', 'gpu', 'psu'];   // assembly order

let before = null;            // slot -> what was drawn last time
let wasLive = false;

export function drawBench(svg, build, result, onPick) {
  const bad = new Set(result.errors.flatMap((e) => e.slots));
  const live = !result.errors.length && !result.missing.length;
  const c = build.case?.specs ?? GHOST_CASE;
  const x0 = (VIEW - c.l) / 2, y0 = VIEW - 34 - c.h;
  const front = c.layout === 'front-psu';
  const out = [];
  const defs = s('defs');
  let clips = 0;

  // ---- what changed since the last drawing ----
  const key = (slot) => build[slot] && (slot === 'ram' ? `${build.ram.id}x${build.ramQty || 1}` : build[slot].id);
  const now = Object.fromEntries(ORDER.map((slot) => [slot, key(slot)]));
  const first = before === null;
  const entering = ORDER.filter((slot) => now[slot] && now[slot] !== before?.[slot]);
  const leaving = new Set(ORDER.filter((slot) => before?.[slot] && !now[slot]));
  const gap = first || entering.length > 2 ? 110 : 0;
  const delayOf = (slot) => Math.max(0, entering.indexOf(slot)) * gap;
  const settled = entering.length ? (entering.length - 1) * gap + 650 : 0;
  const booting = live && !wasLive;
  svg.style.setProperty('--ad', booting ? `${settled + 900}ms` : `${-(performance.now() / 1000).toFixed(3)}s`);
  svg.classList.toggle('live', live);
  svg.classList.toggle('broken', !!result.errors.length);

  // A fan seen from the side: its blades slide past while the PC is on
  const fan = (x, y, w, h, cls = 'fan') => {
    const id = `fanclip${clips++}`;
    defs.append(s('clipPath', { id }, s('rect', { x: x + 2, y: y + 2, width: w - 4, height: h - 4, rx: 2 })));
    const along = w >= h, len = along ? w : h, blades = [];
    for (let i = -20; i < len + 12; i += 10) {
      blades.push(along ? s('line', { x1: x + i, y1: y, x2: x + i + 7, y2: y + h }) : s('line', { x1: x, y1: y + i, x2: x + w, y2: y + i + 7 }));
    }
    return s('g', { class: 'fanunit' }, s('rect', { class: cls, x, y, width: w, height: h, rx: 3 }),
      s('g', { 'clip-path': `url(#${id})` }, s('g', { class: `blades ${along ? 'bx' : 'by'}` }, blades)));
  };
  // A fan seen face on: blades that turn
  const rotor = (cx, cy, r, cls = 'rotor') => {
    const blades = [0, 72, 144, 216, 288].map((a) => s('path', {
      d: `M${cx} ${cy}q${r * 0.55} ${-r * 0.2} ${r * 0.9} ${r * 0.25}q${-r * 0.45} ${r * 0.05} ${-r * 0.9} ${-r * 0.25}z`,
      transform: `rotate(${a} ${cx} ${cy})`,
    }));
    return s('g', { class: cls }, s('circle', { cx, cy, r, class: 'rotorbox' }), blades, s('circle', { cx, cy, r: r * 0.22, class: 'hub' }));
  };

  // A clickable part: solid when chosen, dashed outline when still empty
  const part = (slot, label, x, y, w, ht, { extra = [], at, size = 15, turn = false, sub } = {}) => {
    const chosen = build[slot];
    const [tx, ty] = at ?? [x + w / 2, y + ht / 2];
    const enter = entering.includes(slot);
    const open = () => onPick(slot);
    out.push(s('g', {
      class: `part ${slot.replace('2', '')} ${chosen ? 'on' : 'empty'} ${chosen && bad.has(slot) ? 'bad' : ''} ${enter ? 'enter' : ''} ${leaving.has(slot) ? 'vacated' : ''}`,
      role: 'button', tabindex: 0, 'data-slot': slot, style: enter ? `--d:${delayOf(slot)}ms` : null,
      'aria-label': chosen ? `${label}: ${chosen.brand} ${chosen.name}. Change it` : `Choose ${label.toLowerCase()}`,
      onclick: open, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } },
    },
      s('title', {}, chosen ? `${label}: ${chosen.brand} ${chosen.name}` : `Add ${label.toLowerCase()}`),
      s('rect', { class: 'body', x, y, width: w, height: ht, rx: 4 }),
      chosen ? extra : [],
      s('text', { x: tx, y: ty + size * 0.35, 'font-size': size, 'text-anchor': 'middle', transform: turn ? `rotate(-90 ${tx} ${ty})` : null },
        chosen ? (sub ?? label) : `+ ${label}`)));
    // the yellow ring that flashes when a part clicks into place
    if (enter) out.push(s('rect', { class: 'snap', x: x - 5, y: y - 5, width: w + 10, height: ht + 10, rx: 8, style: `--d:${delayOf(slot)}ms`, 'aria-hidden': true }));
  };

  // ---- mat grid, 50 mm squares ----
  const grid = s('g', { class: 'grid', 'aria-hidden': true });
  for (let i = 50; i < VIEW; i += 50) {
    grid.append(s('line', { x1: i, y1: 0, x2: i, y2: VIEW }), s('line', { x1: 0, y1: i, x2: VIEW, y2: i }));
  }
  out.push(grid);

  // ---- case ----
  defs.append(s('clipPath', { id: 'caseinside' }, s('rect', { x: x0 + 9, y: y0 + 9, width: c.l - 18, height: c.h - 18, rx: 3 })));
  out.push(s('g', {
    class: `shell ${build.case ? 'on' : ''} ${bad.has('case') && build.case ? 'bad' : ''} ${entering.includes('case') ? 'enter' : ''}`, 'aria-hidden': true,
  },
    s('ellipse', { class: 'shadow', cx: x0 + c.l / 2, cy: y0 + c.h + 12, rx: c.l / 2 + 10, ry: 9 }),
    s('rect', { class: 'feet', x: x0 + 30, y: y0 + c.h, width: 50, height: 9, rx: 2 }),
    s('rect', { class: 'feet', x: x0 + c.l - 80, y: y0 + c.h, width: 50, height: 9, rx: 2 }),
    s('rect', { class: 'wall', x: x0, y: y0, width: c.l, height: c.h, rx: 7 }),
    s('rect', { class: 'inside', x: x0 + 9, y: y0 + 9, width: c.l - 18, height: c.h - 18, rx: 3 }),
    // rear exhaust fan
    build.case && fan(x0 + 11, y0 + (c.top ? 60 : 30), 20, 110, 'casefan')));

  // ---- front fans, where a front radiator would go ----
  if (build.case && c.front && radiatorSpot(build.cooler, build.case) !== 'front') {
    for (let i = 0; i < Math.floor(c.front / 120); i++) out.push(fan(x0 + c.l - 38, y0 + 24 + i * 126, 25, 120, 'casefan'));
  }

  // ---- motherboard ----
  const [bw, bh] = BOARDS[build.board?.specs.form ?? (front ? (c.h < 300 ? 'Mini-ITX' : 'Micro-ATX') : 'ATX')];
  const bx = x0 + 18, by = y0 + (front ? 16 : c.top ? 54 : 24);
  const itx = bw === 170;
  const cpuX = bx + (itx ? 80 : 104), cpuY = by + 84;
  const slotY = by + (itx ? 158 : 172);
  const traces = [];
  if (build.board) {
    // a few copper traces, lit while the PC is on
    for (let i = 0; i < 4; i++) {
      traces.push(s('path', { class: 'trace', style: `--k:${i}`, d: `M${cpuX + 30} ${cpuY - 12 + i * 8}h${(itx ? 18 : 30) + i * 4}v${-30 + i * 14}h${itx ? 10 : 16}` }));
    }
  }
  part('board', 'Motherboard', bx, by, bw, bh, {
    at: build.board ? [bx + bw / 2, by + bh - (bh > 244 ? 30 : 13)] : [bx + bw / 2, by + bh - 20],
    size: 14, sub: build.board && (itx ? ' ' : build.board.name),
    extra: [
      s('rect', { class: 'metal', x: bx - 6, y: by + 10, width: 24, height: itx ? 120 : 138, rx: 2 }),
      s('rect', { class: 'metal', x: bx + 34, y: by + 8, width: itx ? 84 : 118, height: 18, rx: 2 }),
      s('rect', { class: 'slotline', x: bx + 40, y: slotY + 4, width: 90, height: 7 }),
      ...traces,
      s('circle', { class: 'boardled', cx: bx + bw - 14, cy: by + 14, r: 3.5 }),
    ],
  });

  // ---- memory: one bar per slot, filled for each stick ----
  const slots = build.board?.specs.slots ?? 2;
  const sticks = build.ram ? build.ram.specs.sticks * (build.ramQty || 1) : 0;
  const rx = bx + (itx ? 134 : 178), step = slots > 2 ? 14 : 16;
  const order = slots > 2 ? [1, 3, 0, 2] : [1, 0];      // fill order used on real boards
  const bars = [];
  for (let i = 0; i < slots; i++) {
    const filled = order.indexOf(i) < sticks;
    bars.push(s('rect', { class: filled ? 'stick' : 'hole', x: rx + i * step, y: by + 18, width: 9, height: 133, rx: 1.5 }));
    if (filled) bars.push(s('rect', { class: 'rgb', style: `--k:${i}`, x: rx + i * step, y: by + 18, width: 9, height: 7, rx: 1.5 }));
  }
  part('ram', 'Memory', rx - 5, by + 13, slots * step + 4, 143, { extra: bars, turn: true, size: 13, sub: ' ' });

  // ---- processor and cooler ----
  part('cpu', 'CPU', cpuX - 24, cpuY - 24, 48, 48, {
    size: build.cpu ? 11 : 13, sub: build.cooler ? ' ' : build.cpu && build.cpu.name.replace(/^(Ryzen \d|Core i\d-|Core Ultra \d) ?/, '').replace(/ \(.*/, ''),
  });
  const cooler = build.cooler, spot = radiatorSpot(cooler, build.case);
  if (cooler) {
    const { w, d } = cooler.specs;
    const liquid = cooler.specs.type === 'liquid';
    const cx = cpuX - d / 2, cy = cpuY - w / 2;
    if (liquid) {
      const len = cooler.specs.radiator + 37, n = cooler.specs.radiator / 120;
      const where = spot ?? 'top';
      const rad = where === 'front'
        ? { x: x0 + c.l - 66, y: y0 + 22, w: 52, h: len }
        : where === 'side'
          ? { x: x0 + c.l - 30 - len, y: y0 + c.h - 140, w: len, h: 120 }
          : { x: x0 + Math.max(12, (c.l - len) / 2), y: y0 + 11, w: len, h: 38 };
      const fans = [];
      for (let i = 0; i < n; i++) {
        fans.push(where === 'front'
          ? fan(rad.x + 28, rad.y + 14 + i * 122, 20, 112)
          : fan(rad.x + 14 + i * 122, rad.y + rad.h - 18, 112, 14));
      }
      const hose = where === 'front'
        ? `M${cpuX + 26} ${cpuY - 8}C${cpuX + 120} ${cpuY - 60} ${rad.x - 60} ${rad.y + 60} ${rad.x} ${rad.y + 50}`
        : `M${cpuX + 26} ${cpuY - 8}C${cpuX + 90} ${cpuY - 20} ${cpuX + 70} ${rad.y + 60} ${rad.x + rad.w - 40} ${rad.y + rad.h}`;
      part('cooler', 'CPU cooler', rad.x, rad.y, rad.w, rad.h, {
        size: 13, turn: where === 'front', at: where === 'front' ? [rad.x + 14, rad.y + rad.h / 2] : [rad.x + rad.w / 2, rad.y + (where === 'side' ? 50 : 11)],
        sub: `${cooler.specs.radiator} mm radiator`,
        extra: [...fans, s('path', { class: 'hose', d: hose }), s('path', { class: 'coolant', d: hose }),
          s('circle', { class: 'pump', cx: cpuX, cy: cpuY, r: 34 }), s('circle', { class: 'impeller', cx: cpuX, cy: cpuY, r: 22 })],
      });
    } else {
      const fins = [];
      for (let x = cx + 28; x < cx + d - 6; x += 7) fins.push(s('line', { class: 'fin', x1: x, y1: cy + 5, x2: x, y2: cy + w - 5 }));
      part('cooler', 'CPU cooler', cx, cy, d, w, {
        extra: [...fins,
          // low-profile coolers have the fan on top, not at the side
          ...(cooler.specs.height > 60 ? [fan(cx + d - 2, cy + 3, 24, w - 6)] : []),
          s('rect', { class: 'tag', x: cpuX - 33, y: cpuY - 11, width: 66, height: 22, rx: 3 })],
        at: [cpuX, cpuY], size: 13, sub: `${cooler.specs.height} mm`,
      });
    }
  } else {
    part('cooler', 'Cooler', cpuX - 52, cpuY - 60, 104, 24, { size: 13 });
  }

  // ---- M.2 drives on the board, SATA drives by the front ----
  const drives = [['storage', build.storage], ['storage2', build.storage2]];
  drives.forEach(([slot, d], i) => {
    if (slot === 'storage2' && !d) return;
    if (d?.specs.bus === 'SATA') part(slot, 'Drive', x0 + c.l - 92, y0 + c.h - 58 - i * 24 - (front ? 20 : 34), 76, 20, { size: 12, sub: 'SATA drive' });
    else {
      const dx = bx + (itx ? 34 : 60), dy = by + (itx ? 143 : 151) + (i ? (itx ? -14 : 84) : 0), dh = itx ? 13 : 18;
      part(slot, 'Storage', dx, dy, 80, dh, { size: itx ? 11 : 12, sub: 'M.2 drive', extra: [s('circle', { class: 'activity', cx: dx + 72, cy: dy + dh / 2, r: 2.5 })] });
    }
  });

  // ---- graphics card with the case's length limit ----
  const gpu = build.gpu, gx = bx - 8;
  const gl = gpu?.specs.length ?? 240, gt = gpu?.specs.thick ?? 42;
  const gpuFans = [];
  if (gpu) {
    const n = gl > 285 ? 3 : 2, fw = (gl - 30) / n - 6;
    for (let i = 0; i < n; i++) gpuFans.push(fan(gx + 18 + i * (fw + 6), slotY + 9 + gt - 11, fw, 9, 'gpufan'));
  }
  part('gpu', 'Graphics card', gx, slotY + 9, gl, gt, {
    sub: gpu && `${gpu.specs.chip}, ${gpu.specs.length} mm`,
    extra: [
      s('rect', { class: 'metal', x: gx - 3, y: slotY + 3, width: 7, height: gt + 10, rx: 1 }),
      s('rect', { class: 'edge', x: gx + 8, y: slotY + 9, width: gl - 12, height: 6 }),
      ...gpuFans,
    ],
  });
  if (build.case) {
    const lx = gx + c.gpu, spare = c.gpu - gl;
    const late = entering.includes('gpu') || entering.includes('case');
    out.push(s('g', { class: `limit ${late ? 'late' : ''}`, style: late ? `--d:${Math.max(delayOf('gpu'), delayOf('case')) + 450}ms` : null, 'aria-hidden': true },
      gpu && s('rect', { class: `room ${spare < 0 ? 'short' : ''}`, x: Math.min(gx + gl, lx), y: slotY + 9, width: Math.abs(spare), height: gt }),
      gpu && Math.abs(spare) >= 30 && s('text', { class: 'roomtext', x: (gx + gl + lx) / 2, y: slotY + 9 + gt / 2 + 4, 'font-size': 11, 'text-anchor': 'middle' },
        spare < 0 ? `${spare} mm` : `+${spare} mm`),
      s('line', { x1: lx, y1: slotY - 14, x2: lx, y2: slotY + gt + 42 }),
      s('text', { x: lx - 6, y: slotY + gt + 24, 'font-size': 13, 'text-anchor': 'end' }, 'card limit'),
      s('text', { x: lx - 6, y: slotY + gt + 39, 'font-size': 13, 'text-anchor': 'end' }, `${c.gpu} mm`)));
  }

  // ---- power supply geometry (needed by the cables) ----
  const psu = build.psu;
  const sfx = psu?.specs.form === 'SFX' || (!psu && c.h < 300);
  const pw = sfx ? 100 : (psu?.specs.length ?? 140), ph = sfx ? 63 : 86;
  const px = front ? x0 + c.l - pw - 20 : x0 + 14, py = front ? y0 + 18 : y0 + c.h - ph - 14;

  // ---- power cables: drawn in when both ends are fitted, current runs along them while on ----
  if (psu) {
    const cables = [];
    const newest = (...slots) => Math.max(...slots.map((x) => (entering.includes(x) ? delayOf(x) + 380 : -1)));
    const cable = (d, ends, plug) => {
      const wait = newest(...ends);
      cables.push(s('g', { class: `cable ${wait >= 0 ? 'drawin' : ''}`, style: wait >= 0 ? `--d:${wait}ms` : null },
        s('path', { class: 'wire', d, pathLength: 1 }), s('path', { class: 'current', d }), plug));
    };
    const [sx, sy] = front ? [px + 12, py + ph] : [px + pw - 20, py];
    if (build.board) {
      const ex = bx + bw - 3, ey = by + bh * 0.42;
      cable(`M${sx} ${sy}C${sx} ${(sy + ey) / 2} ${ex + 44} ${ey + (front ? -30 : 40)} ${ex + 6} ${ey}`, ['psu', 'board'],
        s('rect', { class: 'plug', x: ex - 4, y: ey - 14, width: 9, height: 28, rx: 2 }));
      const [cx2, cy2] = [bx + 26, by + 5];
      cable(front ? `M${px} ${py + 24}C${cx2 + 120} ${py + 10} ${cx2 + 30} ${cy2 - 18} ${cx2} ${cy2}`
        : `M${x0 + 10} ${by - 2}C${x0 + 20} ${by - 14} ${cx2 - 10} ${cy2 - 12} ${cx2} ${cy2}`, ['psu', 'board'],
      s('rect', { class: 'plug', x: cx2 - 8, y: cy2 - 3, width: 16, height: 7, rx: 2 }));
    }
    if (gpu) {
      const ex = gx + gl - 34, ey = slotY + 9;
      cable(front ? `M${sx + 30} ${sy}C${sx + 30} ${ey - 40} ${ex + 20} ${ey - 30} ${ex} ${ey}`
        : `M${px + pw - 8} ${py}C${gx + gl + 34} ${py - 16} ${gx + gl + 34} ${ey - 26} ${ex} ${ey}`, ['psu', 'gpu'],
      s('rect', { class: 'plug', x: ex - 9, y: ey - 4, width: 18, height: 7, rx: 2 }));
    }
    out.push(s('g', { class: 'cables', 'aria-hidden': true }, cables));
  }

  // ---- power supply ----
  part('psu', 'Power supply', px, py, pw, ph, {
    size: 14, sub: psu && `${psu.specs.watts} W`,
    extra: [rotor(px + pw / 2, py + ph / 2, ph / 2 - 10), s('circle', { class: 'ring', cx: px + pw / 2, cy: py + ph / 2, r: ph / 2 - 9 })],
  });

  // ---- air flowing in at the front and out at the back and top ----
  if (build.case && live) {
    const air = [];
    for (let k = 0; k < 3; k++) {
      const sy = y0 + 70 + k * ((c.h - 190) / 2);
      air.push(s('path', { style: `--k:${k}`, d: `M${x0 + c.l - 46} ${sy}C${x0 + c.l * 0.6} ${sy - 18} ${x0 + c.l * 0.35} ${y0 + 92 + k * 16} ${x0 + 14} ${y0 + 78 + k * 18}` }));
    }
    if (c.top) air.push(s('path', { style: '--k:3', d: `M${x0 + c.l * 0.62} ${y0 + c.h * 0.45}C${x0 + c.l * 0.6} ${y0 + 120} ${x0 + c.l * 0.5} ${y0 + 60} ${x0 + c.l * 0.5} ${y0 + 12}` }));
    out.push(s('g', { class: 'air', 'clip-path': 'url(#caseinside)', 'aria-hidden': true }, air));
  }

  // ---- light sweep the moment the PC powers on ----
  if (booting && build.case) {
    defs.append(s('linearGradient', { id: 'sweepfill' },
      s('stop', { offset: 0, 'stop-color': '#ffd21f', 'stop-opacity': 0 }),
      s('stop', { offset: 0.5, 'stop-color': '#fff6c2', 'stop-opacity': 0.55 }),
      s('stop', { offset: 1, 'stop-color': '#ffd21f', 'stop-opacity': 0 })));
    out.push(s('g', { 'clip-path': 'url(#caseinside)', 'aria-hidden': true },
      s('rect', { class: 'sweep', x: x0 - 140, y: y0, width: 140, height: c.h, fill: 'url(#sweepfill)', style: `--dist:${c.l + 160}px;--d:${settled + 200}ms` })));
  }

  // ---- power light on the front of the case ----
  if (build.case) out.push(s('circle', { class: 'led', cx: x0 + c.l - 18, cy: y0 + 18, r: 4.5, 'aria-hidden': true }));

  // ---- case label (also the button that opens the case list) ----
  const label = build.case ? `${build.case.name}: ${c.l} x ${c.h} mm` : '+ Case';
  out.push(s('g', {
    class: `caselabel ${build.case ? 'on' : 'empty'} ${entering.includes('case') ? 'enter' : ''}`, role: 'button', tabindex: 0, 'data-slot': 'case',
    'aria-label': build.case ? `Case: ${build.case.name}. Change it` : 'Choose a case',
    onclick: () => onPick('case'), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick('case'); } },
  },
    s('rect', { x: VIEW / 2 - 130, y: VIEW - 25, width: 260, height: 25, rx: 6 }),
    s('text', { x: VIEW / 2, y: VIEW - 7, 'font-size': 15, 'text-anchor': 'middle' }, label)));

  svg.setAttribute('viewBox', `0 0 ${VIEW} ${VIEW}`);
  svg.replaceChildren(defs, ...out.filter(Boolean));
  before = now;
  wasLive = live;
}
