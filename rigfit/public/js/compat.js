// Compatibility rules. The browser runs this file for instant feedback and the
// server runs the same file again before it saves a quotation.

export const SLOTS = [
  { id: 'cpu', category: 'cpu', name: 'Processor', required: true },
  { id: 'board', category: 'board', name: 'Motherboard', required: true },
  { id: 'cooler', category: 'cooler', name: 'CPU cooler', required: false },
  { id: 'ram', category: 'ram', name: 'Memory', required: true },
  { id: 'gpu', category: 'gpu', name: 'Graphics card', required: false },
  { id: 'storage', category: 'storage', name: 'Storage', required: true },
  { id: 'storage2', category: 'storage', name: 'Second drive', required: false },
  { id: 'psu', category: 'psu', name: 'Power supply', required: true },
  { id: 'case', category: 'case', name: 'Case', required: true },
];

export const slotName = (id) => SLOTS.find((s) => s.id === id)?.name ?? id;

// Estimated peak draw: CPU + graphics card + about 50 W for board, memory and fans
export function powerDraw(b) {
  if (!b.cpu && !b.gpu) return 0;
  return (b.cpu?.specs.power ?? 0) + (b.gpu?.specs.power ?? 0) + 50
    + (b.storage ? 7 : 0) + (b.storage2 ? 7 : 0);
}

export function recommendedPsu(b) {
  const draw = powerDraw(b);
  if (!draw) return 0;
  return Math.max(Math.ceil((draw * 1.4) / 50) * 50, b.gpu?.specs.psu ?? 0);
}

// Where a radiator goes in a case: top first, then front, then side
export function radiatorSpot(cooler, pcCase) {
  if (cooler?.specs.type !== 'liquid' || !pcCase) return null;
  return ['top', 'front', 'side'].find((p) => pcCase.specs[p] >= cooler.specs.radiator) ?? null;
}

/**
 * build = { cpu: part, board: part, ram: part, ramQty: 1, ... } (missing slots are undefined)
 * returns { checks, errors, warnings, missing, draw, psuTarget }
 */
export function checkBuild(build) {
  const { cpu, board, cooler, ram, gpu, storage, storage2, psu } = build;
  const pcCase = build.case;
  const qty = build.ramQty || 1;
  const checks = [];
  const add = (level, title, detail, slots) => checks.push({ level, title, detail, slots });
  const test = (ok, good, bad, slots, level = 'error') =>
    ok ? add('ok', good[0], good[1], slots) : add(level, bad[0], bad[1], slots);

  if (cpu && board) {
    const c = cpu.specs, m = board.specs;
    test(c.socket === m.socket,
      ['Processor fits the motherboard', `Both use the ${c.socket} socket.`],
      ['Processor does not fit the motherboard', `${cpu.name} needs ${c.socket}, but ${board.name} has ${m.socket}.`],
      ['cpu', 'board']);
    if (c.socket === m.socket && m.oldBios && /Ryzen \d 9\d{3}/.test(cpu.name)) {
      add('warn', 'Board may need a BIOS update', `Older stock of ${board.name} will not start a Ryzen 9000 chip until its BIOS is updated. Ask the store to update it.`, ['cpu', 'board']);
    }
  }

  if (ram && board) {
    const r = ram.specs, m = board.specs;
    const sticks = r.sticks * qty, total = sticks * r.stickGb;
    if (r.mem !== m.mem) {
      add('error', 'Memory does not fit the motherboard', `${board.name} takes ${m.mem}, but the memory you picked is ${r.mem}.`, ['ram', 'board']);
    } else if (sticks > m.slots) {
      add('error', 'Not enough memory slots', `You have ${sticks} sticks and the board has ${m.slots} slots.`, ['ram', 'board']);
    } else if (total > m.maxGb) {
      add('error', 'Too much memory for the board', `${total} GB is above the board's ${m.maxGb} GB limit.`, ['ram', 'board']);
    } else {
      add('ok', 'Memory fits the motherboard', `${total} GB of ${r.mem} in ${sticks} of ${m.slots} slots.`, ['ram', 'board']);
      if (sticks === 1) add('warn', 'Only one stick of memory', 'Two matching sticks run in dual channel, which is noticeably faster in games.', ['ram']);
    }
  }
  if (ram && cpu && !board && !cpu.specs.mem.includes(ram.specs.mem)) {
    add('error', 'Memory does not suit the processor', `${cpu.name} works with ${cpu.specs.mem.join(' or ')}, not ${ram.specs.mem}.`, ['ram', 'cpu']);
  }

  if (cpu && cooler) {
    const c = cooler.specs;
    if (!c.sockets.includes(cpu.specs.socket)) {
      add('error', 'Cooler does not mount on this socket', `${cooler.name} supports ${c.sockets.join(', ')}, not ${cpu.specs.socket}.`, ['cooler', 'cpu']);
    } else {
      test(c.watts >= cpu.specs.power,
        ['Cooler can handle the processor', `Rated for ${c.watts} W; the processor peaks at ${cpu.specs.power} W.`],
        ['Cooler is weak for this processor', `Rated for ${c.watts} W, but the processor can pull ${cpu.specs.power} W. It will run hot and slow down.`],
        ['cooler', 'cpu'], 'warn');
    }
  } else if (cpu && !cpu.specs.box) {
    add('error', 'Processor needs a cooler', `${cpu.name} has no cooler in the box. Add one.`, ['cooler', 'cpu']);
  } else if (cpu) {
    add('ok', 'Cooler included', `${cpu.name} normally comes with its own cooler.`, ['cooler', 'cpu']);
  }

  if (cpu && !gpu) {
    test(cpu.specs.igpu,
      ['Display output available', `${cpu.name} has built-in graphics, so a graphics card is optional.`],
      ['Nothing to show a picture', `${cpu.name} has no built-in graphics. Add a graphics card.`],
      ['gpu', 'cpu']);
  }

  if (board && pcCase) {
    test(pcCase.specs.forms.includes(board.specs.form),
      ['Motherboard fits the case', `${board.specs.form} board, and ${pcCase.name} takes ${pcCase.specs.forms.join(', ')}.`],
      ['Motherboard is too big for the case', `${board.name} is ${board.specs.form}. ${pcCase.name} takes only ${pcCase.specs.forms.join(', ')}.`],
      ['board', 'case']);
  }

  const spot = radiatorSpot(cooler, pcCase);
  if (gpu && pcCase) {
    const room = pcCase.specs.gpu - gpu.specs.length;
    test(room >= 0,
      ['Graphics card fits the case', `${gpu.specs.length} mm card, ${pcCase.specs.gpu} mm of space (${room} mm spare).`],
      ['Graphics card is too long for the case', `The card is ${gpu.specs.length} mm and the case has room for ${pcCase.specs.gpu} mm.`],
      ['gpu', 'case']);
    if (room >= 0 && room < 30 && spot === 'front') {
      add('warn', 'Tight behind the front radiator', `A front radiator takes about 30 mm and only ${room} mm is spare behind the card.`, ['gpu', 'cooler', 'case']);
    }
  }

  if (cooler && pcCase) {
    if (cooler.specs.type === 'air') {
      test(cooler.specs.height <= pcCase.specs.cooler,
        ['Cooler fits under the side panel', `${cooler.specs.height} mm tall, limit ${pcCase.specs.cooler} mm.`],
        ['Cooler is too tall for the case', `${cooler.specs.height} mm tall, but the side panel allows ${pcCase.specs.cooler} mm.`],
        ['cooler', 'case']);
    } else {
      test(!!spot,
        ['Radiator fits the case', `${cooler.specs.radiator} mm radiator mounts at the ${spot}.`],
        ['Radiator does not fit the case', `${pcCase.name} has no place for a ${cooler.specs.radiator} mm radiator.`],
        ['cooler', 'case']);
    }
  }

  if (psu && pcCase) {
    if (!pcCase.specs.psuForms.includes(psu.specs.form) && !(psu.specs.form === 'SFX' && pcCase.specs.psuForms.includes('ATX'))) {
      add('error', 'Power supply is the wrong shape', `${pcCase.name} takes ${pcCase.specs.psuForms.join(' or ')} supplies. ${psu.name} is ${psu.specs.form}.`, ['psu', 'case']);
    } else if (psu.specs.length > pcCase.specs.psu) {
      add('error', 'Power supply is too long', `${psu.specs.length} mm long, limit ${pcCase.specs.psu} mm.`, ['psu', 'case']);
    } else if (!pcCase.specs.psuForms.includes(psu.specs.form)) {
      add('warn', 'Power supply needs a bracket', `An SFX supply needs an ATX adapter bracket in ${pcCase.name}.`, ['psu', 'case']);
    } else {
      add('ok', 'Power supply fits the case', `${psu.specs.form}, ${psu.specs.length} mm long.`, ['psu', 'case']);
    }
  }

  const draw = powerDraw(build), psuTarget = recommendedPsu(build);
  if (psu && draw > 50) {
    if (psu.specs.watts < draw * 1.1) {
      add('error', 'Power supply is too small', `The parts can pull about ${draw} W and this supply gives ${psu.specs.watts} W. Get ${psuTarget} W or more.`, ['psu']);
    } else if (psu.specs.watts < psuTarget) {
      add('warn', 'Power supply is on the small side', `It should run, but ${psuTarget} W is recommended for these parts.`, ['psu']);
    } else {
      add('ok', 'Enough power', `About ${draw} W at full load from a ${psu.specs.watts} W supply.`, ['psu']);
    }
  }
  if (psu && gpu && gpu.specs.plug === '12V-2x6' && !psu.specs.plug12v) {
    add('warn', 'Graphics card needs an adapter', `${psu.name} has no 12V-2x6 cable. Use the adapter from the card's box.`, ['psu', 'gpu']);
  }

  const drives = [storage, storage2].filter(Boolean);
  if (board && drives.length) {
    const m2 = drives.filter((d) => d.specs.bus === 'M.2').length;
    const sata = drives.length - m2;
    test(m2 <= board.specs.m2 && sata <= board.specs.sata,
      ['Drives can be connected', `Uses ${m2} of ${board.specs.m2} M.2 slots and ${sata} of ${board.specs.sata} SATA ports.`],
      ['Not enough M.2 slots', `You have ${m2} M.2 drives and the board has ${board.specs.m2} slot. Make the second drive a SATA one.`],
      ['storage', 'storage2', 'board']);
  }

  const missing = SLOTS.filter((s) => s.required && !build[s.id]).map((s) => s.id);
  return {
    checks,
    errors: checks.filter((c) => c.level === 'error'),
    warnings: checks.filter((c) => c.level === 'warn'),
    missing, draw, psuTarget,
  };
}

// Would this part clash with what is already in the build?
export function fitOf(build, slot, part) {
  const result = checkBuild({ ...build, [slot]: part });
  const about = (c) => c.slots.includes(slot);
  // "needs a cooler" / "needs a graphics card" are about missing parts, not about this one
  const clash = result.errors.filter(about).filter((c) => c.slots.every((s) => s === slot || build[s] || s === 'storage2'));
  return { error: clash[0] ?? null, warning: result.warnings.find(about) ?? null };
}
