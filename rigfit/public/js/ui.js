// Small helpers shared by all pages.

// Create an element. Text is always added as text, never as HTML, so store titles are safe.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  apply(el, props);
  el.append(...children.flat(2).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}
export function s(tag, props = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  apply(el, props);
  el.append(...children.flat(2).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}
function apply(el, props) {
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
}
export const $ = (selector) => document.querySelector(selector);

export async function api(path, method = 'GET', body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('Cannot reach the RigFit server. Check that it is still running.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

let config;
export const getConfig = async () => (config ??= await api('/config'));
export async function moneyFor(marketCode) {
  const m = (await getConfig()).markets.find((x) => x.code === marketCode);
  const f = new Intl.NumberFormat(m.locale, { style: 'currency', currency: m.currency, maximumFractionDigits: 0 });
  return (n) => f.format(n);
}

export function ago(iso) {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 48 * 60) return `${Math.round(min / 60)} h ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
export const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

let toastTimer;
export function toast(message) {
  let box = $('#toast');
  if (!box) document.body.append(box = h('div', { id: 'toast', role: 'status' }));
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 4000);
}

// What this browser has open (build, country) lives in the database's clients table
export const getMe = () => api('/me').catch(() => ({ market: null, build: null }));
export const setMe = (patch) => api('/me', 'PUT', patch).catch(() => {});

// Animates a number from its last value to a new one
const shown = new WeakMap();
export function countUp(el, to, format = String, ms = 550) {
  const from = shown.get(el) ?? to;
  shown.set(el, to);
  cancelAnimationFrame(el._raf);
  if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = format(to); return; }
  const start = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - start) / ms), ease = 1 - (1 - k) ** 3;
    el.textContent = format(Math.round(from + (to - from) * ease));
    if (k < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}
