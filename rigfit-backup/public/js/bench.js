// Draws the PC on the work mat. One SVG unit is one millimetre, so parts are to scale.
import { s } from './ui.js';
import { radiatorSpot } from './compat.js';

const VIEW = 560;
const BOARDS = { ATX: [244, 305], 'Micro-ATX': [244, 244], 'Mini-ITX': [170, 170] };
const GHOST_CASE = { l: 450, h: 466, layout: 'standard', gpu: 360, top: 240 };

export function drawBench(svg, build, result, onPick) {
  const bad = new Set(result.errors.flatMap((e) => e.slots));
  const c = build.case?.specs ?? GHOST_CASE;
  const x0 = (VIEW - c.l) / 2, y0 = VIEW - 34 - c.h;
  const front = c.layout === 'front-psu';
  const out = [];

  // A clickable part: solid when chosen, dashed outline when still empty
  const part = (slot, label, x, y, w, ht, { extra = [], at, size = 15, turn = false, sub } = {}) => {
    const chosen = build[slot];
    const [tx, ty] = at ?? [x + w / 2, y + ht / 2];
    const open = () => onPick(slot);
    out.push(s('g', {
      class: `part ${slot.replace('2', '')} ${chosen ? 'on' : 'empty'} ${chosen && bad.has(slot) ? 'bad' : ''}`,
      role: 'button', tabindex: 0, 'data-slot': slot,
      'aria-label': chosen ? `${label}: ${chosen.brand} ${chosen.name}. Change it` : `Choose ${label.toLowerCase()}`,
      onclick: open, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } },
    },
      s('rect', { class: 'body', x, y, width: w, height: ht, rx: 4 }),
      chosen ? extra : [],
      s('text', { x: tx, y: ty + size * 0.35, 'font-size': size, 'text-anchor': 'middle', transform: turn ? `rotate(-90 ${tx} ${ty})` : null },
        chosen ? (sub ?? label) : `+ ${label}`)));
  };

  // ---- mat grid, 50 mm squares ----
  const grid = s('g', { class: 'grid', 'aria-hidden': true });
  for (let i = 50; i < VIEW; i += 50) {
    grid.append(s('line', { x1: i, y1: 0, x2: i, y2: VIEW }), s('line', { x1: 0, y1: i, x2: VIEW, y2: i }));
  }
  out.push(grid);

  // ---- case ----
  out.push(s('g', { class: `shell ${build.case ? 'on' : ''} ${bad.has('case') && build.case ? 'bad' : ''}` },
    s('rect', { class: 'feet', x: x0 + 30, y: y0 + c.h, width: 50, height: 9 }),
    s('rect', { class: 'feet', x: x0 + c.l - 80, y: y0 + c.h, width: 50, height: 9 }),
    s('rect', { class: 'wall', x: x0, y: y0, width: c.l, height: c.h, rx: 7 }),
    s('rect', { class: 'inside', x: x0 + 9, y: y0 + 9, width: c.l - 18, height: c.h - 18, rx: 3 })));

  // ---- front fans, where a front radiator would go ----
  if (build.case && c.front && radiatorSpot(build.cooler, build.case) !== 'front') {
    for (let i = 0; i < Math.floor(c.front / 120); i++) {
      out.push(s('rect', { class: 'casefan', x: x0 + c.l - 38, y: y0 + 24 + i * 126, width: 25, height: 120, rx: 3 }));
    }
  }

  // ---- motherboard ----
  const [bw, bh] = BOARDS[build.board?.specs.form ?? (front ? (c.h < 300 ? 'Mini-ITX' : 'Micro-ATX') : 'ATX')];
  const bx = x0 + 18, by = y0 + (front ? 16 : c.top ? 54 : 24);
  const itx = bw === 170;
  const cpuX = bx + (itx ? 80 : 104), cpuY = by + 84;
  const slotY = by + (itx ? 158 : 172);
  part('board', 'Motherboard', bx, by, bw, bh, {
    at: build.board ? [bx + bw / 2, by + bh - (bh > 244 ? 30 : 13)] : [bx + bw / 2, by + bh - 20],
    size: 14, sub: build.board && (itx ? ' ' : build.board.name),
    extra: [
      s('rect', { class: 'metal', x: bx - 6, y: by + 10, width: 24, height: itx ? 120 : 138, rx: 2 }),
      s('rect', { class: 'metal', x: bx + 34, y: by + 8, width: itx ? 84 : 118, height: 18, rx: 2 }),
      s('rect', { class: 'slotline', x: bx + 40, y: slotY + 4, width: 90, height: 7 }),
    ],
  });

  // ---- memory: one bar per slot, filled for each stick ----
  const slots = build.board?.specs.slots ?? 2;
  const sticks = build.ram ? build.ram.specs.sticks * (build.ramQty || 1) : 0;
  const rx = bx + (itx ? 134 : 178), step = slots > 2 ? 14 : 16;
  const order = slots > 2 ? [1, 3, 0, 2] : [1, 0];      // fill order used on real boards
  const bars = [];
  for (let i = 0; i < slots; i++) {
    bars.push(s('rect', { class: order.indexOf(i) < sticks ? 'stick' : 'hole', x: rx + i * step, y: by + 18, width: 9, height: 133, rx: 1.5 }));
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
          ? s('rect', { class: 'fan', x: rad.x + 28, y: rad.y + 14 + i * 122, width: 20, height: 112, rx: 3 })
          : s('rect', { class: 'fan', x: rad.x + 14 + i * 122, y: rad.y + rad.h - 18, width: 112, height: 14, rx: 3 }));
      }
      const hose = where === 'front'
        ? `M${cpuX + 26} ${cpuY - 8}C${cpuX + 120} ${cpuY - 60} ${rad.x - 60} ${rad.y + 60} ${rad.x} ${rad.y + 50}`
        : `M${cpuX + 26} ${cpuY - 8}C${cpuX + 90} ${cpuY - 20} ${cpuX + 70} ${rad.y + 60} ${rad.x + rad.w - 40} ${rad.y + rad.h}`;
      part('cooler', 'CPU cooler', rad.x, rad.y, rad.w, rad.h, {
        size: 13, turn: where === 'front', at: where === 'front' ? [rad.x + 14, rad.y + rad.h / 2] : [rad.x + rad.w / 2, rad.y + (where === 'side' ? 50 : 11)],
        sub: `${cooler.specs.radiator} mm radiator`,
        extra: [...fans, s('path', { class: 'hose', d: hose }), s('circle', { class: 'pump', cx: cpuX, cy: cpuY, r: 34 })],
      });
    } else {
      const fins = [];
      for (let x = cx + 28; x < cx + d - 6; x += 7) fins.push(s('line', { class: 'fin', x1: x, y1: cy + 5, x2: x, y2: cy + w - 5 }));
      part('cooler', 'CPU cooler', cx, cy, d, w, {
        extra: [...fins,
          // low-profile coolers have the fan on top, not at the side
          ...(cooler.specs.height > 60 ? [s('rect', { class: 'fan', x: cx + d - 2, y: cy + 3, width: 24, height: w - 6, rx: 3 })] : []),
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
    else part(slot, 'Storage', bx + (itx ? 34 : 60) + (i && !itx ? 0 : 0), by + (itx ? 143 : 151) + (i ? (itx ? -14 : 84) : 0), 80, itx ? 13 : 18, { size: itx ? 11 : 12, sub: 'M.2 drive' });
  });

  // ---- graphics card with the case's length limit ----
  const gpu = build.gpu, gx = bx - 8;
  const gl = gpu?.specs.length ?? 240, gt = gpu?.specs.thick ?? 42;
  part('gpu', 'Graphics card', gx, slotY + 9, gl, gt, {
    sub: gpu && `${gpu.specs.chip}, ${gpu.specs.length} mm`,
    extra: [
      s('rect', { class: 'metal', x: gx - 3, y: slotY + 3, width: 7, height: gt + 10, rx: 1 }),
      s('rect', { class: 'edge', x: gx + 8, y: slotY + 9, width: gl - 12, height: 6 }),
    ],
  });
  if (build.case) {
    const lx = gx + c.gpu;
    out.push(s('g', { class: 'limit', 'aria-hidden': true },
      s('line', { x1: lx, y1: slotY - 14, x2: lx, y2: slotY + gt + 42 }),
      s('text', { x: lx - 6, y: slotY + gt + 24, 'font-size': 13, 'text-anchor': 'end' }, 'card limit'),
      s('text', { x: lx - 6, y: slotY + gt + 39, 'font-size': 13, 'text-anchor': 'end' }, `${c.gpu} mm`)));
  }

  // ---- power supply ----
  const sfx = build.psu?.specs.form === 'SFX' || (!build.psu && c.h < 300);
  const pw = sfx ? 100 : (build.psu?.specs.length ?? 140), ph = sfx ? 63 : 86;
  const px = front ? x0 + c.l - pw - 20 : x0 + 14, py = front ? y0 + 18 : y0 + c.h - ph - 14;
  part('psu', 'Power supply', px, py, pw, ph, {
    size: 14, sub: build.psu && `${build.psu.specs.watts} W`,
    extra: [s('circle', { class: 'ring', cx: px + pw / 2, cy: py + ph / 2, r: ph / 2 - 9 }), s('circle', { class: 'ring', cx: px + pw / 2, cy: py + ph / 2, r: ph / 2 - 19 })],
  });

  // ---- case label (also the button that opens the case list) ----
  const label = build.case ? `${build.case.name}: ${c.l} x ${c.h} mm` : '+ Case';
  out.push(s('g', {
    class: `caselabel ${build.case ? 'on' : 'empty'}`, role: 'button', tabindex: 0, 'data-slot': 'case',
    'aria-label': build.case ? `Case: ${build.case.name}. Change it` : 'Choose a case',
    onclick: () => onPick('case'), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick('case'); } },
  },
    s('rect', { x: VIEW / 2 - 130, y: VIEW - 25, width: 260, height: 25, rx: 4 }),
    s('text', { x: VIEW / 2, y: VIEW - 7, 'font-size': 15, 'text-anchor': 'middle' }, label)));

  svg.setAttribute('viewBox', `0 0 ${VIEW} ${VIEW}`);
  svg.replaceChildren(...out);
}
