// ../config/i18n.config.js
const module1 = (() => {

const DEFAULT_LOCALE = 'en';

const SUPPORTED_LOCALES = ['en', 'fr'];

const INTL_LOCALE = {
  en: 'en-US',
  fr: 'fr-FR',
};

const OG_LOCALE = {
  en: 'en_US',
  fr: 'fr_FR',
};

const STORAGE_KEY = 'klippin.locale';

const QUERY_PARAM = 'lang';

const DICT_PATH = 'i18n/{locale}.json';

const FETCH_TIMEOUT_MS = 4000;

const ALLOWED_INLINE_TAGS = ['span', 'br', 'strong', 'em', 'b', 'i'];

const ALLOWED_INLINE_CLASSES = ['t-grad', 't-grad-metric', 'u-nowrap'];
return { DEFAULT_LOCALE, SUPPORTED_LOCALES, INTL_LOCALE, OG_LOCALE, STORAGE_KEY, QUERY_PARAM, DICT_PATH, FETCH_TIMEOUT_MS, ALLOWED_INLINE_TAGS, ALLOWED_INLINE_CLASSES };
})();

// ../core/dom.js
const module2 = (() => {

const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function on(target, type, handler, options) {
  target.addEventListener(type, handler, options);
  return () => target.removeEventListener(type, handler, options);
}

function debounce(fn, wait) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

function rafThrottle(fn) {
  let queued = false;
  return (...args) => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      fn(...args);
    });
  };
}

const prefersReducedMotion = () =>
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const supportsHover = () =>
  globalThis.matchMedia?.('(hover: hover)').matches ?? false;

const queryParam = (name) =>
  new URLSearchParams(globalThis.location?.search ?? '').get(name);

const storage = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); return true; } catch { return false; }
  },
};

const scrollbarWidth = () =>
  globalThis.innerWidth - document.documentElement.clientWidth;
return { $, $$, on, debounce, rafThrottle, prefersReducedMotion, supportsHover, queryParam, storage, scrollbarWidth };
})();

// ../core/format.js
const module3 = (() => {

const { INTL_LOCALE, DEFAULT_LOCALE } = module1;

const numberCache = new Map();
const dateCache = new Map();

const tag = (locale) => INTL_LOCALE[locale] ?? INTL_LOCALE[DEFAULT_LOCALE];

function numberFormatter(locale, options = {}) {
  const key = locale + JSON.stringify(options);
  let f = numberCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(tag(locale), options);
    numberCache.set(key, f);
  }
  return f;
}

const formatInteger = (value, locale) =>
  numberFormatter(locale, { maximumFractionDigits: 0 }).format(value);

const formatDecimal = (value, locale, digits = 1) =>
  numberFormatter(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);

const SUFFIX = {
  en: { billion: 'B', million: 'M', thousand: 'K' },
  fr: { billion: ' Md', million: ' M', thousand: 'K' },
};

function formatCompact(value, locale, { digits = 1 } = {}) {
  const s = SUFFIX[locale] ?? SUFFIX.en;
  const pick = (divisor, unit) => {
    const n = value / divisor;
    const isWhole = Math.abs(n % 1) < 0.05;
    const num = isWhole
      ? formatInteger(Math.round(n), locale)
      : formatDecimal(n, locale, digits);
    return `${num}${unit}`;
  };

  const abs = Math.abs(value);
  if (abs >= 1e9) return pick(1e9, s.billion);
  if (abs >= 1e6) return pick(1e6, s.million);
  if (abs >= 1e3) return pick(1e3, s.thousand);
  return formatInteger(value, locale);
}

const formatPercent = (value, locale) =>
  numberFormatter(locale, {
    style: 'percent',
    minimumFractionDigits: Number.isInteger(value) ? 0 : 1,
    maximumFractionDigits: 1,
  }).format(value / 100);

function formatDate(isoString, locale, options = { dateStyle: 'long' }) {
  if (!isoString) return '';
  const key = locale + JSON.stringify(options);
  let f = dateCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(tag(locale), options);
    dateCache.set(key, f);
  }
  return f.format(new Date(isoString));
}

function clearFormatCache() {
  numberCache.clear();
  dateCache.clear();
}
return { formatInteger, formatDecimal, formatCompact, formatPercent, formatDate, clearFormatCache };
})();

// ../core/i18n.js
const module4 = (() => {

const {
  DEFAULT_LOCALE, SUPPORTED_LOCALES, STORAGE_KEY, QUERY_PARAM,
  DICT_PATH, FETCH_TIMEOUT_MS, OG_LOCALE,
  ALLOWED_INLINE_TAGS, ALLOWED_INLINE_CLASSES,
} = module1;
const { $$, storage, queryParam } = module2;
const { clearFormatCache } = module3;

const dictionaries = new Map();

let currentLocale = DEFAULT_LOCALE;

const listeners = new Set();

const isSupported = (l) => SUPPORTED_LOCALES.includes(l);

function resolveInitialLocale() {
  const fromQuery = queryParam(QUERY_PARAM);
  if (fromQuery && isSupported(fromQuery)) return fromQuery;

  const stored = storage.get(STORAGE_KEY);
  if (stored && isSupported(stored)) return stored;

  return DEFAULT_LOCALE;
}

const getLocale = () => currentLocale;

async function loadDictionary(locale) {
  if (dictionaries.has(locale)) return dictionaries.get(locale);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(DICT_PATH.replace('{locale}', locale), {
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    const dict = await res.json();
    dictionaries.set(locale, dict);
    return dict;
  } catch (err) {
    console.warn(`[i18n] could not load "${locale}":`, err.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function t(key, locale = currentLocale) {
  return dictionaries.get(locale)?.[key];
}

function buildInlineFragment(markup) {
  const inert = document.implementation.createHTMLDocument('');
  const host = inert.createElement('div');
  host.innerHTML = markup;

  const fragment = document.createDocumentFragment();

  const convert = (source, target) => {
    for (const node of Array.from(source.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        target.appendChild(document.createTextNode(node.nodeValue));
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;

      const tag = node.tagName.toLowerCase();
      if (!ALLOWED_INLINE_TAGS.includes(tag)) {
        convert(node, target);
        continue;
      }

      const el = document.createElement(tag);
      const classes = (node.getAttribute('class') ?? '')
        .split(/\s+/)
        .filter((c) => ALLOWED_INLINE_CLASSES.includes(c));
      if (classes.length) el.className = classes.join(' ');

      convert(node, el);
      target.appendChild(el);
    }
  };

  convert(host, fragment);
  return fragment;
}

function applyText(root) {
  for (const el of $$('[data-i18n]', root)) {
    const value = t(el.dataset.i18n);
    if (value !== undefined) el.textContent = value;
  }
}

function applyHtml(root) {
  for (const el of $$('[data-i18n-html]', root)) {
    const value = t(el.dataset.i18nHtml);
    if (value === undefined) continue;
    el.replaceChildren(buildInlineFragment(value));
  }
}

function applyAttributes(root) {
  for (const el of $$('[data-i18n-attr]', root)) {
    for (const pair of el.dataset.i18nAttr.split(',')) {
      const [attr, key] = pair.split(':').map((s) => s.trim());
      if (!attr || !key) continue;
      const value = t(key);
      if (value !== undefined) el.setAttribute(attr, value);
    }
  }
}

function applyDocumentMeta(locale) {
  const title = t('meta.title');
  const description = t('meta.description');

  if (title) {
    document.title = title;
    setMeta('property', 'og:title', title);
    setMeta('name', 'twitter:title', title);
  }
  if (description) {
    setMeta('name', 'description', description);
    setMeta('property', 'og:description', description);
    setMeta('name', 'twitter:description', description);
  }
  setMeta('property', 'og:locale', OG_LOCALE[locale] ?? OG_LOCALE[DEFAULT_LOCALE]);

  document.documentElement.lang = locale;
}

function setMeta(attrName, attrValue, content) {
  let tag = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attrName, attrValue);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function translate(root = document) {
  if (!dictionaries.has(currentLocale)) return;
  applyText(root);
  applyHtml(root);
  applyAttributes(root);
}

function onLocaleChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

async function setLocale(locale, { persist = true } = {}) {
  if (!isSupported(locale)) return false;

  const dict = await loadDictionary(locale);

  if (!dict && locale !== DEFAULT_LOCALE) return false;

  currentLocale = locale;
  clearFormatCache();

  if (dictionaries.has(locale)) {
    translate(document);
    applyDocumentMeta(locale);
  } else {
    document.documentElement.lang = locale;
  }

  if (persist) storage.set(STORAGE_KEY, locale);

  document.documentElement.dataset.locale = locale;
  for (const fn of listeners) fn(locale);
  return true;
}

async function initI18n() {
  const locale = resolveInitialLocale();
  document.documentElement.dataset.locale = DEFAULT_LOCALE;
  await setLocale(locale, { persist: false });
  return currentLocale;
}
return { resolveInitialLocale, getLocale, t, translate, onLocaleChange, setLocale, initI18n };
})();

// ../core/modal.js
const module5 = (() => {

const { $$, on, scrollbarWidth } = module2;

const FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled])',
  'select:not([disabled])', 'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const stack = [];

const topEntry = () => stack.at(-1);

function focusableWithin(el) {
  return $$(FOCUSABLE, el).filter(
    (n) => n.offsetParent !== null || n === document.activeElement,
  );
}

function lockScroll() {
  if (stack.length > 1) return;
  const root = document.documentElement;
  root.style.setProperty('--scrollbar-width', `${scrollbarWidth()}px`);
  root.classList.add('is-scroll-locked');
}

function unlockScroll() {
  if (stack.length > 0) return;
  const root = document.documentElement;
  root.classList.remove('is-scroll-locked');
  root.style.removeProperty('--scrollbar-width');
}

function handleKeydown(event) {
  const entry = topEntry();
  if (!entry) return;

  if (event.key === 'Escape') {
    event.preventDefault();
    closeModal(entry.el);
    return;
  }

  if (event.key !== 'Tab') return;

  const items = focusableWithin(entry.el);
  if (!items.length) {
    event.preventDefault();
    entry.el.focus();
    return;
  }

  const first = items[0];
  const last = items.at(-1);
  const active = document.activeElement;

  if (event.shiftKey && (active === first || !entry.el.contains(active))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !entry.el.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}

on(document, 'keydown', handleKeydown);

function openModal(el, { opener = document.activeElement } = {}) {
  if (!el || stack.some((e) => e.el === el)) return;

  const offClick = on(el, 'mousedown', (event) => {
    if (event.target.matches('[data-modal-overlay]')) closeModal(el);
  });
  const offClose = on(el, 'click', (event) => {
    if (event.target.closest('[data-modal-close]')) closeModal(el);
  });

  stack.push({ el, opener, release: () => { offClick(); offClose(); } });

  el.hidden = false;
  el.setAttribute('aria-hidden', 'false');
  el.dataset.open = 'true';
  lockScroll();

  const target =
    el.querySelector('[data-autofocus]') ?? focusableWithin(el)[0] ?? el;
  requestAnimationFrame(() => target.focus());
}

function closeModal(el) {
  const index = stack.findIndex((e) => e.el === el);
  if (index === -1) return;

  const [entry] = stack.splice(index, 1);
  entry.release();

  el.dataset.open = 'false';
  el.setAttribute('aria-hidden', 'true');
  el.hidden = true;

  unlockScroll();

  if (!stack.length && entry.opener?.isConnected) entry.opener.focus();
  else topEntry()?.el.focus();
}

const isOpen = (el) => stack.some((e) => e.el === el);

function initModalTriggers(root = document) {
  for (const trigger of $$('[data-modal-open]', root)) {
    if (trigger.dataset.modalBound === 'true') continue;
    trigger.dataset.modalBound = 'true';
    on(trigger, 'click', (event) => {
      event.preventDefault();
      const target = document.getElementById(trigger.dataset.modalOpen);
      if (target) openModal(target, { opener: trigger });
    });
  }
}
return { openModal, closeModal, isOpen, initModalTriggers };
})();

// ../core/observe.js
const module6 = (() => {

const { prefersReducedMotion } = module2;

function observe(targets, onEnter, opts = {}) {
  const { once = true, threshold = 0, rootMargin = '0px', onLeave } = opts;
  const list = Array.isArray(targets) ? targets : [targets];
  const elements = list.filter(Boolean);
  if (!elements.length) return () => {};

  if (!('IntersectionObserver' in globalThis)) {
    elements.forEach(onEnter);
    return () => {};
  }

  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        onEnter(entry.target);
        if (once) io.unobserve(entry.target);
      } else if (onLeave) {
        onLeave(entry.target);
      }
    }
  }, { threshold, rootMargin });

  elements.forEach((el) => io.observe(el));
  return () => io.disconnect();
}

function observeMotion(targets, onEnter, staticFallback, opts = {}) {
  const list = Array.isArray(targets) ? targets : [targets];
  if (prefersReducedMotion()) {
    list.filter(Boolean).forEach(staticFallback);
    return () => {};
  }
  return observe(targets, onEnter, opts);
}
return { observe, observeMotion };
})();

// ../config/motion.js
const module7 = (() => {

const REVEAL = {
  threshold: 0.12,
  rootMargin: '0px 0px -40px 0px',
  staggerMs: 90,
};

const COUNTER = {
  durationMs: 1600,
  threshold: 0.5,

  startFraction: 0.72,
};

const LIVE_COUNTER = {

  startValue: 11560436512,
  epoch: '2026-10-01T00:00:00Z',

  perSecond: 18,
  tickMs: 400,
  threshold: 0.2,
};

const MARQUEE = {
  durationSec: 42,
  threshold: 0,
};

const CAROUSEL = {

  speedPxPerSec: 50,

  rampMs: 320,

  nudgeMs: 620,

  threshold: 0.35,
};

const MECH = {

  orbitSec: 40,

  lifetimeFactor: 1.5,

  batchSize: 12,

  spawnDelaySec: 0.05,

  spinRadPerSec: 4,

  spreadRadius: 18,

  dotRadius: 1.5,
  dotGlow: 6,

  pulseSec: 2,
  pulseDepth: 0.1,
  threshold: 0.15,
};

const NETWORK_AXES = {
  intervalMs: 3400,
  threshold: 0.25,
};

const CHART = {
  threshold: 0.35,
  drawMs: 2400,
};

const NAV_STUCK_OFFSET = 12;
return { REVEAL, COUNTER, LIVE_COUNTER, MARQUEE, CAROUSEL, MECH, NETWORK_AXES, CHART, NAV_STUCK_OFFSET };
})();

// ../modules/reveal.js
const module8 = (() => {

const { $$ } = module2;
const { observe } = module6;
const { REVEAL } = module7;

function initReveal() {
  document.documentElement.classList.add('reveal-ready');

  const targets = $$('.reveal');
  if (!targets.length) return;

  observe(targets, (el) => el.classList.add('is-visible'), {
    once: true,
    threshold: REVEAL.threshold,
    rootMargin: REVEAL.rootMargin,
  });
}
return { initReveal };
})();

// ../modules/navigation.js
const module9 = (() => {

const { $, $$, on, rafThrottle } = module2;
const { observe } = module6;
const { NAV_STUCK_OFFSET } = module7;
const { t } = module4;

function initStuck(nav) {
  const sync = rafThrottle(() => {
    nav.classList.toggle('is-stuck', globalThis.scrollY > NAV_STUCK_OFFSET);
  });
  on(globalThis, 'scroll', sync, { passive: true });
  sync();
}

function initScrollOffset(nav) {
  const publish = () => {
    const height = Math.ceil(nav.getBoundingClientRect().height);
    if (height) document.documentElement.style.setProperty('--nav-offset', `${height}px`);
  };

  if ('ResizeObserver' in globalThis) new ResizeObserver(publish).observe(nav);
  else on(globalThis, 'resize', rafThrottle(publish), { passive: true });
  publish();
}

function initScrollSpy() {
  const links = $$('.nav__menu .nav__link');
  if (!links.length) return;

  const byId = new Map();
  for (const link of links) {
    const id = link.getAttribute('href')?.replace('#', '');
    if (id) byId.set(id, link);
  }

  const sections = [...byId.keys()]
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  observe(sections, (el) => {
    for (const link of links) link.removeAttribute('aria-current');
    byId.get(el.id)?.setAttribute('aria-current', 'true');
  }, { once: false, threshold: 0.4 });
}

function initDrawer(nav) {
  const burger = $('#burger', nav);
  const drawer = $('#nav-drawer', nav);
  if (!burger || !drawer) return;

  const setOpen = (open) => {
    drawer.dataset.open = String(open);
    burger.setAttribute('aria-expanded', String(open));
    const key = open ? 'nav.menu.close' : 'nav.menu.open';
    burger.setAttribute('aria-label', t(key) ?? burger.getAttribute('aria-label'));
  };

  const isOpen = () => drawer.dataset.open === 'true';

  on(burger, 'click', () => setOpen(!isOpen()));

  on(drawer, 'click', (event) => {
    if (event.target.closest('a[href^="#"]')) setOpen(false);
  });

  on(document, 'keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) {
      setOpen(false);
      burger.focus();
    }
  });

  on(document, 'click', (event) => {
    if (isOpen() && !nav.contains(event.target)) setOpen(false);
  });

  const mq = globalThis.matchMedia('(min-width: 1001px)');
  mq.addEventListener('change', (e) => { if (e.matches) setOpen(false); });
}

function initNavigation() {
  const nav = $('#nav');
  if (!nav) return;
  initStuck(nav);
  initScrollOffset(nav);
  initScrollSpy();
  initDrawer(nav);
}
return { initNavigation };
})();

// ../modules/lang-switcher.js
const module10 = (() => {

const { $$, on } = module2;
const { setLocale, getLocale, onLocaleChange } = module4;

function paint(locale) {
  for (const group of $$('[data-lang-switcher]')) {
    for (const option of $$('[data-locale]', group)) {
      option.setAttribute('aria-checked', String(option.dataset.locale === locale));
    }
  }
}

function initLangSwitcher() {
  const groups = $$('[data-lang-switcher]');
  if (!groups.length) return;

  for (const group of groups) {
    on(group, 'click', async (event) => {
      const option = event.target.closest('[data-locale]');
      if (!option || option.dataset.locale === getLocale()) return;

      const ok = await setLocale(option.dataset.locale);

      if (!ok) paint(getLocale());
    });

    on(group, 'keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      const options = $$('[data-locale]', group);
      const index = options.indexOf(document.activeElement);
      if (index === -1) return;
      event.preventDefault();
      const delta = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1;
      const next = options[(index + delta + options.length) % options.length];
      next.focus();
      next.click();
    });
  }

  paint(getLocale());
  onLocaleChange(paint);
}
return { initLangSwitcher };
})();

// ../modules/marquee.js
const module11 = (() => {

const { $$, prefersReducedMotion } = module2;
const { observe } = module6;
const { MARQUEE } = module7;

function initMarquee() {
  for (const marquee of $$('[data-marquee]')) {
    const track = marquee.firstElementChild;
    if (!track || track.dataset.cloned === 'true') continue;

    track.style.setProperty('--marquee-duration', `${MARQUEE.durationSec}s`);

    if (prefersReducedMotion()) continue;

    const clone = track.cloneNode(true);
    for (const item of Array.from(clone.children)) {
      item.setAttribute('aria-hidden', 'true');
      item.removeAttribute('data-i18n');
    }
    track.append(...clone.children);
    track.dataset.cloned = 'true';

    observe(marquee, () => { marquee.dataset.paused = 'false'; }, {
      once: false,
      threshold: MARQUEE.threshold,
      onLeave: () => { marquee.dataset.paused = 'true'; },
    });
  }
}
return { initMarquee };
})();

// ../modules/counter.js
const module12 = (() => {

const { $, $$, prefersReducedMotion } = module2;
const { observe } = module6;
const { formatInteger, formatCompact } = module3;
const { getLocale, onLocaleChange } = module4;
const { COUNTER, LIVE_COUNTER } = module7;

const easeOut = (t) => 1 - Math.pow(1 - t, 3);

function render(el, value, locale) {
  const style = el.dataset.countFormat === 'compact'
    ? formatCompact(value, locale)
    : formatInteger(Math.round(value), locale);
  el.textContent = el.dataset.countSuffix === 'none' ? style : `${style}+`;
}

function animate(el) {
  const target = Number(el.dataset.count);
  if (!Number.isFinite(target)) return;

  const from = target * COUNTER.startFraction;
  let started = null;

  function frame(now) {
    started ??= now;
    const p = Math.min((now - started) / COUNTER.durationMs, 1);
    render(el, from + (target - from) * easeOut(p), getLocale());
    if (p < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function initCountUps() {
  const targets = $$('[data-count]');
  if (!targets.length) return;

  const paint = () => {
    const locale = getLocale();
    for (const el of targets) render(el, Number(el.dataset.count), locale);
  };

  if (prefersReducedMotion()) {
    paint();
  } else {
    observe(targets, (el) => animate(el), {
      once: true,
      threshold: COUNTER.threshold,
    });
  }

  onLocaleChange(paint);
}

const LIVE_EPOCH_MS = Date.parse(LIVE_COUNTER.epoch);

function hash01(n) {
  let x = n >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function liveValueAt(nowMs) {
  const { startValue, perSecond, tickMs } = LIVE_COUNTER;
  const tick = Math.floor(Math.max(0, nowMs - LIVE_EPOCH_MS) / tickMs);
  const step = (perSecond * tickMs) / 1000;
  const jitter = hash01(tick) * Math.max(0, step - 1);
  return startValue + Math.floor(tick * step + jitter);
}

function initLiveCounter() {
  const el = $('#live-counter');
  if (!el) return;

  let timer = null;
  let running = false;

  const paint = () => {
    el.textContent = formatInteger(liveValueAt(Date.now()), getLocale());
  };

  function tick() {
    paint();
    const sinceEpoch = Math.max(0, Date.now() - LIVE_EPOCH_MS);
    timer = setTimeout(tick, LIVE_COUNTER.tickMs - (sinceEpoch % LIVE_COUNTER.tickMs));
  }

  paint();
  onLocaleChange(paint);

  if (prefersReducedMotion()) return;

  observe(el, () => {
    if (running) return;
    running = true;
    tick();
  }, {
    once: false,
    threshold: LIVE_COUNTER.threshold,
    onLeave: () => { running = false; clearTimeout(timer); },
  });
}

function initCounters() {
  initCountUps();
  initLiveCounter();
}
return { initCounters };
})();

// ../modules/network-axes.js
const module13 = (() => {

const { $$, on, prefersReducedMotion } = module2;
const { observe } = module6;
const { NETWORK_AXES } = module7;

function initNetworkAxes() {
  const list = document.querySelector('[data-network-axes]');
  if (!list) return;

  const tabs = $$('[role="tab"]', list);
  if (!tabs.length) return;

  let index = 0;
  let timer = null;
  let cycling = false;
  let userTookOver = false;

  function select(next, { focus = false } = {}) {
    index = (next + tabs.length) % tabs.length;
    tabs.forEach((tab, i) => {
      const selected = i === index;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      const panel = document.getElementById(tab.getAttribute('aria-controls'));
      if (panel) panel.hidden = !selected;
    });
    if (focus) tabs[index].focus();

    globalThis.__networkGlobe?.setCategory(tabs[index].dataset.axis);
  }

  function stopCycle() {
    userTookOver = true;
    cycling = false;
    clearInterval(timer);
    timer = null;
  }

  function startCycle() {
    if (cycling || userTookOver || prefersReducedMotion()) return;
    cycling = true;
    timer = setInterval(() => select(index + 1), NETWORK_AXES.intervalMs);
  }

  tabs.forEach((tab, i) => {
    on(tab, 'click', () => { stopCycle(); select(i); });
    on(tab, 'focus', () => { stopCycle(); select(i); });
  });

  on(list, 'keydown', (event) => {
    const map = {
      ArrowUp: index - 1, ArrowLeft: index - 1,
      ArrowDown: index + 1, ArrowRight: index + 1,
      Home: 0, End: tabs.length - 1,
    };
    if (!(event.key in map)) return;
    event.preventDefault();
    stopCycle();
    select(map[event.key], { focus: true });
  });

  on(list, 'pointerenter', stopCycle);

  select(0);
  observe(list, startCycle, {
    once: false,
    threshold: NETWORK_AXES.threshold,
    onLeave: () => { cycling = false; clearInterval(timer); timer = null; },
  });
}
return { initNetworkAxes };
})();

// loop.js
const module14 = (() => {

const { prefersReducedMotion } = module2;

const SLOW_FRAME = 24;

function createLoop(el, draw, { still = 0, onSlow } = {}) {
  const reduced = prefersReducedMotion();
  let time = reduced ? still : 0;
  let last = 0, raf = 0, visible = false, held = false;
  let average = 16, frames = 0;

  function tick(now) {
    raf = requestAnimationFrame(tick);
    const ms = now - last;
    last = now;
    if (onSlow && ms < 200) {
      average += (ms - average) * 0.05;
      if (++frames > 60 && average > SLOW_FRAME) { onSlow(); onSlow = null; }
    }
    const dt = Math.min(ms / 1000, 0.05);
    time += dt;
    draw(time, dt);
  }

  function update() {
    const run = visible && !document.hidden && !reduced && !held;
    if (run && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); },
    { rootMargin: '60px 0px' }).observe(el);
  document.addEventListener('visibilitychange', update);

  return {
    reduced,
    get time() { return time; },

    redraw() { if (!raf) draw(time, 0); },

    seek(t) { held = true; update(); time = t; draw(t, 0); },
  };
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };

function hash(n) {
  let x = Math.imul((n | 0) + 1, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
return { createLoop, clamp01, smooth, hash };
})();

// settings.js
const module15 = (() => {

const ECLIPSE = {
  top: 0.1675,        // top of the planet, share of the hero height
  clear: 30,          // least gap between the planet's edge and the title, px
  radius: 0.6538,     // planet radius, share of the hero height
  rows: 128,          // rows of dots on the planet
  spin: 0.035,        // turn, radians per second
  drift: 0.16,        // how far the light wanders along the rim, radians
  introSec: 2.8,      // the dots gather into the planet
  beatSec: 2.4,       // time between beats
  pattern: [1, 0.08, 0.26, 0.08], // strength of each beat, repeating
  beatSlots: 5,       // beats alive at once
  leave: 0.55,        // how far the dots come loose as the hero scrolls away
  maxPixelRatio: 1.75,
};

const FLOW = {
  orbit: 132,         // ring the clippers sit on
  inner: 80,          // ring around the Klippin mark
  avatar: 24,
  halo: 36,           // circle the dots draw around a clipper
  speed: 54,          // units per second, the same on every belt
  pitch: 36,          // between two rows of content; clips run three times as dense
  clips: 3,           // clips cut from each piece: one for every feed
  empty: 0.36,        // opacity of a slot nothing sits in
  contentDot: 2.5,
  clipDot: 1.75,
  waveSec: 7,         // a bright wave crosses the whole figure this often
  rail: 0.16,         // opacity of the guide lines
  maxPixelRatio: 2,
};

const GLOBE = {
  sparkShare: 0.22,   // share of routes that carry a spark
  sparkDots: 16,
  sparkLength: 0.2,   // of the route
  sparkSize: 5.2,
  spark: 2.6,         // brightness
  waves: 10,          // waves through the dots at once
  waveSec: 1.5,
  waveReach: 0.3,     // radians from the landing place
  waveWidth: 0.075,
  wave: 0.42,         // brightness
  ringSec: 1.6,
  ringSize: 0.055,
  rim: 0.9,           // light behind the edge
  lean: 0.3,          // towards the pointer, radians
  linger: 0.45,       // 0 = steady turn, 0.5 = longest over land, quick past the Pacific
  switchSec: 0.8,     // fade between categories
};

const CASES = {
  seed: null,         // a new roll on every visit; a number keeps one
  blocks: 7,          // mosaic blocks across the picture
  dots: 3,            // dots across one block
  levels: 5,          // sizes a dot can have
  pace: 0.32,         // how fast the hidden picture moves on the card in the middle
  settle: 9,          // how fast a block changes size, higher = harder steps
  // from the darkest block to the lightest
  palettes: [
    ['#1B2F6B', '#2F55B8', '#4F86E8', '#8DBBFF', '#D3E5FF'],
    ['#14306B', '#1F5FC0', '#2F95E8', '#6CC4FF', '#C6EBFF'],
    ['#25306E', '#3F55B4', '#6B83DC', '#A7B8F5', '#DEE4FF'],
    ['#16306F', '#2450B4', '#3C7BE6', '#7FB0FF', '#C4DAFF'],
  ],
};

const CHART = {
  threshold: 0.55,    // share of the graph on screen when it starts
  riseSec: 0.9,       // launch to the end of the budget
  holdSec: 0.18,      // the moment the budget stops
  afterSec: 1.25,     // everything after it
  popSec: 0.35,       // a point, its line and its note
};
return { ECLIPSE, FLOW, GLOBE, CASES, CHART };
})();

// flow.js
const module16 = (() => {

const { $, $$, rafThrottle } = module2;
const { createLoop, clamp01, smooth } = module14;
const { FLOW: S } = module15;

const { PI, cos, sin, hypot, abs, max, min, round, floor, exp } = Math;
const STEP = 2; // px between the points of a path

function createPath(points, softness) {
  const even = [];
  let left = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i], length = hypot(x1 - x0, y1 - y0);
    while (left <= length) {
      const k = length ? left / length : 0;
      even.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k]);
      left += STEP;
    }
    left -= length;
  }
  even.push(points[points.length - 1]);
  let line = even;
  const reach = max(1, round(softness / STEP / 2));
  for (let pass = 0; pass < 2; pass++) {
    const from = line;
    line = from.map((_, i) => {
      const n = min(reach, i, from.length - 1 - i);
      let x = 0, y = 0;
      for (let k = -n; k <= n; k++) { x += from[i + k][0]; y += from[i + k][1]; }
      return [x / (2 * n + 1), y / (2 * n + 1)];
    });
  }
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const length = at[at.length - 1];
  return {
    line, length,
    point(d) {
      const f = clamp01(d / length) * (line.length - 1);
      const i = min(line.length - 2, floor(f)), k = f - i;
      return [line[i][0] + (line[i + 1][0] - line[i][0]) * k, line[i][1] + (line[i + 1][1] - line[i][1]) * k];
    },
  };
}

function inRows(path, axis) {
  const { line } = path, from = line[0][axis], span = line[line.length - 1][axis] - from;
  return {
    line, length: abs(span),
    point(d) {
      const goal = from + Math.sign(span) * d;
      let low = 0, high = line.length - 1;
      while (high - low > 1) {
        const mid = (low + high) >> 1;
        if ((line[mid][axis] - goal) * span < 0) low = mid; else high = mid;
      }
      const k = clamp01((goal - line[low][axis]) / (line[high][axis] - line[low][axis] || 1));
      return [0, 1].map((i) => line[low][i] + (line[high][i] - line[low][i]) * k);
    },
  };
}

const curve = (a, b, c, d) => Array.from({ length: 33 }, (_, i) => {
  const t = i / 32, u = 1 - t;
  return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]);
});
const arc = (cx, cy, r, from, to) => {
  const n = max(4, round(abs(to - from) * 14));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return [cx + r * cos(a), cy + r * sin(a)];
  });
};

function initFlow() {
  const mech = $('[data-mech]');
  const canvas = $('.mech__flow-canvas', mech);
  const g = canvas?.getContext('2d');
  if (!g) return null;
  const stage = $('.netill', mech);
  const sources = $$('.mech__src-item', mech), feeds = $$('.mech__platform', mech);
  const clippers = $$('.netill__clipper', stage);
  const steps = $$('.how .step-card');

  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(name).trim();
  const LIGHT = color('--color-accent-light'), PRIMARY = color('--color-accent-primary');
  const BRIGHT = color('--color-accent-bright'), DEEP = color('--color-accent-deep');

  let geo = null, sprites = {};

  function createSprite(fill, halo) {
    const size = 64, c = document.createElement('canvas');
    c.width = c.height = size;
    const p = c.getContext('2d'), m = size / 2;
    const glow = p.createRadialGradient(m, m, 0, m, m, m);
    glow.addColorStop(0, halo); glow.addColorStop(0.3, `${halo}88`); glow.addColorStop(1, `${halo}00`);
    p.globalAlpha = 0.55; p.fillStyle = glow; p.fillRect(0, 0, size, size);
    p.globalAlpha = 1; p.fillStyle = fill; p.beginPath(); p.arc(m, m, size / 6, 0, PI * 2); p.fill();
    return c;
  }

  function measure() {
    const box = mech.getBoundingClientRect(), fig = stage.getBoundingClientRect();
    if (!box.width || !fig.width) return;
    const down = getComputedStyle(stage).getPropertyValue('--flow').trim() === 'down';
    const ratio = min(devicePixelRatio || 1, S.maxPixelRatio);
    canvas.width = round(box.width * ratio); canvas.height = round(box.height * ratio);
    const u = fig.width / 420;
    const cx = fig.left - box.left + fig.width / 2, cy = fig.top - box.top + fig.height / 2;
    const R = S.orbit * u, r = S.inner * u, halo = S.halo * u;
    const way = down ? PI / 2 : 0, back = way - PI; // directions of the exit and the entry
    const on = (radius, a) => [cx + radius * cos(a), cy + radius * sin(a)];
    const entry = on(R, back), exit = on(R, way);

    const port = (el, out) => {
      const b = el.getBoundingClientRect();
      return down
        ? [b.left + b.width / 2 - box.left, (out ? b.bottom : b.top) - box.top]
        : [(out ? b.right : b.left) - box.left, b.top + b.height / 2 - box.top];
    };
    const wire = (a, b, bend) => {
      const mx = a[0] + (b[0] - a[0]) * bend, my = a[1] + (b[1] - a[1]) * bend;
      return down ? curve(a, [a[0], my], [b[0], my], b) : curve(a, [mx, a[1]], [mx, b[1]], b);
    };
    const ports = { in: sources.map((el) => port(el, true)), out: feeds.map((el) => port(el, false)) };
    // Top to bottom, the three lines meet early and part late: the titles stand
    // beside the single line between.
    const lead = down ? 58 : 0;
    const meet = [entry[0], entry[1] - lead], part = [exit[0], exit[1] + lead];
    const wiresIn = ports.in.map((p) => inRows(createPath([...wire(p, meet, 0.6), entry], 4 * u), down ? 1 : 0));
    const wiresOut = ports.out.map((p) => inRows(createPath([exit, ...wire(part, p, 0.4)], 4 * u), down ? 1 : 0));

    // Clippers sit clear of the way in and the way out, three on each half.
    const seats = clippers.map((el, i) => {
      const a = -PI / 2 + (i * PI) / 3 + (down ? PI / 6 : 0);
      el.style.setProperty('--a', `${round((a + PI / 2) * 180 / PI)}deg`);
      let turn = a - back;                       // signed way round from the entry
      while (turn > PI) turn -= 2 * PI;
      while (turn < -PI) turn += 2 * PI;
      const [x, y] = on(R, a);
      return { x, y, side: Math.sign(turn) || 1, turn: abs(turn) };
    });
    const v = S.speed * u;
    const gap = S.pitch / S.speed;               // seconds between two rows of content
    const bite = 2 * Math.asin(halo / 2 / R);    // half the arc a clipper's circle takes from the ring
    const halves = [1, -1].map((side) => {
      const stops = seats.filter((s) => s.side === side).sort((p, q) => p.turn - q.turn);
      const inner = createPath([...[1, 0.5].map((k) => on(r + (R - r) * k, back)), ...arc(cx, cy, r, back, back + side * PI)], 14 * u);
      // The outer belt follows the ring and goes round the outside of each clipper.
      const points = [];
      let from = 0;
      for (const s of stops) {
        points.push(...arc(cx, cy, R, back + side * from, back + side * (s.turn - bite)));
        const a = back + side * s.turn, open = PI / 2 + bite / 2;
        points.push(...arc(s.x, s.y, halo, a - side * open, a + side * open));
        from = s.turn + bite;
      }
      points.push(...arc(cx, cy, R, back + side * from, back + side * PI));
      const outer = createPath(points, 9 * u);
      const near = (path, x, y) => {
        let best = 0, least = Infinity;
        path.line.forEach(([px, py], i) => { const d = hypot(px - x, py - y); if (d < least) { least = d; best = i; } });
        return (best / (path.line.length - 1)) * path.length;
      };
      for (const s of stops) {
        const a = back + side * s.turn;
        s.drop = near(inner, ...on(r, a));       // where content leaves the inner belt
        s.fill = near(outer, ...on(R + halo, a)); // where clips join the outer belt
        s.spoke = createPath([on(r, a), on(R - S.avatar * u, a)], 1);
      }
      return { stops, inner, outer };
    });
    const span = halves[0].outer.length / v;
    const wireSec = max(...wiresIn.map((w) => w.length / v)), feedSec = max(...wiresOut.map((w) => w.length / v));
    geo = { box, ratio, u, v, gap, cx, cy, r, entry, exit, ports, wiresIn, wiresOut, seats, halves, span, wireSec, feedSec };
    sprites = { content: createSprite('#FFFFFF', '#7FA6F5'), clip: createSprite('#6FBEFF', '#3C78F0') };
  }

  function waveAt(t, at) {
    const total = geo.wireSec + geo.span + geo.feedSec;
    const front = ((t % S.waveSec) / S.waveSec) * total * 1.3 - total * 0.12;
    const d = (at - front) / (total * 0.075);
    return exp(-d * d);
  }

  function dot(sprite, x, y, radius, alpha) {
    const size = radius * 6;
    g.globalAlpha = alpha;
    g.drawImage(sprite, x - size / 2, y - size / 2, size, size);
  }
  function glow(x, y, radius, alpha, tint = BRIGHT) {
    if (alpha < 0.01) return;
    const f = g.createRadialGradient(x, y, 0, x, y, radius);
    f.addColorStop(0, tint); f.addColorStop(0.4, `${tint}66`); f.addColorStop(1, `${tint}00`);
    g.globalAlpha = alpha; g.fillStyle = f;
    g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function rails() {
    const { wiresIn, wiresOut, seats, halves, cx, cy, r, u } = geo;
    const trace = (line) => line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.globalAlpha = S.rail; g.strokeStyle = PRIMARY; g.lineWidth = 1;
    g.beginPath();
    for (const w of [...wiresIn, ...wiresOut, ...halves.map((h) => h.outer)]) trace(w.line);
    g.moveTo(cx + r, cy); g.arc(cx, cy, r, 0, PI * 2);
    for (const s of seats) { g.moveTo(s.x + S.halo * u, s.y); g.arc(s.x, s.y, S.halo * u, 0, PI * 2); }
    g.stroke();
  }

  const lit = steps.map(() => -1);
  function draw(t) {
    if (!geo) return;
    const { ratio, u, v, gap, cx, cy, entry, exit, ports, wiresIn, wiresOut, seats, halves, span, wireSec, feedSec } = geo;
    const now = t + 1000; // the machine is already running when the figure appears
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, geo.box.width, geo.box.height);
    g.globalCompositeOperation = 'lighter';
    rails();

    const unit = max(u, 0.8); // dots stay visible on small screens
    const content = S.contentDot * unit, clip = S.clipDot * unit;
    const piece = (x, y, wave, alpha = 1, size = 1) => dot(sprites.content, x, y, content * size * (1 + 0.3 * wave), alpha * (0.74 + 0.26 * wave));
    const cutting = (x, y, wave, alpha = 1, size = 1) => dot(sprites.clip, x, y, clip * size * (1 + 0.35 * wave), alpha * (0.8 + 0.2 * wave));

    const row = (lines, d, size, put) => {
      const spots = lines.map((w) => w.point(d)), centre = spots[spots.length >> 1];
      for (const [x, y] of spots) {
        const apart = hypot(x - centre[0], y - centre[1]);
        const alpha = x === centre[0] && y === centre[1] ? 1 : smooth(apart / size - 0.4);
        if (alpha > 0) put(x, y, alpha);
      }
    };

    // Row n passes the entry at n * gap, then goes to stop n % 3 on both halves.
    const reach = halves[0].inner.length / v;
    for (let n = floor((now - reach) / gap); n <= (now + wireSec) / gap; n++) {
      const age = now - n * gap, wave = waveAt(t, age + wireSec), d = age * v;
      if (age < 0) {
        const along = wiresIn[0].length + d;
        if (along > 0) row(wiresIn, along, content, (x, y, alpha) => piece(x, y, wave, alpha * smooth(along / (18 * u))));
        continue;
      }
      for (const { inner, stops } of halves) {
        const stop = stops[n % stops.length], past = d - stop.drop, rest = inner.length - d;
        if (past < 0) { piece(...inner.point(d), wave); continue; }
        if (past < stop.spoke.length) piece(...stop.spoke.point(past), wave, 1 - smooth(past / stop.spoke.length));
        // The slot goes on, empty.
        if (rest > 0) piece(...inner.point(d), 0, S.empty * smooth(past / (8 * u)) * smooth(rest / (30 * u)), 0.6);
      }
    }

    // Outer belt: three slots for every piece of content.
    const beat = gap / S.clips, end = halves[0].outer.length / v;
    for (let m = floor((now - end - feedSec) / beat); m <= now / beat; m++) {
      const age = now - m * beat, wave = waveAt(t, age + wireSec), d = age * v, on = d - halves[0].outer.length;
      if (on >= 0) {
        const left = wiresOut[0].length - on;
        if (left > 0) row(wiresOut, on, clip, (x, y, alpha) => cutting(x, y, wave, alpha * smooth(left / (14 * u))));
        continue;
      }
      for (const { outer, stops } of halves) {
        const full = smooth((d - stops[m % stops.length].fill) / (12 * u) + 0.5), [x, y] = outer.point(d);
        if (full < 1) cutting(x, y, 0, S.empty * (1 - full) * smooth(d / (20 * u)), 0.72);
        if (full > 0) cutting(x, y, wave, full, 0.72 + 0.28 * full);
      }
    }

    // Each clipper answers when a piece arrives: stop after stop, like pistons.
    const cycle = gap * halves[0].stops.length;
    const since = (at) => (((now - at) % cycle) + cycle) % cycle;
    const pulse = seats.map(() => 0);
    halves.forEach(({ stops }) => stops.forEach((s, c) => {
      const age = since(c * gap + (s.drop + s.spoke.length) / v);
      pulse[seats.indexOf(s)] = exp(-age * 2.6);
      const k = clamp01(age / 0.8);
      g.globalAlpha = 0.5 * (1 - k) * (1 - k); g.strokeStyle = LIGHT; g.lineWidth = 1.2 * unit;
      g.beginPath(); g.arc(s.x, s.y, (S.avatar + (S.halo - S.avatar - 2) * smooth(k)) * u, 0, PI * 2); g.stroke();
    }));
    const fed = feeds.map((_, i) => 0.24 + 0.4 * waveAt(t, wireSec + span + wiresOut[i].length / v));

    // Light where dots change hands.
    const core = waveAt(t, wireSec + 1.1);
    glow(cx, cy, 104 * u, 0.2 + 0.34 * core, DEEP);
    seats.forEach((s, i) => glow(s.x, s.y, 46 * u, 0.12 + 0.4 * pulse[i]));
    glow(...entry, 13 * u, 0.3 + 0.4 * waveAt(t, wireSec));
    glow(...exit, 15 * u, 0.4 + 0.45 * waveAt(t, wireSec + span));
    ports.in.forEach((p) => glow(...p, 14 * u, 0.16 + 0.6 * waveAt(t, 0.2), LIGHT));
    ports.out.forEach((p, i) => glow(...p, 18 * u, min(0.9, fed[i])));
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;

    // The three step cards light up as the wave passes their part of the figure.
    const parts = [waveAt(t, wireSec * 0.5), waveAt(t, wireSec + span * 0.5), waveAt(t, wireSec + span + feedSec)];
    steps.forEach((el, i) => {
      const value = round(parts[i] * 25) / 25;
      if (value !== lit[i]) { lit[i] = value; el.style.setProperty('--lit', value); }
    });
  }

  const loop = createLoop(mech, draw, { still: 1.1 });
  const refit = () => { measure(); loop.redraw(); };
  refit();
  const later = rafThrottle(refit);
  new ResizeObserver(later).observe(mech);
  document.fonts?.ready.then(later);
  return loop;
}
return { initFlow };
})();

// ../modules/use-case-carousel.js
const module17 = (() => {

const { $, $$, on, debounce, prefersReducedMotion } = module2;
const { CAROUSEL } = module7;
const { observe } = module6;
const { t, onLocaleChange } = module4;

function initCarousel() {
  const root = document.querySelector('[data-carousel]');
  if (!root) return;

  const track = $('.carousel__track', root);
  const viewport = $('.carousel__viewport', root);
  const status = $('[data-carousel-status]', root);
  if (!track || !viewport) return;

  const real = $$('.case-card', track);
  const count = real.length;
  if (!count) return;

  const cloneSet = () => {
    const fragment = document.createDocumentFragment();
    for (const card of real) {
      const clone = card.cloneNode(true);
      clone.setAttribute('aria-hidden', 'true');
      clone.dataset.clone = 'true';

      for (const el of $$('[data-i18n], [data-i18n-html]', clone)) {
        el.removeAttribute('data-i18n');
        el.removeAttribute('data-i18n-html');
      }
      fragment.appendChild(clone);
    }
    return fragment;
  };
  track.insertBefore(cloneSet(), track.firstChild);
  track.appendChild(cloneSet());

  const all = $$('.case-card', track);
  const home = count + Math.floor(count / 2);

  const styles = getComputedStyle(root);
  const dimScale = parseFloat(styles.getPropertyValue('--case-scale')) || 0.92;
  const dimAlpha = parseFloat(styles.getPropertyValue('--case-dim')) || 0.4;

  let centers = [];
  let stepWidth = 0;
  let setWidth = 0;
  let middle = 0;
  let origin = 0;
  let x = 0;
  let active = -1;

  function measure() {
    const base = all[0].offsetParent === track ? 0 : track.offsetLeft;
    centers = all.map((el) => el.offsetLeft - base + el.offsetWidth / 2);
    setWidth = centers[count] - centers[0];
    stepWidth = count > 1 ? centers[1] - centers[0] : setWidth;
    middle = viewport.clientWidth / 2;
    origin = middle - centers[home];
  }

  function wrap() {
    if (setWidth <= 0) return;
    while (x < origin - setWidth) x += setWidth;
    while (x > origin) x -= setWidth;
  }

  let painted = new Array(all.length).fill(null);

  function paint() {
    track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;

    let nearest = 0;
    let nearestDistance = Infinity;

    for (let i = 0; i < all.length; i++) {
      const distance = Math.abs(centers[i] + x - middle) / stepWidth;
      if (distance < nearestDistance) { nearestDistance = distance; nearest = i; }

      const linear = distance >= 1 ? 0 : 1 - distance;
      const ramp = linear * linear * (3 - 2 * linear);
      if (painted[i] !== null && Math.abs(painted[i] - ramp) < 0.002) continue;
      painted[i] = ramp;

      const card = all[i];
      card.style.transform = `scale(${(dimScale + (1 - dimScale) * ramp).toFixed(4)})`;
      card.style.opacity = (dimAlpha + (1 - dimAlpha) * ramp).toFixed(3);
    }

    if (nearest !== active) {
      all[active]?.classList.remove('is-active');
      all[nearest].classList.add('is-active');
      active = nearest;
    }
  }

  const canDrift = CAROUSEL.speedPxPerSec > 0 && !prefersReducedMotion();
  const holds = new Set(['offscreen']);
  const drifting = () => canDrift && !holds.size && !dragging && !glide;

  let speed = 0;
  let glide = null;
  let frame = null;
  let previous = 0;

  function tick(now) {
    const dt = Math.min((now - previous) / 1000, 0.05);
    previous = now;

    if (glide) {
      const progress = Math.min((now - glide.start) / glide.ms, 1);
      const eased = 1 - (1 - progress) ** 3;
      x = glide.from + (glide.to - glide.from) * eased;
      if (progress >= 1) glide = null;
      speed = 0;
    } else if (!dragging) {
      const target = drifting() ? CAROUSEL.speedPxPerSec : 0;

      speed += (target - speed) * (1 - Math.exp(-dt * 1000 / CAROUSEL.rampMs));
      x -= speed * dt;
    }

    wrap();
    paint();

    const busy = glide || dragging || drifting() || Math.abs(speed) > 0.05;
    frame = busy ? requestAnimationFrame(tick) : null;
    if (!busy) speed = 0;
  }

  function run() {
    if (frame !== null) return;
    previous = performance.now();
    frame = requestAnimationFrame(tick);
  }

  const hold = (reason, held) => {
    if (held) holds.add(reason);
    else { holds.delete(reason); run(); }
  };

  function announce(at) {
    if (!status) return;
    const template = t('cases.status') ?? '{current} / {total}';
    status.textContent = template
      .replace('{current}', String((at % count) + 1))
      .replace('{total}', String(count));
  }

  function glideTo(to) {
    glide = {
      from: x,
      to,
      start: performance.now(),

      ms: prefersReducedMotion() ? 1 : CAROUSEL.nudgeMs,
    };
    run();

    let at = 0;
    let best = Infinity;
    for (let i = 0; i < all.length; i++) {
      const d = Math.abs(centers[i] + to - middle);
      if (d < best) { best = d; at = i; }
    }
    announce(at);
  }

  function offsetFor(i) {
    let to = middle - centers[i];
    while (to - x > setWidth / 2) to -= setWidth;
    while (x - to > setWidth / 2) to += setWidth;
    return to;
  }

  on(root, 'keydown', (event) => {
    if (event.key === 'ArrowLeft')  { event.preventDefault(); glideTo(x + stepWidth); }
    if (event.key === 'ArrowRight') { event.preventDefault(); glideTo(x - stepWidth); }
  });

  on(root, 'pointerenter', (event) => {
    if (event.pointerType === 'mouse') hold('hover', true);
  });
  on(root, 'pointerleave', (event) => {
    if (event.pointerType === 'mouse') hold('hover', false);
  });

  on(root, 'focusin', (event) => {
    if (event.target?.matches?.(':focus-visible')) hold('focus', true);
  });
  on(root, 'focusout', (event) => {
    if (!root.contains(event.relatedTarget)) hold('focus', false);
  });

  observe(root, () => hold('offscreen', false), {
    once: false,
    threshold: CAROUSEL.threshold,
    onLeave: () => hold('offscreen', true),
  });

  const TAP_SLOP = 4;

  let dragging = false;
  let startX = 0;
  let from = 0;
  let moved = 0;

  on(track, 'pointerdown', (event) => {
    if (event.button) return;
    dragging = true;
    glide = null;
    speed = 0;
    startX = event.clientX;
    from = x;
    moved = 0;
    track.classList.add('is-dragging');
    track.setPointerCapture?.(event.pointerId);
    run();
  });

  on(track, 'pointermove', (event) => {
    if (!dragging) return;
    moved = event.clientX - startX;
    x = from + moved;
  });

  function release(event) {
    if (!dragging) return;
    dragging = false;
    track.classList.remove('is-dragging');

    if (Math.abs(moved) > TAP_SLOP) hold('hover', false);

    if (Math.abs(moved) <= TAP_SLOP && event?.clientX !== undefined) {
      const card = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest('.case-card');
      const i = card ? all.indexOf(card) : -1;
      if (i >= 0) { glideTo(offsetFor(i)); return; }
    }
    run();
  }

  on(track, 'pointerup', release);
  on(track, 'pointercancel', release);
  on(globalThis, 'blur', release);

  function relayout() {
    const centred = active < 0 ? home : active;
    measure();
    x = middle - centers[centred];
    painted.fill(null);
    wrap();
    paint();
  }

  on(globalThis, 'resize', debounce(relayout, 120), { passive: true });
  onLocaleChange(() => announce(active < 0 ? home : active));

  measure();
  x = origin;
  paint();
  announce(home);

  document.fonts?.ready.then(relayout);
}
return { initCarousel };
})();

// ../modules/faq.js
const module18 = (() => {

const { $$, on, prefersReducedMotion } = module2;

const DURATION = 320;

function initFaq() {
  const list = document.querySelector('[data-faq]');
  if (!list) return;

  const items = $$('details.faq-item', list);
  if (!items.length) return;

  const reduced = prefersReducedMotion();

  function slide(details, opening) {
    const panel = details.querySelector('.faq-item__a');
    if (!panel || reduced) {
      details.open = opening;
      return;
    }

    const start = panel.getBoundingClientRect().height;
    if (opening) details.open = true;

    panel.style.height = 'auto';
    const end = opening ? panel.getBoundingClientRect().height : 0;
    panel.style.height = `${start}px`;
    panel.style.overflow = 'hidden';

    requestAnimationFrame(() => {
      panel.style.transition = `height ${DURATION}ms cubic-bezier(.4,0,.2,1)`;
      panel.style.height = `${end}px`;
    });

    const done = () => {
      panel.style.transition = '';
      panel.style.height = '';
      panel.style.overflow = '';
      if (!opening) details.open = false;
      panel.removeEventListener('transitionend', done);
    };
    panel.addEventListener('transitionend', done);
  }

  for (const details of items) {
    const summary = details.querySelector('summary');
    if (!summary) continue;

    on(summary, 'click', (event) => {
      event.preventDefault();
      const opening = !details.open;

      if (opening) {
        for (const other of items) {
          if (other !== details && other.open) slide(other, false);
        }
      }
      slide(details, opening);
    });
  }

  const fromHash = () => {
    const hash = location.hash;
    if (!/^#[A-Za-z][\w-]*$/.test(hash)) return;
    const target = document.querySelector(hash);
    if (target?.matches('details.faq-item') && !target.open) {
      for (const other of items) if (other !== target && other.open) slide(other, false);
      slide(target, true);
    }
  };
  on(globalThis, 'hashchange', fromHash);
  if (location.hash) fromHash();
}
return { initFaq };
})();

// ../config/api.js
const module19 = (() => {

const API_BASE = {
  dev:  'https://api.develop.klippin.io',
  prod: 'https://api.klippin.io',
};

const DEV_HOSTS = [
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  'partners.develop.klippin.io',
];

function getEnvironment() {
  const host = globalThis.location?.hostname ?? '';
  const isDev =
    DEV_HOSTS.includes(host) ||
    host.endsWith('.local') ||
    host.includes('develop') ||
    host.includes('staging');
  return isDev ? 'dev' : 'prod';
}

function getApiBase() {
  return API_BASE[getEnvironment()];
}

const LEADS_PATH = '/api/v1/leads';

function getLeadsEndpoint() {
  return null; // Presentation copy: the form never submits.
}

const CLIENT_ID = 'client';

const REQUEST_HEADERS = {
  'Content-Type': 'application/json',
  'X-Client-Id': CLIENT_ID,
};

const SEND_EXTENDED_FIELDS = getEnvironment() === 'dev';

const REQUEST_TIMEOUT_MS = 15000;
return { getEnvironment, getApiBase, LEADS_PATH, getLeadsEndpoint, CLIENT_ID, REQUEST_HEADERS, SEND_EXTENDED_FIELDS, REQUEST_TIMEOUT_MS };
})();

// ../config/form-map.js
const module20 = (() => {

const { SEND_EXTENDED_FIELDS } = module19;

const BUDGET_RANGES = {
  '20k-50k':    [20000, 50000],
  '50k-100k':   [50000, 100000],
  '100k-250k':  [100000, 250000],
  '250k-500k':  [250000, 500000],
  '500k-plus':  [500000, null],
};

const ROLES = [
  'executive',
  'director',
  'manager',
  'specialist',
  'other',
];

const OBJECTIVES = [
  'mass-reach',
  'audience-growth',
  'engagement-participation',
  'brand-awareness',
  'content-virality',
  'market-penetration',
  'product-launch',
  'conversion-support',
];

const FIELDS = [
  { id: 'fullName',  type: 'text',     required: true,  width: 'half', i18n: 'form.name',      autocomplete: 'name' },
  { id: 'company',   type: 'text',     required: true,  width: 'half', i18n: 'form.company',   autocomplete: 'organization' },
  { id: 'email',     type: 'email',    required: true,  width: 'full', i18n: 'form.email',     autocomplete: 'email' },
  { id: 'role',      type: 'select',   required: true,  width: 'half', i18n: 'form.role',      options: ROLES },
  { id: 'objective', type: 'select',   required: true,  width: 'half', i18n: 'form.objective', options: OBJECTIVES },
  { id: 'window',    type: 'date',     required: false, width: 'half', i18n: 'form.window' },
  { id: 'budget',    type: 'select',   required: true,  width: 'half', i18n: 'form.budget',    options: Object.keys(BUDGET_RANGES) },
  { id: 'notes',     type: 'textarea', required: false, width: 'full', i18n: 'form.notes' },
];

const CONSENT_FIELD = { id: 'privacy', type: 'checkbox', required: true, i18n: 'form.privacy' };

const trim = (v) => (typeof v === 'string' ? v.trim() : v);
const orNull = (v) => (v === '' || v === undefined ? null : v);

function buildPayload(get, consent) {
  const [budgetFrom, budgetTo] = BUDGET_RANGES[get('budget')] ?? [null, null];

  const payload = {
    fullName:            trim(get('fullName')),
    email:               trim(get('email')),
    companyName:         trim(get('company')),
    role:                orNull(get('role')),
    campaignObjective:   orNull(get('objective')),
    estimatedBudgetFrom: budgetFrom,
    estimatedBudgetTo:   budgetTo,
  };

  if (SEND_EXTENDED_FIELDS) {
    payload.targetWindow          = orNull(get('window'));
    payload.notes                 = orNull(trim(get('notes')));
    payload.privacyPolicyAccepted = Boolean(consent);
  }

  return payload;
}
return { BUDGET_RANGES, ROLES, OBJECTIVES, FIELDS, CONSENT_FIELD, buildPayload };
})();

// ../modules/lead-form.js
const module21 = (() => {

const { $, on } = module2;
const { t } = module4;
const { openModal } = module5;
const { buildPayload, FIELDS } = module20;
const { getLeadsEndpoint, REQUEST_HEADERS, REQUEST_TIMEOUT_MS } = module19;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function initLeadForm() {
  const form = document.getElementById('lead-form');
  if (!form) return;

  const errorBox = $('#form-error', form);
  const submit = $('[data-submit]', form);
  const consent = $('#privacy', form);
  const endpoint = getLeadsEndpoint();

  const value = (id) => form.elements[id]?.value ?? '';

  function showError(key) {
    if (!errorBox) return;
    errorBox.textContent = t(key) ?? key;
    errorBox.hidden = false;
  }

  function clearError() {
    if (!errorBox) return;
    errorBox.hidden = true;
    errorBox.textContent = '';
  }

  if (!endpoint) {
    submit?.setAttribute('disabled', '');
    submit?.setAttribute('aria-disabled', 'true');
    showError('form.error.unconfigured');
    console.error('[lead-form] no API base configured for this environment — submit disabled');
    return;
  }

  function setLoading(on) {
    if (!submit) return;
    submit.classList.toggle('is-loading', on);
    submit.disabled = on;
    const label = $('[data-submit-label]', submit);
    if (label) label.textContent = t(on ? 'form.submitting' : 'form.submit') ?? label.textContent;
  }

  function validate() {
    const missing = FIELDS.filter((f) => f.required && !value(f.id).trim());
    if (missing.length) {
      form.elements[missing[0].id]?.focus();
      return 'form.error.required';
    }
    if (!EMAIL_RE.test(value('email').trim())) {
      form.elements.email?.focus();
      return 'form.error.email';
    }
    if (consent && !consent.checked) {
      consent.focus();
      return 'form.privacy.error';
    }
    return null;
  }

  on(form, 'submit', async (event) => {
    event.preventDefault();
    clearError();

    const problem = validate();
    if (problem) { showError(problem); return; }

    setLoading(true);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: REQUEST_HEADERS,
        body: JSON.stringify(buildPayload(value, consent?.checked)),
        signal: controller.signal,
      });

      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);

      form.reset();
      const modal = document.getElementById('success-modal');
      if (modal) openModal(modal, { opener: submit });
    } catch (err) {
      console.error('[lead-form] submit failed:', err);
      showError('form.error.generic');
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  });

  on(form, 'input', clearError);
}
return { initLeadForm };
})();

// ../data/land-mask.js
const module22 = (() => {

const LAND_W = 512;
const LAND_H = 256;

const LAND_B64 = [
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAAAAAAP///+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAHP////wAAB/////+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//////n/////',
  '////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAef/////P///////////8AAAAAAAAAAAAAAAA',
  'AAAAAAAAAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/////4////////////gAAAAAAAH/AAAAA/gAAAAAAAAD/wAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAH/////8H///////////gAAAAAB///8AAAAAAAAAAAAAAAP/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AD4AP///+AH///////////gAAAAAAf/8AAAAAAAAAAAAAAAAA/zwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAfzx/f//j////////////w',
  'AAAAAAB/44AAAAAAAAAAAAAAAAAD/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHwAAHAP/+Af///////////8AAAAAAAH8PAAAAAAAAAAAAA',
  'AAAAABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/gAAADwH//gB////////////gAAAAAAAeAAAAAAAAAAAAAAAAAAAD/AAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAA+HxwD+f4f/gAH///////////gAAAAAAAAAAAAAAAAAAH/wAAAAAAf//+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH//w/jP',
  '//wAAAAf////////8AAAAAAAAAAAAAAAAAB/8AAAAAH/////wAAAAB/8AAAAAAAAAAAAAAAAAAAAAAAD/4Bx7//8AAAAB////////+AAAAAA',
  'AAAAAAAAAAAB/AAAAAAf/////4AAAAAP/HwAAAAAAAAAAAAAAAAAAAH/wAAAAHgAAAAAAAH////////wAAAAAAAAAAAAAAAAB+AAAAAAH///',
  '//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//AA4P3+effAAAAA////////4AAAAAAAAAAAAAAAAA/AAAAAP////////4H8AAHwAAAAAAAAAAAA',
  'AAAAAAAAA///++P98P/74AAAAH///////wAAAAAAAAAAAAAAAAA/AAA+ID///////////gAB4AAAAAAAAAAAAAAAAAAAAAf9///g/uH///wA',
  'AAB///////8AAAAAAAAAAAAAAAAAfgAAfz////////////4AA//4AAAAAADgAAAAAAAAAAAB+f//4Dnw////wAAAD///////gAAAAAAAAAAA',
  'AAAAAH8AAf7/////////////n////wAAAAABAAAAD/8AAAAAAAD///wB+H////wAAD//////84AAAAAAAAAAf/AAAAAPgAH/f///////////',
  '////////4AAAAwAAAP////wAB/Igf///DfwD/v//AAA///////4AAAAAAAAAH//gAAAAAAAB/3///////////////////+AAP8AAAAH/////',
  '8f///j///h9+Q/Af/4AADf/////4AAAAAAAAAH///8AAAAAD+P5//////////////////////z/+wAAf////////////h+AMf+PwD/8AAAP/',
  '////wAAAAAAAAAH////+AwA5+/8/v/////////////////////////gAB/////////////P+P//n8Dj/8AAP////wAAAAAAAAAAH/////8Pj',
  '/////z/////////////////////////+AAH///////////////////gw//wAH////4AAAAAAAAAAH//////jj/////5/////////////////',
  '//////////wGf//////////////////AAf//AA////4AAADgAAAAAD////+/2f/////9/////////////////////////7/8f///////////',
  '///////+AAP/PgAP///gAAP/8AAAAAB//7//wH////////////////////////////////+H4D//////////////////98B//8wAB//+AAAB',
  '//AAAAAA//4f/8x/////////////////////////////////AOAAH////////////////+fwf//gAAP//AAAAP/gAAAAA//8f//v////////',
  '/////////////////////////AAMAB////////////////4HnAB/8AAD//wAAAAeAAAAAA//+f//////////////////////////////////',
  '//wAAAf////////////////+AHAAP3AAAP/wAAAAAAAAAAB//+P////////////////////////////////////+AAAP////////////////',
  '8ABif4PAAAB/8AAAAAAAAAAB//+D/////////////////////////////////3//8AAAD////////////////+AAAH/AAAAAP/AAAAAAAAAA',
  'Af//g////////////////////////////////75//gAAAAf////////////////AAAB/+AAAAB/gAAAAAAAAAAH//4P/////////////////',
  '//////////////wZ//gAAAA7//74P///////////wAAAP/gYAAAA4AAAAAAAAAAB///g8H/////////////////////////////4B/5gAAAA',
  'AH/84AB//////////8AAAH/4PAAAAAAAAAAAAAAAAf//wD/////////////////////////////58A+AAAAAAABv/AAAH//////////wAAD/',
  '/n4AAAAAAAAAAAAAYAD5/wB////////////////////////////AAcA/AAAAAAAAAPoAAAB/////////8AAAP///AAAAAAAAAAAAAOAAAP8A',
  'P///////////////////////////AAAB/gAAAAAAAAHOAAAAP/////////gAAB///4AAAAAAAAAAAAH4AAZ/A7//////////////////////',
  '/////gAAA/8AAAAAAAAHAAAAAB//////////4AAf//+AAAAAAAAAAAAB+AAefgP///////////////////////////gAAAf/AAAAAAAAPgAA',
  'AAAP//////////wAP///wAAAAAAAAAAAAPgAHvgD///////////////////////////gAAAH/gAAAAAAAeAAAAAAB///////////4P////gA',
  'AAAAAAAAAAZ8AAzAA///////////////////////////wAAAB/wAAAAAAAIAAAAAAAP//////////+H////+AAAAAAAAAAAfHgAPQ///////',
  '/////////////////////+AAAAf4AAAAAAAAAAAAAAA5///////////h/////wAAAAAAAAAAPg8AP///////////////////////////////',
  'MAAH8AAAAAAAAAAAAAAAGP//////////8P////+AAAAAAAAAAD5/g/////////////////////////////////AAA/AAAAAAAAAAAAAAAAh/',
  '//////////D/////gAAAAAAAAAA+f8P////////////////////////////////wAAOAAAAAAAAAAAAAAAAAP//////////9/////4AAAAAA',
  'AAAAOH/H////////////////////////////////8AADgAAAAAAAAAAAAAAAAD////////////////mAAAAAAAAAAAB/////////////////',
  '/////////////////zAAAAAAAAAAAAAAAAAAAAB////////////////jAAAAAAAAAAAA4D////////////////////////////////84AAAA',
  'AAAAAAAAAAAAAAAAH/////////////+HB4AAAAAAAAAAAAX/////////////////////////////////OAAAAAAAAAAAAAAAAAAAAAd/////',
  '///////++A/wAAAAAAAAAAA//////////////////////////////////zAAAAAAAAAAAAAAAAAAAAABv/////////////AP+AAAAAAAAAAA',
  'f/////////////////////////////////4gAAAAAAAAAAAAAAAAAAAAAf/////////////wD/gAAAAAAAAAAA//////////////////////',
  '///////////8MAAAAAAAAAAAAAAAAAAAAAH//////////////EAYAAAAAAAAAAAH////////////H///////////////////+DAAAAAAAAAA',
  'AAAAAAAAAAAA///////////////gAAAAAAAAAAAAA///////4cP//A////////////////////ggAAAAAAAAAAAAAAAAAAAAAP//////////',
  '////wAAAAAAAAAAAAAP//9///+P///B////////////////////gYAAAAAAAAAAAAAAAAAAAAAH/////////////vAAAAAAAAAAAAAAD///H',
  '//+Bx//gf///////////////////wHAAAAAAAAAAAAAAAAAAAAAB/////////////DAAAAAAAAAAAAAAA//zw///gAH/4P//////////////',
  '/////4B+AAAAAAAAAAAAAAAAAAAAAf////////////AAAAAAAAAAAAAAH///wfH//wAAf/B///////////////////8B/gAAAAAAAAAAAAAA',
  'AAAAAAH////////////wAAAAAAAAAAAAAB//8A34f/8AAB/wH//////////////////AAfgAAAAAAAAAAAAAAAAAAAAB////////////+AAA',
  'AAAAAAAAAAAf//AMfh//A+Af+Bf/////////////////gAGAAAAAAAAAAAAAAAAAAAAAAf///////////8AAAAAAAAAAAAAAH//gBD+f///8',
  '//wH/////////////////4ABwAAAAAAAAAAAAAAAAAAAAAH///////////4AAAAAAAAAAAAAAB//gAwH38f////+H///////////////9/8A',
  'AcAAAAAAAAAAAAAAAAAAAAAA///////////+AAAAAAAAAAAAAAAf/wAMAw+H/////A///////////////8d8AAHAAAAAAAAAAAAAAAAAAAAA',
  'AP///////////AAAAAAAAAAAAAAAP/8ACAOHg/////wP//////////////8EPAABwAAAAAAAAAAAAAAAAAAAAAB///////////gAAAAAAAAA',
  'AAAAAB//AAACA8f////8D///////////////AH4AA4AAAAAAAAAAAAAAAAAAAAAAf//////////4AAAAAAAAAAAAAAAf/gAAPAPD/////A//',
  '/////////////9w/AAeAAAAAAAAAAAAAAAAAAAAAAD//////////8AAAAAAAAAAAAAAAG/gO/wwBgf////8f///////////////8DwA/gAAA',
  'AAAAAAAAAAAAAAAAAAAf//////////AAAAAAAAAAAAAAAAGA//4AAAAjH///////////////////8B8AfwAAAAAAAAAAAAAAAAAAAAAAD///',
  '///////wAAAAAAAAAAAAAAABh///AAB4AR///////////////////8APB/8AAAAAAAAAAAAAAAAAAAAAAA//////////4AAAAAAAAAAAAAAA',
  'Af///gAAAAMf///////////////////AHh/+AAAAAAAAAAAAAAAAAAAAAAAD/////////8AAAAAAAAAAAAAAAAP///4AAAAAP///////////',
  '////////4AA/4AAAAAAAAAAAAAAAAAAAAAAAAP////////8AAAAAAAAAAAAAAAAP////AAAAAD////////////////////AA7gAAAAAAAAAA',
  'AAAAAAAAAAAAAAB////////+AAAAAAAAAAAAAAAAH/////gHgAB////////////////////wAPAAAAAAAAAAAAAAAAAAAAAAAAAAf///////',
  '+AAAAAAAAAAAAAAAAD/////8D+AAf///////////////////+ABgAAAAAAAAAAAAAAAAAAAAAAAAADv///////gAAAAAAAAAAAAAAAA/////',
  '/w//PP////////////////////wAYAAAAAAAAAAAAAAAAAAAAAAAAAAZ///////wAAAAAAAAAAAAAAAAP//////v////////////////////',
  '///4AAAAAAAAAAAAAAAAAAAAAAAAAAAAHP////+DeAAAAAAAAAAAAAAAAD/////////////5/////////////////AAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAz///+DgDgAAAAAAAAAAAAAAAB/////////////+P////////////////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAGf///AAA8AAAA',
  'AAAAAAAAAAAB//////////////j////////////////4AAAAAAAAAAAAAAAAAAAAAAAAAAAADz///AAAPAAAAAAAAAAAAAAAB///////////',
  'v//8f///////////////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAef//wAABwAAAAAAAAAAAAAAAf//////////x///h///////////////+AA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAABz//8AAAcIAAAAAAAAAAAAAAf//////////+f//8Af//////////////gAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAM///AAADAAAAAAAAAAAAAAAH///////////j///wT//////////////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAADj//wAAADAAAAAAAAA',
  'AAAAAB///////////8f//8MAAf///////////8gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcf/4AAAAQAAAAAAAAAAAAAA////////////n///f',
  'gAH///////////+YAAAAAAAAAAAAAAAAAAAAAAAAAAAAABD/+AAAAAAAAAAAAAAAAAAAf///////////4/////AAf//////////+GAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAQf/gAAH4AAAAAAAAAAAAAAH///////////+H////4AD//////////+BgAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AH/4AAGfwAAAAAAAAAAAAAD////////////x////+AA/////v////8AQAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAA//AB4AeAAAAAAAAAAAAAA',
  '////////////+f////gAH///8B///94AAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAP/wB8AD8AAAAAAAAAAAAAP////////////j////wAAn/',
  '//Af//8MAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAD/+AfAAPKAAAAAAAAAAAAD////////////4f///wAAB///gD//+DAAAAAAAAAAAAAAA',
  'AAAAAAAwAAAAAAAAAAA//gHwAAD8AAAAAAAAAAAA////////////+D///8AAAf//gAf//jwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/+P',
  '8ABD/kAAAAAAAAAAAH////////////w///+AAAH//wAH//44AAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//+AAcCDAAAAAAAAAAAB/////',
  '///////+H///AAAA//4AA///AAAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA///gAAAAAAAAAAAAAAAAf////////////g///gAAAP/8AAP/',
  '/wAAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//4AAAAAAAAAAAAAAAAP////////////8H//AAAAD/+AAD//+AABwAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAHP/+AAAAAAAAAAAAAAAD/////////////D//AAAAA/+AAAx//wAA4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//wAAA',
  'AAAAAAAAAAAA/////////////8f/gAAAAH/AAAAf/+AAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH/8AAAAAAAAAAAAAAAf//////////',
  '///n/AAAAAA/wAAAH//gABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP+AAAAAAAAAAAAAAAD/////////////9/AAAAAAP8AAAB//8AAf',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/gAAAAAAAAAAAAAAA//////////////+AAAAAAD/AAAAP//AAGYAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAD4AAYAAAAAAAAAAAAP/////////////8AAAAAAA/wAAADH/wAAhgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAeAAOwAAAAA',
  'AAAAAAB//////////////AOAAAAAH8AAAAw/4AAGYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgAf+AIAAAAAAAAAAP/////////////w/',
  'gAAAAA/AAAAMH8AAR8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AP///AAAAAAAAAAB///////////////4AAAAAPwAAACAeAAENAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAADjj///gAAAAAAAAAAP//////////////8AAAAAD6AAAAwHAACDIAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAfv///8AAAAAAAAAAB///////////////AAAAAAdwAAAeBAABAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADz////wAAAAAAAA',
  'AAf//////////////gAAAAACcAAAHgAAAAPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMf///+AAAAAAAAAAD//////////////4AAAAA',
  'AHgAAAYAAAAG8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD////wAAAAAAAAAAf/////////////+AAAAAABwAAADgAACAPAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAA////+4AAAAAAAAAB//+P//////////AAAAAAAIAAAA8AABwBgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAf/////gAAAAAAAAAP/8B//////////gAAAAAAAAAAePgAA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/////8AAAAAAAAAB4A',
  'AP/////////wAAAAAAAAAADx4AA/gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//////wAAAAAAAAAAAAAH////////8AAAAAAAAAAA',
  'eeAAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/////8AAAAAAAAAAAAAA////////+AAAAAAAAAAADzgAP4AAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAP//////AAAAAAAAAAAAAAf////////AAAAAAAAAAAAe8AP/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/',
  '/////4AAAAAAAAAAAAAH////////gAAAAAAAAAAAD7Af/wAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//////+AAAAAAAAAAAAAB///',
  '/////gAAAAAAAAAAAA/AH/+YxgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA///////AAAAAAAAAAAAAAf///////wAAAAAAAAAAAAH4B//',
  'P4YAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf//////+AAAAAAAAAAAAAH///////4AAAAAAAAAAAAA/Af/iAEAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAH///////+AAAAAAAAAAAAD///////8AAAAAAAAAAAAAHwH/5+AD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB///////',
  '/4AAAAAAAAAAAAf//////+AAAAAAAAAAAAAB+A/8fAAeGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf////////gAAAAAAAAAAAH///////A',
  'AAAAAAAAAAAAAPwH/HwADn+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/////////wAAAAAAAAAAA///////gAAAAAAAAAAAAAD+A/x8G8//',
  '4AGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//////////AAAAAAAAAAAH//////4AAAAAAAAAAAAAAfgAYLAAH//wAQAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAA//////////4AAAAAAAAAAA//////8AAAAAAAAAAAAAAD4AACYAAP/+AcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//////////wA',
  'AAAAAAAAAH//////AAAAAAAAAAAAAAAOAAAyAAAf/weAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//////////8AAAAAAAAAAB//////gAAAAAA',
  'AAAAAAAAB4AAAAADD//eCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf//////////gAAAAAAAAAAP/////8AAAAAAAAAAAAAAAPnAAAAAAf/wAQA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAD//////////4AAAAAAAAAAD//////AAAAAAAAAAAAAAAB/4AAAAAH/8ABQAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAf/////////+AAAAAAAAAAA//////wAAAAAAAAAAAAAAAA/wAAAAD/ngACAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//////////AAAAAAA',
  'AAAAP/////8AAAAAAAAAAAAAAAAAA754AADw8AAIAAAAAAAAAAAAAAAAAAAAAAAAAAAA//////////wAAAAAAAAAAD//////gAAAAAAAAAAA',
  'AAAAAABgwAAAAHgAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/////////4AAAAAAAAAAAf/////4AAAAAAAAAAAAAAAAAAMYAAAAA8AAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAB/////////8AAAAAAAAAAAH//////AAAAAAAAAAAAAAAAAAAAAAAAgAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'P////////+AAAAAAAAAAAB//////wAAAAAAAAAAAAAAAAAAAAAwAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/////////gAAAAAAAAAAAf',
  '/////8AGAAAAAAAAAAAAAAAAAAA/4HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf////////wAAAAAAAAAAAP//////ABgAAAAAAAAAAAAAA',
  'AAAAf+BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH////////4AAAAAAAAAAAD//////wA4AAAAAAAAAAAAAAAAAAP/AcAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAB////////+AAAAAAAAAAAB//////8APAAAAAAAAAAAAAAAAADz/gHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP////',
  '////gAAAAAAAAAAAf//////AHwAAAAAAAAAAAAAAAAB//4B+AAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAA////////4AAAAAAAAAAAH//////',
  'wH8AAAAAAAAAAAAAAAAA///gfgAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAH///////+AAAAAAAAAAAD//////4H+AAAAAAAAAAAAAAAAA///',
  '+H4AAAACAAMAAAAAAAAAAAAAAAAAAAAAAAAAP///////gAAAAAAAAAAA//////4B/gAAAAAAAAAAAAAAAAP///z/AAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAD///////wAAAAAAAAAAAH/////4A/4AAAAAAAAAAAAAAAAD/////wAAAAAADAAAAAAAAAAAAAAAAAAAAAAAAAAP//////8A',
  'AAAAAAAAAAB/////8AP8AAAAAAAAAAAAAAAAB/////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD///////AAAAAAAAAAAAP////+AB/AAA',
  'AAAAAAAAAAAAAA//////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA///////gAAAAAAAAAAAD/////AAfwAAAAAAAAAAAAAAAB//////+AA',
  'AEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//////4AAAAAAAAAAAAf////wAP4AAAAAAAAAAAAAAAH///////wAABwAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAD//////8AAAAAAAAAAAAH////8AD+AAAAAAAAAAAAAAAD///////+AAAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAA///////AAAAAAA',
  'AAAAAA/////gB/gAAAAAAAAAAAAAAD////////wAAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//////gAAAAAAAAAAAAP////4AfwAAAAAAAA',
  'AAAAAAA////////+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/////8AAAAAAAAAAAAAD////+AD8AAAAAAAAAAAAAAAf////////gAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAB/////8AAAAAAAAAAAAAA/////AA/AAAAAAAAAAAAAAAH////////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAf////8AAAAAAAAAAAAAAP////gAPgAAAAAAAAAAAAAAB/////////gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH/////AAAAAAAAAAAAAA',
  'B////gAAAAAAAAAAAAAAAAAAP////////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/////gAAAAAAAAAAAAAAf///4AAAAAAAAAAAAAAAAA',
  'AH/////////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf////4AAAAAAAAAAAAAAH///+AAAAAAAAAAAAAAAAAAA/////////wAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAH////+AAAAAAAAAAAAAAA////gAAAAAAAAAAAAAAAAAAP////////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//',
  '///gAAAAAAAAAAAAAAH///wAAAAAAAAAAAAAAAAAAB/////////gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/////wAAAAAAAAAAAAAAB///4',
  'AAAAAAAAAAAAAAAAAAAf////////4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP////4AAAAAAAAAAAAAAAP//8AAAAAAAAAAAAAAAAAAAH///',
  '/////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD////+AAAAAAAAAAAAAAAB///AAAAAAAAAAAAAAAAAAAA/////////AAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAA/////AAAAAAAAAAAAAAAAf//gAAAAAAAAAAAAAAAAAAAP////////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP////AAA',
  'AAAAAAAAAAAAAD//wAAAAAAAAAAAAAAAAAAAD//+D////4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD////wAAAAAAAAAAAAAAAB//4AAAAAA',
  'AAAAAAAAAAAAAA//4AP///+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA////4AAAAAAAAAAAAAAAAP/4AAAAAAAAAAAAAAAAAAAAP/4AB////',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf///8AAAAAAAAAAAAAAAAD8AAAAAAAAAAAAAAAAAAAAAH/AAAN///gAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAH///eAAAAAAAAAAAAAAAAAYAAAAAAAAAAAAAAAAAAAAAAeAAABf//4AAAACAAAAAAAAAAAAAAAAAAAAAAAAAAB///4AAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//8AAAAAwAAAAAAAAAAAAAAAAAAAAAAAAAA///+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAP//AAAAAGAAAAAAAAAAAAAAAAAAAAAAAAAAP///gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//wAAAAA',
  'wAAAAAAAAAAAAAAAAAAAAAAAAAH///4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/4AAAAAOQAAAAAAAAAAAAAAAAAAAAA',
  'AAAB///8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB7wAAAAAD8AAAAAAAAAAAAAAAAAAAAAAAAAf//AAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAB+AAAAAAAAAAAAAAAAAAAAAAAAAH//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAfAAAAAAAAAAAAAAAAAAAAAAAAAB//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgAAAA',
  'AAAAAAAAAAAAAAAAAAAAAf/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AAAAAH4AAAAAAAAAAAAAAAAAAAAAAAAAP/',
  '8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgAAAADwAAAAAAAAAAAAAAAAAAAAAAAAAD//wAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAB4AAAAB4AAAAAAAAAAAAAAAAAAAAAAAAAAv/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAcAAAAA8AAAAAAAAAAAAAAAAAAAAAAAAAAD/8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAAAAAAAAAA',
  'AAAAAAAAAAAAAAAD/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAAAAAAAAAAAAAAAAAAAAAAAAAA/+AAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfgAAAAAAAAAAAAAAAAAAAAAAAAAAf/AAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAH4AAAAAAAAAAAAAAAAAAAAAAAAAAH/4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAYAAAAAAAAAAAAAAAAAAAAAAAAAAB//gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAA//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/4AAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABw',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAH/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAB/wAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf+AAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD7gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAB/4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'H+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB4AAAAAAAAAAAAA',
  'AAAAAAAAAAAAAA4AAAAAAAAAAHAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AAAAAAAAAAAAAAAAAAAAAAAAAAD/wAAAAAAE',
  'AAH8B/ACGP/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AAAAAAAAAAAAAAAAAAAAAAAAAAH//AAAAAH//5///////////8AAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAOAAAAAAAAAAAAAAAAAAAAAAAAAA/////8AAH///////////////gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AADwAAAAAAAAAAAAAAAAAAAAAADAH//////gAP////////////////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA5/AAAAAAAAAAAAAAAAAAA',
  'AAAD/P//////4AP//////////////////gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/4AAAAAAAAAAAAAAAAwG/4AP////////8B/////////',
  '///////////gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//AAAAAAAAAAAAAAAD///////////////A//////////////////////wAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAP+/4AAAAAAAAAAAPf/////////////////w///////////////////////4AAAAAAAAAAAAAAAAAAAA/4AAAAH/v+A',
  'AAAAAAAAAAH//////////////////8f///////////////////////AAAAAAAAAAAAAAAAAAAAfwAMAAAAH/gAAAAAAAAAAP////////////',
  '///////////////////////////////AAAAAAAAAAAAAAAwwAAAH////5+H//8AAAAAAAAAAf///////////////////////////////////',
  '////////gAAAAAAAAAAAAAABP/4AA/////////+AAAAAAAAAAH///////////////////////////////////////////AAAAAAAAAAAAD//',
  '/////Bh////////8AAAAAAAAAAD///////////////////////////////////////////AAAAAAAAAAAP//////////////////8AAAAAAA',
  'AAAf///////////////////////////////////////////AAAAAAAAAAAD/////////////////+AAAAAAAAAAf////////////////////',
  '////////////////////////gAAAAAAAAQAf////////////////+AAAAAAAAAAH////////////////////////////////////////////',
  '/4AAAAAAAAH///////////////////4AAAAAAAAAf//////////////////////////////////////////////AAAAAAAHw////////////',
  '///////AAAAAAD/AB///////////////////////////////////////////////+AAAAAAA+B//////////////////wAAAAAD/wAf/////',
  '/////////////////////////////////////////8AAAAAAAAAAB////////////////+AAAGAD/+AAA///////////////////////////',
  '//////////////////gAAAAAAAAAAAP/////////////////gD/gH/8AAAf////////////////////////////////////////////4AAAA',
  'AAAAAD////////////////////4AAAAAA///////////////////////////////////////////////+AAAAAAAAAAP////////////////',
  '/////4AD//////////////////////////////////////////////////4AAAAAAAAAA//////////////////////w////////////////',
  '////////////////////////////////////4AAAAAAAAAP/////////////////////////////////////////////////////////////',
  '//////////////8AAAQ/AAAAf////////////////////////////////////////////////////////////////////////////AD///4A',
  'AAAP///////////////////////////////////////////////////////////////////////////////////h////////////////////',
  '////////////////////////////////////////////////////////////////////////////////////////////////////////////',
  '////////////////////////////////////////////////////////////////////////////////////////////////////////////',
  '////////////////////////////////////////////////////////////////////////////////////////////////////////////',
  '////////////////////////////////////////////////////////////////////////////////////////////////////////////',
  '////////////////////////////////////////////////////////////////////////////////////////////////////////////',
  '////////////////////////////////////////////////////////////////////////////////////////////////////////////',
  '/////////////////////////////w=='
].join('');

const LAND = (() => {
  const bin = atob(LAND_B64);
  const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a;
})();

function landAt(lon, lat) {
  let x = Math.floor((lon + 180) / 360 * LAND_W);
  let y = Math.floor((90 - lat) / 180 * LAND_H);
  x = ((x % LAND_W) + LAND_W) % LAND_W;
  if (y < 0) y = 0;
  else if (y >= LAND_H) y = LAND_H - 1;
  const i = y * LAND_W + x;
  return (LAND[i >> 3] >> (7 - (i & 7))) & 1;
}

function landSoft(lon, lat) {
  const d = 360 / LAND_W;
  return (landAt(lon, lat) * 4 + landAt(lon + d, lat) + landAt(lon - d, lat) +
          landAt(lon, lat + d) + landAt(lon, lat - d)) / 8;
}
return { LAND_W, LAND_H, landAt, landSoft };
})();

// hero-eclipse.js
const module23 = (() => {

const { landSoft } = module22;
const { createLoop, clamp01, smooth, hash } = module14;
const { ECLIPSE: S } = module15;

const NOISE = `
float hash3(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise3(vec3 x){
  vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);
}`;

const RIM_VERT = 'varying vec2 vP; uniform vec2 uCenter,uSpan; void main(){ vP=uv*uSpan-uCenter; gl_Position=vec4(position.xy,0.,1.); }';

// vP is measured in planet radii from its centre, y up.
const RIM_FRAG = NOISE + `
varying vec2 vP;
uniform float uTime,uPower,uBeat,uShock,uPx;
uniform vec2 uLight;
void main(){
  float r = length(vP), d = r-1.;
  vec3 c = vec3(.0039,.0235,.098)*mix(1.,.55,smoothstep(0.,-.3,d));
  if (r > .7) {
    vec2 dir = vP/r;
    float facing = clamp(.5+.5*dot(dir,uLight),0.,1.);
    float lit = pow(facing,3.2), wide = pow(facing,1.5)*smoothstep(-.35,.45,dir.y);
    float line = exp(-abs(d)/(uPx*(.7+2.1*lit)));
    if (d > 0.) {
      float veil = noise3(vec3(dir*3.2, d*1.6-uTime*.07));
      float rays = noise3(vec3(dir*17., d*.7-uTime*.11));
      float flow = .62+.5*veil+.42*(rays-.5)*smoothstep(0.,.12,d);
      float swell = 1.+.55*uBeat;
      c += uPower*flow*swell*( vec3(.30,.74,1.)*exp(-d*46.)*(.12*wide+1.15*lit)
         + vec3(.13,.40,.95)*exp(-d*(13.-3.*uBeat))*(.10*wide+.62*lit)
         + vec3(.07,.17,.50)*exp(-d*3.4)*(.22*wide+.55*lit) );
      float shell = (d-uShock*.55)*26.;
      c += uPower*vec3(.16,.36,.85)*exp(-shell*shell)*.16*(1.-uShock)*wide*step(.001,uShock);
    } else {
      c += uPower*( vec3(.22,.60,1.)*exp(d*70.)*.75*lit + vec3(.05,.13,.36)*exp(d*9.)*.42*wide );
    }
    c += uPower*mix(vec3(.16,.52,1.),vec3(.92,.98,1.),smoothstep(.25,.95,lit))*line*(.20*wide+2.1*lit);
    vec2 q = vP-uLight;
    float along = dot(q,vec2(uLight.y,-uLight.x)), out_ = dot(q,uLight);
    float spot = .0013/(dot(q,q)+.00045);
    float flare = exp(-abs(out_)*95.)*exp(-abs(along)*7.);
    c += uPower*(1.+.7*uBeat)*(vec3(.40,.62,1.)*spot*.85 + vec3(.30,.58,1.)*flare*.9);
  }
  c = vec3(1.)-exp(-c*1.25);
  // A little noise hides the bands in the dark blues.
  c += (fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.;
  gl_FragColor = vec4(c,1.);
}`;

const DOT_VERT = NOISE + `
attribute vec4 aSeed; attribute float aLand;
uniform mat3 uTurn; uniform vec2 uCenter,uSpan,uLight,uMouse;
uniform vec4 uBeats[${S.beatSlots}];   // age, strength, direction x, y
uniform float uTime,uIntro,uLeave,uSize,uPower;
varying vec4 vColor;
void main(){
  vec3 n = uTurn*position;
  vec2 edge = normalize(n.xy+1e-5);
  // How far this dot can travel: most stay near the rim, a few cross the sky.
  float reach = .015+.10*aSeed.x*aSeed.x+1.7*pow(aSeed.y,6.);
  float rim = exp(-n.z*n.z*9.);
  float lift = .013*rim*pow(noise3(vec3(edge*5.,uTime*.55)),3.)*(1.+2.*aSeed.x);
  for (int i=0;i<${S.beatSlots};i++) {
    vec4 b = uBeats[i];
    float age = b.x-.45*aSeed.w-.25*(1.-dot(edge,b.zw));
    if (age<=0.) continue;
    float life = 2.8+3.2*aSeed.z;
    float aim = .35+.65*max(dot(edge,b.zw),0.);
    lift += b.y*aim*reach*(1.-exp(-age*3.4))*(1.-smoothstep(.22*life,life,age));
  }
  float gather = smoothstep(0.,1.,uIntro*1.5-.5*aSeed.w);
  lift += (1.-gather)*(.12+1.5*aSeed.z*aSeed.z);
  lift += uLeave*(reach*1.6+.35*aSeed.z*aSeed.z);
  vec2 away = n.xy*(1.+lift)-uMouse;
  lift += .16*exp(-dot(away,away)*26.)*rim*(.3+aSeed.x);
  // Loose dots curl a little around the planet, so they return on a spiral.
  float curl = (aSeed.x-.35)*.42*min(lift,1.2)+.05*lift*sin(uTime*.4+aSeed.w*40.);
  float cs=cos(curl), sn=sin(curl);
  vec2 p = mat2(cs,sn,-sn,cs)*n.xy*(1.+lift);
  float r = length(p);
  float free = smoothstep(.995,1.012,r);
  float lit = .5+.5*dot(edge,uLight); lit *= lit;
  // On the planet: only the rim catches light. In the sky: every dot does.
  float face = clamp(n.z,0.,1.);
  float body = step(0.,n.z)*pow(1.-face,3.6)*(.10+.42*aLand)*(.25+1.1*lit);
  float sky = (.30+.75*lit)*(.45+.55*aSeed.w)/(1.+1.1*max(r-1.,0.));
  sky *= .78+.22*sin(uTime*(1.+aSeed.x)+aSeed.w*50.);
  float a = mix(body,sky,free)*uPower;
  vec3 near = vec3(.66,.86,1.), far = mix(vec3(.27,.71,1.),vec3(.45,.58,.95),aSeed.z);
  vColor = vec4(mix(near,far,smoothstep(1.02,1.35,r)),a);
  gl_PointSize = uSize*(.75+.75*aSeed.w)*(1.+.9*free*aSeed.x);
  gl_Position = a<.004 ? vec4(2.,2.,2.,1.) : vec4((p+uCenter)/uSpan*2.-1.,0.,1.);
}`;

const DOT_FRAG = `
varying vec4 vColor;
void main(){
  float d = length(gl_PointCoord-.5)*2.;
  float a = (1.-smoothstep(.55,1.,d))*vColor.a;
  gl_FragColor = vec4(vColor.rgb*a,1.);
}`;

function buildDots(THREE) {
  const pos = [], seed = [], land = [];
  for (let row = 0; row < S.rows; row++) {
    const lat = ((row + 0.5) / S.rows) * Math.PI;
    const count = Math.max(6, Math.round(S.rows * 2 * Math.sin(lat)));
    for (let k = 0; k < count; k++) {
      const lon = ((k + (row % 2) / 2) / count) * Math.PI * 2;
      pos.push(Math.sin(lat) * Math.sin(lon), Math.cos(lat), Math.sin(lat) * Math.cos(lon));
      let degrees = (lon * 180) / Math.PI;
      if (degrees > 180) degrees -= 360;
      land.push(landSoft(degrees, 90 - (lat * 180) / Math.PI));
      const i = pos.length;
      seed.push(hash(i), hash(i + 1e6), hash(i + 2e6), hash(i + 3e6));
    }
  }
  // Shuffled, so a slow device can draw the first half and keep the whole planet.
  const order = land.map((_, i) => i).sort((a, b) => hash(a + 4e6) - hash(b + 4e6));
  const pick = (from, size) => new THREE.Float32BufferAttribute(
    order.flatMap((i) => from.slice(i * size, i * size + size)), size);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', pick(pos, 3));
  g.setAttribute('aSeed', pick(seed, 4));
  g.setAttribute('aLand', pick(land, 1));
  return g;
}

function initHeroEclipse() {
  const holder = document.getElementById('hero-canvas');
  const hero = holder?.closest('.hero');
  const THREE = globalThis.THREE;
  if (!hero || !THREE) return null;

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false }); } catch { return null; }
  renderer.autoClear = false;
  holder.appendChild(renderer.domElement);

  const v2 = (x = 0, y = 0) => new THREE.Vector2(x, y);
  const shared = {
    uTime: { value: 0 }, uPower: { value: 0 }, uLight: { value: v2(0, 1) },
    uCenter: { value: v2() }, uSpan: { value: v2(1, 1) },
  };
  const rim = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { ...shared, uBeat: { value: 0 }, uShock: { value: 0 }, uPx: { value: 0.002 } },
    vertexShader: RIM_VERT, fragmentShader: RIM_FRAG, depthTest: false, depthWrite: false,
  }));
  const beats = Array.from({ length: S.beatSlots }, () => new THREE.Vector4(-1, 0, 0, 1));
  const dots = new THREE.Points(buildDots(THREE), new THREE.ShaderMaterial({
    uniforms: {
      ...shared, uTurn: { value: new THREE.Matrix3() }, uBeats: { value: beats },
      uIntro: { value: 0 }, uLeave: { value: 0 }, uSize: { value: 2 }, uMouse: { value: v2(9, 9) },
    },
    vertexShader: DOT_VERT, fragmentShader: DOT_FRAG,
    blending: THREE.AdditiveBlending, transparent: true, depthTest: false, depthWrite: false,
  }));
  rim.frustumCulled = dots.frustumCulled = false;
  dots.renderOrder = 1;
  const scene = new THREE.Scene().add(rim, dots);
  const camera = new THREE.Camera();

  const inner = hero.querySelector('.hero__inner'), copy = hero.querySelector('.hero__copy');
  let width = 0, height = 0, radius = 1, quality = S.maxPixelRatio;
  function layout() {
    width = holder.clientWidth; height = holder.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1, quality);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    // The planet keeps the place and size it had in the picture, but its edge
    // always clears the title (a two-line title on a phone would cross it).
    radius = height * S.radius;
    const title = inner.offsetTop + copy.offsetTop;
    const top = Math.min(S.top, (title - S.clear) / height);
    shared.uSpan.value.set(width / radius, height / radius);
    shared.uCenter.value.set(width / 2 / radius, (height * (1 - top) - radius) / radius);
    rim.material.uniforms.uPx.value = 1.15 / radius;
    dots.material.uniforms.uSize.value = ratio * Math.max(1.7, Math.min(2.5, radius / 260));
  }

  // Pointer in planet radii. Far away = no pointer.
  const pointer = { x: 9, y: 9, lean: 0, clicks: [] };
  const locate = (event) => {
    const box = holder.getBoundingClientRect();
    return [(event.clientX - box.left) / radius - shared.uCenter.value.x,
      (box.bottom - event.clientY) / radius - shared.uCenter.value.y];
  };
  hero.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') [pointer.x, pointer.y] = locate(event);
  }, { passive: true });
  hero.addEventListener('pointerleave', () => { pointer.x = pointer.y = 9; });
  hero.addEventListener('pointerdown', (event) => {
    if (event.target.closest('a, button')) return;
    const [x, y] = locate(event), length = Math.hypot(x, y) || 1;
    pointer.clicks.unshift({ at: loop.time, x: x / length, y: y / length });
    pointer.clicks.length = Math.min(pointer.clicks.length, 2);
  }, { passive: true });

  function beatAt(n) {
    const angle = (hash(n + 77) - 0.5) * Math.PI * 1.15;
    return { at: S.introSec * 0.8 + n * S.beatSec, power: S.pattern[n % S.pattern.length], x: Math.sin(angle), y: Math.cos(angle) };
  }

  const turn = new THREE.Matrix4(), tilt = new THREE.Matrix4();
  function draw(t, dt) {
    if (!width) return;
    const intro = loop?.reduced ? 1 : clamp01(t / S.introSec);
    shared.uTime.value = t;
    shared.uPower.value = smooth((intro - 0.12) / 0.75);

    const goal = pointer.x < 5 ? Math.max(-0.4, Math.min(0.4, pointer.x * 0.35)) : 0;
    pointer.lean += (goal - pointer.lean) * Math.min(1, dt * 1.6);
    const light = S.drift * Math.sin(t * 0.17) + pointer.lean;
    shared.uLight.value.set(Math.sin(light), Math.cos(light));

    const now = Math.floor((t - S.introSec * 0.8) / S.beatSec);
    const list = pointer.clicks.map((c) => ({ ...c, power: 0.9 }));
    for (let n = now; n >= 0 && list.length < S.beatSlots; n--) list.push(beatAt(n));
    let glow = 0, shock = 0;
    beats.forEach((slot, i) => {
      const b = list[i], age = b ? t - b.at : -1;
      slot.set(age, b?.power ?? 0, b?.x ?? 0, b?.y ?? 1);
      if (age < 0) return;
      glow = Math.max(glow, b.power * Math.exp(-age * 1.5) * smooth(age / 0.16));
      if (b.power > 0.6 && age < 2.6) shock = Math.max(shock, 1 - (1 - age / 2.6) ** 2);
    });
    rim.material.uniforms.uBeat.value = glow;
    rim.material.uniforms.uShock.value = shock;

    const u = dots.material.uniforms;
    u.uIntro.value = intro;
    u.uLeave.value = smooth((scrollY / height - 0.15) / 0.85) * S.leave;
    u.uMouse.value.set(pointer.x, pointer.y);
    turn.makeRotationY(t * S.spin + 0.6);
    tilt.makeRotationFromEuler(new THREE.Euler(0.5, 0, -0.25));
    u.uTurn.value.setFromMatrix4(tilt.multiply(turn));

    renderer.render(scene, camera);
  }

  const loop = createLoop(hero, draw, {
    still: 9.2,
    onSlow() {
      quality = 1;
      dots.geometry.setDrawRange(0, dots.geometry.attributes.position.count >> 1);
      layout();
    },
  });
  layout();
  loop.redraw();
  holder.classList.add('is-ready');
  hero.dataset.scene = 'ready';
  new ResizeObserver(() => {
    if (holder.clientWidth !== width || holder.clientHeight !== height) { layout(); loop.redraw(); }
  }).observe(holder);
  return loop;
}
return { initHeroEclipse };
})();

// ../config/network-globe.js
const module24 = (() => {

const REF = {
  width: 1138,
  height: 720,
  globeTop: 108,
  globeBottom: 566,
};

const FILL = 0.74;

const CAMERA = { fov: 22, near: 0.02, far: 60 };

const SPHERE = {
  spacing: 0.0066,
  meridians: 384,

  lon0: 8,

  jitterSeed: 7,
};

const SHADING = {
  rimPow: 3.0,
  rimA: 0.5,
  rimB: 0.3,
  backMul: 0.11,

  gain: 1.2,
  light: [0.16, 0.22, 0.96],
  seaDim: 0.24,
  ptLand: 2.45,
  ptSea: 1.25,
  rimLight: 0.9,
  colDeep: [0.4, 0.5, 0.9],
  colHot: [0.5, 0.6, 0.9],
};

const MOTION = {
  tiltZ: -0.25,
  tiltX: 0.5,
  tiltY: 0.0,

  spin: 0.21,
  maxDeltaSec: 0.05,
};

const ARCS = {
  gain: 1.55,
  base: 0.40,
  tail: 5.5,
  speed: 0.34,
  dim: [0.2, 0.2, 0.2],
  lit: [0.0, 0.3, 1.0],
  segments: 48,
};

const CITIES = {
  size: 6.0,
  gain: 8.0,
  count: 92,

  hubBias: 0.65,
  hubRadiusDeg: 14.0,
};

const POST = {
  exposure: 1.5,
  bloom: 0.8,
  bloomThreshold: 0.8,
  grain: 0.020,

  mips: 2,
  maxPixelRatio: 2,
};

const CLUSTER_BY_CATEGORY = {
  gaming: 1,
  entertainment: 2,
  beyond: 3,
};

const DEFAULT_CLUSTER = 1;

const DENSE_HUBS = [
  [-74.0, 40.7], [-118.2, 34.0], [-87.6, 41.9], [-122.4, 37.8], [-96.8, 32.8],
  [-80.2, 25.8], [-122.3, 47.6], [-79.4, 43.7], [-99.1, 19.4], [-71.1, 42.4],
  [-0.1, 51.5], [2.3, 48.9], [13.4, 52.5], [4.9, 52.4], [8.7, 50.1],
  [9.2, 45.5], [-3.7, 40.4], [18.1, 59.3], [21.0, 52.2], [14.4, 50.1],
  [139.7, 35.7], [127.0, 37.6], [121.5, 31.2], [114.2, 22.3], [103.8, 1.4],
  [72.9, 19.1], [77.2, 28.6], [55.3, 25.2], [151.2, -33.9], [144.9, -37.8],
  [-46.6, -23.5], [-58.4, -34.6], [-70.6, -33.4], [-74.1, 4.7],
  [28.0, -26.2], [31.2, 30.0], [36.8, -1.3], [3.4, 6.5],
];
return { REF, FILL, CAMERA, SPHERE, SHADING, MOTION, ARCS, CITIES, POST, CLUSTER_BY_CATEGORY, DEFAULT_CLUSTER, DENSE_HUBS };
})();

// ../data/clusters.js
const module25 = (() => {

const { landAt } = module22;
const { DENSE_HUBS, CITIES } = module24;

function createRng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleNearHub(hub, radiusDeg, rng) {
  for (let i = 0; i < 35; i++) {
    const r = Math.pow(rng(), 0.65) * radiusDeg;
    const ang = rng() * Math.PI * 2;
    let lon = hub[0] + r * Math.cos(ang);
    let lat = hub[1] + r * Math.sin(ang);
    if (lat > 75) lat = 75;
    if (lat < -55) lat = -55;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
    if (landAt(lon, lat) === 1) return [lon, lat];
  }
  return [hub[0], hub[1]];
}

function sampleContinentalLand(rng) {
  for (let i = 0; i < 90; i++) {
    const lon = rng() * 360 - 180;
    const lat = rng() * 128 - 54;
    if (landAt(lon, lat) === 1) return [lon, lat];
  }
  return [0, 25];
}

function sphericalDist(c1, c2) {
  const lon1 = (c1[0] * Math.PI) / 180;
  const lat1 = (c1[1] * Math.PI) / 180;
  const lon2 = (c2[0] * Math.PI) / 180;
  const lat2 = (c2[1] * Math.PI) / 180;
  const dlat = lat2 - lat1;
  const dlon = lon2 - lon1;
  const a =
    Math.sin(dlat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dlon / 2) ** 2;
  return 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function generateCluster(seed) {
  const rng = createRng(seed * 48271 + 1013904223);
  const cities = [];

  for (let i = 0; i < CITIES.count; i++) {
    if (rng() < CITIES.hubBias) {
      const hub = DENSE_HUBS[Math.floor(rng() * DENSE_HUBS.length)];
      cities.push(sampleNearHub(hub, CITIES.hubRadiusDeg, rng));
    } else {
      cities.push(sampleContinentalLand(rng));
    }
  }

  const routes = [];
  const seen = new Set();
  const addRoute = (u, v) => {
    if (u === v) return;
    const key = u < v ? `${u}-${v}` : `${v}-${u}`;
    if (seen.has(key)) return;
    seen.add(key);
    routes.push([u, v]);
  };

  for (let u = 0; u < CITIES.count; u++) {
    const near = [];
    for (let v = 0; v < CITIES.count; v++) {
      if (u !== v) near.push({ idx: v, d: sphericalDist(cities[u], cities[v]) });
    }
    near.sort((a, b) => a.d - b.d);

    if (near.length > 0 && near[0].d < 0.65 && rng() > 0.15) addRoute(u, near[0].idx);
    if (near.length > 1 && near[1].d < 0.90 && rng() > 0.40) addRoute(u, near[1].idx);
    if (rng() < 0.08) {
      const mid = near.filter((x) => x.d > 1.2 && x.d < 2.3);
      if (mid.length) addRoute(u, mid[Math.floor(rng() * mid.length)].idx);
    }
  }

  return { cities, routes };
}

const cache = new Map();

function getCluster(seed) {
  if (!cache.has(seed)) cache.set(seed, generateCluster(seed));
  return cache.get(seed);
}
return { createRng, generateCluster, getCluster };
})();

// globe.js
const module26 = (() => {

const { landSoft } = module22;
const { getCluster, createRng } = module25;
const {
  REF, FILL, CAMERA, SPHERE, SHADING, MOTION, ARCS, CITIES, POST,
  CLUSTER_BY_CATEGORY, DEFAULT_CLUSTER,
} = module24;
const { prefersReducedMotion } = module2;
const { createLoop, clamp01, smooth, hash } = module14;
const { GLOBE: S } = module15;

const COMMON = `
uniform float uStreak;
vec4 streak(vec4 mv, float amt){ mv.xy += mv.xy * amt; return mv; }
`;

const GLOBE_VERT = COMMON + `
attribute vec3 aN; attribute float aR; attribute float aL;
uniform float uSizeL,uSizeS,uCamD,uRimPow,uRimA,uRimB,uBackMul,uSeaDim,uRimLight,uTime;
uniform vec3 uLight;
uniform vec4 uHits[${S.waves}];   // place on the unit sphere, age
uniform float uGather;
varying float vI; varying float vR; varying float vLand; varying float vHit;
void main(){
  // Loose dots drift outside the sphere, then settle from the top down.
  float at = .34*(.5-.5*aN.y)+.26*aR;
  float u = clamp((uGather-at)/.40,0.,1.);
  float loose = 1.-u*u*(3.-2.*u);
  float pass = (uGather-at-.26)*9.;
  float front = exp(-pass*pass)*step(uGather,.999);
  float swirl = loose*(.5*aR-.1);
  vec3 q = position*(1.+loose*(.06+.5*aR*aR));
  q.xz = mat2(cos(swirl),sin(swirl),-sin(swirl),cos(swirl))*q.xz;
  float hit = 0.;
  for (int i=0;i<${S.waves};i++) {
    float age = uHits[i].w/${S.waveSec.toFixed(2)};
    if (age<=0. || age>=1.) continue;
    float away = acos(clamp(dot(aN,uHits[i].xyz),-1.,1.));
    float crest = (away-${S.waveReach.toFixed(3)}*age*(1.36-.36*age))/${S.waveWidth.toFixed(3)};
    hit = max(hit, exp(-crest*crest*3.)*(1.-age*age)*min(1.,age/.1));
  }
  vHit = hit*(1.-.5*loose);
  vec4 mv = modelViewMatrix * vec4(q*(1.+.012*hit),1.0);
  vec3 nv = normalize(normalMatrix * aN);
  vec3 vd = normalize(-mv.xyz);
  float face = dot(nv,vd);
  if (face < -0.2) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float rim  = clamp(1.0 - abs(face), 0.0, 1.0);
  float back = mix(uBackMul, 1.0, smoothstep(-0.06, 0.22, face));
  float lit  = 0.46 + 0.54*max(dot(nv,uLight),0.0);
  lit += uRimLight * pow(rim, 6.0);
  float tw   = 0.76 + 0.36*sin(aR*97.3 + uTime*0.85);
  vI = (uRimB + uRimA*pow(rim,uRimPow)) * lit * back * (0.52+0.96*aR) * tw;
  vI *= mix(uSeaDim, 1.0, aL);
  vI /= (1.0 + 0.85*uStreak);
  vI = vI*(1.-.45*loose)*(1.+1.3*front) + hit*smoothstep(.12,.62,face)*(.18+.82*aL)*(.5+.7*aR)*${S.wave.toFixed(2)};
  vLand = aL; vR = aR;
  float persp = pow(clamp(uCamD / max(-mv.z, 0.05), 0.15, 8.0), 0.35);
  gl_PointSize = clamp(mix(uSizeS, uSizeL, aL) * (0.82 + 0.40*aR) * (1.+.55*hit+.5*front) * persp, 0.8, 15.0);
  mv = streak(mv, uStreak);
  gl_Position = projectionMatrix * mv;
  // Loose dots fade before the edge of the canvas cuts them.
  vec2 edge = abs(gl_Position.xy)/gl_Position.w;
  vI *= 1.-loose*smoothstep(.72,.98,max(edge.x,edge.y));
}`;

const GLOBE_FRAG = `
uniform float uGain,uAlpha; uniform vec3 uDeep,uHot;
varying float vI; varying float vR; varying float vLand; varying float vHit;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float a = 1.0 - smoothstep(0.58, 1.0, d);
  float m = clamp(vR*0.30 + vI*1.35 + vLand*0.46, 0.0, 1.0);
  vec3 c = mix(uDeep,uHot,m);
  c = mix(c,vec3(.20,.50,1.08),min(1.,vHit*1.2));
  gl_FragColor = vec4(max(c * a * vI * uGain * uAlpha, 0.0), 1.0);
}`;

const ARC_VERT = COMMON + `
attribute float aT; attribute float aPh; attribute float aSpark;
uniform float uTime,uBase,uTail,uSpeed;
varying float vI; varying float vHead;
void main(){
  vec4 mv = modelViewMatrix * vec4(position,1.0);
  vec3 cv = (modelViewMatrix * vec4(0.0,0.0,0.0,1.0)).xyz;
  float front = smoothstep(-0.18, 0.10, (mv.z - cv.z) / 0.5);
  float head = fract(uTime * uSpeed * (0.62 + 0.55*aPh) + aPh);
  float d = head - aT; d = d - floor(d);
  float trail = exp(-d * uTail);
  float ends = smoothstep(0.0, 0.05, aT) * smoothstep(1.0, 0.95, aT);
  float w = 0.45 + 0.85*fract(aPh*3.7);
  vHead = trail;
  vI = (uBase*w + trail*mix(.9,1.25,aSpark)) * ends * mix(0.06, 1.0, front);
  mv = streak(mv, uStreak);
  gl_Position = projectionMatrix * mv;
}`;

// The spark: a short tail of dots, largest just behind the head.
const SPARK_VERT = `
attribute vec3 aFrom; attribute vec3 aTo; attribute vec2 aRoute; attribute float aLag;
uniform float uTime,uSpeed,uPx;
varying float vI; varying float vLag;
void main(){
  float head = fract(uTime*uSpeed*(0.62+0.55*aRoute.x)+aRoute.x);
  float t = head-aLag*${S.sparkLength.toFixed(3)};
  float ang = acos(clamp(dot(aFrom,aTo),-1.,1.)), s = max(sin(ang),1e-4);
  vec3 p = (aFrom*sin((1.-t)*ang)+aTo*sin(t*ang))/s*.5*(1.+aRoute.y*sin(3.14159265*t));
  vec4 mv = modelViewMatrix*vec4(p,1.);
  vec3 cv = (modelViewMatrix*vec4(0.,0.,0.,1.)).xyz;
  float front = smoothstep(-.10,.10,(mv.z-cv.z)/.5);
  float size = min(aLag/.12,1.)*(1.-aLag);
  vLag = aLag;
  vI = (.25+.75*size)*(1.-aLag)*front*step(0.,t)*smoothstep(1.,.96,head);
  gl_PointSize = max(uPx*(.35+.65*size),1.);
  gl_Position = projectionMatrix*mv;
}`;
const SPARK_FRAG = `
uniform float uGain,uAlpha; varying float vI; varying float vLag;
void main(){
  float d = length(gl_PointCoord-.5)*2.;
  if (d>1.) discard;
  vec3 c = mix(vec3(.75,.92,1.),vec3(.08,.38,1.),min(1.,vLag*2.2));
  gl_FragColor = vec4(c*(1.-smoothstep(.45,1.,d))*vI*uGain*uAlpha,1.);
}`;

// A ring that opens where a spark lands, drawn flat on the surface.
const RING_VERT = `
attribute vec3 aSide; attribute vec3 aUp; attribute vec3 aAt; attribute vec2 aCorner; attribute float aAge;
varying vec2 vC; varying float vA; varying float vF;
void main(){
  vC = aCorner; vA = aAge;
  vec3 p = aAt*.504+(aSide*aCorner.x+aUp*aCorner.y)*${S.ringSize.toFixed(3)};
  vec4 mv = modelViewMatrix*vec4(p,1.);
  vec3 cv = (modelViewMatrix*vec4(0.,0.,0.,1.)).xyz;
  vF = smoothstep(.0,.2,(mv.z-cv.z)/.5);
  gl_Position = aAge<=0.||aAge>=1. ? vec4(2.,2.,2.,1.) : projectionMatrix*mv;
}`;
const RING_FRAG = `
uniform float uAlpha; varying vec2 vC; varying float vA; varying float vF;
void main(){
  float open = 1.-pow(max(1.-vA,0.),3.), r = length(vC);
  float off = (r-.12-.80*open)*22.;
  float ring = exp(-off*off)*(1.-open);
  float core = exp(-r*r*30.)*(1.-vA)*(1.-vA);
  gl_FragColor = vec4((vec3(.16,.50,1.)*ring*1.5+vec3(.35,.68,1.)*core*1.6)*vF*uAlpha,1.);
}`;

// The light behind the planet's edge, like the hero's eclipse.
const RIM_VERT = 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const RIM_FRAG = `
uniform float uAlpha,uEdge,uPx; varying vec2 vP;
void main(){
  float r = length(vP)/uEdge, d = r-1.;
  // Clamped: rounding can push this a hair outside 0..1, and pow() of a negative
  // number is not a number. The bloom then smears it into a black, blocky hole.
  float facing = clamp(.5+.5*dot(vP/max(length(vP),1e-5),normalize(vec2(.62,.78))),0.,1.);
  float lit = pow(facing,2.4)+.28*pow(1.-facing,5.);
  float line = exp(-abs(d)/uPx);
  float halo = d>0. ? exp(-d*15.)*.30+exp(-d*5.)*.10 : exp(d*26.)*.20;
  gl_FragColor = vec4((vec3(.34,.62,1.)*line*.75+vec3(.10,.27,.80)*halo)*(.10+lit)*uAlpha*${S.rim.toFixed(2)},1.);
}`;

const ARC_FRAG = `
uniform float uGain,uAlpha; uniform vec3 uDim,uLit;
varying float vI; varying float vHead;
void main(){
  vec3 c = mix(uDim, uLit, clamp(vHead*1.6, 0.0, 1.0));
  gl_FragColor = vec4(max(c * vI * uGain * uAlpha, 0.0), 1.0);
}`;

const CITY_VERT = COMMON + `
attribute float aR;
uniform float uPx,uCamD,uTime;
varying float vI;
void main(){
  vec4 mv = modelViewMatrix * vec4(position,1.0);
  vec3 cv = (modelViewMatrix * vec4(0.0,0.0,0.0,1.0)).xyz;
  float front = smoothstep(-0.06, 0.14, (mv.z - cv.z) / 0.5);
  float puls = 0.62 + 0.38*sin(uTime*1.6 + aR*39.1);
  vI = puls * mix(0.0, 1.0, front);
  float persp = pow(clamp(uCamD / max(-mv.z, 0.05), 0.2, 8.0), 0.30);
  gl_PointSize = clamp(uPx * persp, 1.0, 20.0);
  mv = streak(mv, uStreak);
  gl_Position = projectionMatrix * mv;
}`;

const CITY_FRAG = `
uniform float uGain,uAlpha; uniform vec3 uLit;
varying float vI;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float core = 1.0 - smoothstep(0.34, 0.62, d);
  float ring = (1.0 - smoothstep(0.0, 1.0, d)) * 0.30;
  gl_FragColor = vec4(max(uLit * (core + ring) * vI * uGain * uAlpha, 0.0), 1.0);
}`;

const QUAD_VERT = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.0,1.0); }';

const BRIGHT_FRAG = `
uniform sampler2D tD; uniform float uThr; uniform vec2 uTexel; varying vec2 vU;
void main(){
  vec3 s = texture2D(tD,vU+uTexel*vec2(-0.5,-0.5)).rgb + texture2D(tD,vU+uTexel*vec2(0.5,-0.5)).rgb
         + texture2D(tD,vU+uTexel*vec2(-0.5,0.5)).rgb  + texture2D(tD,vU+uTexel*vec2(0.5,0.5)).rgb;
  s *= 0.25;
  float l = max(s.r,max(s.g,s.b));
  if (!(l<1e4)) { s = vec3(0.); l = 0.; } // one bad pixel must not spread through the blur
  float k = max(l-uThr,0.0)/max(l,1e-4); k = clamp(k,0.0,1.0);
  gl_FragColor = vec4(s*k,1.0);
}`;

const BLUR_FRAG = `
uniform sampler2D tD; uniform vec2 uDir; varying vec2 vU;
void main(){
  vec3 c = texture2D(tD,vU).rgb*0.2270270;
  c += (texture2D(tD,vU+uDir*1.3846153).rgb + texture2D(tD,vU-uDir*1.3846153).rgb)*0.3162162;
  c += (texture2D(tD,vU+uDir*3.2307692).rgb + texture2D(tD,vU-uDir*3.2307692).rgb)*0.0702702;
  gl_FragColor = vec4(c,1.0);
}`;

const DOWN_FRAG = `
uniform sampler2D tD; uniform vec2 uTexel; varying vec2 vU;
void main(){
  vec3 s = texture2D(tD,vU+uTexel*vec2(-0.5,-0.5)).rgb + texture2D(tD,vU+uTexel*vec2(0.5,-0.5)).rgb
         + texture2D(tD,vU+uTexel*vec2(-0.5,0.5)).rgb  + texture2D(tD,vU+uTexel*vec2(0.5,0.5)).rgb;
  gl_FragColor = vec4(s*0.25,1.0);
}`;

const COMP_FRAG = `
uniform sampler2D tScene,tB0,tB1; uniform float uBloom,uExp,uGrain,uTime;
varying vec2 vU;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec3 c = texture2D(tScene,vU).rgb;
  vec3 b = texture2D(tB0,vU).rgb*0.65 + texture2D(tB1,vU).rgb*1.15;
  c += b * uBloom;
  c = vec3(1.0) - exp(-c*uExp);
  c = pow(max(c,0.0), vec3(0.95));
  float g = hash(vU*vec2(1920.0,1080.0)+fract(uTime)*vec2(17.3,29.7))-0.5;
  c += g * uGrain * (0.35 + 1.0*length(c));
  c = max(c,0.0);
  gl_FragColor = vec4(c, max(c.r,max(c.g,c.b)));
}`;

function buildSphere(THREE) {
  const R = 0.5;
  const SP = SPHERE.spacing;
  const rings = Math.max(24, Math.round((Math.PI * R) / SP));
  const rng = createRng(SPHERE.jitterSeed);
  const pos = [], nor = [], rnd = [], lnd = [];

  for (let j = 0; j < rings; j++) {
    const th = ((j + 0.5) / rings) * Math.PI;
    const sT = Math.sin(th), cT = Math.cos(th);
    const circ = 2 * Math.PI * R * sT;
    let nu = SPHERE.meridians;

    while (nu > 12 && circ / nu < SP * 0.6) nu >>= 1;
    const lat = 90 - (th * 180) / Math.PI;

    for (let k = 0; k < nu; k++) {
      const ph = (k / nu) * Math.PI * 2;
      const x = R * sT * Math.sin(ph);
      const y = R * cT;
      const z = R * sT * Math.cos(ph);
      let lon = (ph * 180) / Math.PI + SPHERE.lon0;
      if (lon > 180) lon -= 360;
      const L = landSoft(lon, lat);
      const r = rng();
      pos.push(x, y, z);
      nor.push(x / R, y / R, z / R);
      rnd.push(r);
      lnd.push(L);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aN', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aR', new THREE.Float32BufferAttribute(rnd, 1));
  g.setAttribute('aL', new THREE.Float32BufferAttribute(lnd, 1));
  return g;
}

function cityVec(c) {
  const lon = ((c[0] - SPHERE.lon0) * Math.PI) / 180;
  const lat = (c[1] * Math.PI) / 180;
  const cl = Math.cos(lat);
  return [cl * Math.sin(lon), Math.sin(lat), cl * Math.cos(lon)];
}

const liftOf = (angle) => 0.055 + 0.235 * (angle / Math.PI);
const phaseOf = (i, count) => i / count + ((i * 0.37) % 1);
const carriesSpark = (i) => hash(i + 31) < S.sparkShare;

function sparkRoutes({ cities, routes }) {
  return routes.flatMap(([from, to], i) => {
    if (!carriesSpark(i)) return [];
    const a = cityVec(cities[from]), b = cityVec(cities[to]);
    const angle = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
    return [{ a, b, phase: phaseOf(i, routes.length), lift: liftOf(angle) }];
  });
}

function buildSparks(THREE, list) {
  const from = [], to = [], route = [], lag = [];
  for (const { a, b, phase, lift } of list) {
    for (let k = 0; k < S.sparkDots; k++) {
      from.push(...a); to.push(...b); route.push(phase, lift); lag.push(k / S.sparkDots);
    }
  }
  const g = new THREE.BufferGeometry();
  const set = (name, data, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  set('position', from, 3); set('aFrom', from, 3); set('aTo', to, 3); set('aRoute', route, 2); set('aLag', lag, 1);
  return g;
}

function buildRings(THREE, list) {
  const at = [], side = [], up = [], corner = [], index = [];
  list.forEach(({ b }, i) => {
    const flat = Math.hypot(b[0], b[2]) || 1, s = [b[2] / flat, 0, -b[0] / flat];
    const n = [b[1] * s[2] - b[2] * s[1], b[2] * s[0] - b[0] * s[2], b[0] * s[1] - b[1] * s[0]];
    for (const c of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(...b); side.push(...s); up.push(...n); corner.push(...c); }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  const set = (name, data, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  set('position', at, 3); set('aAt', at, 3); set('aSide', side, 3); set('aUp', up, 3); set('aCorner', corner, 2);
  set('aAge', new Float32Array(list.length * 4), 1);
  g.setIndex(index);
  return g;
}

function buildArcs(THREE, cities, routes) {
  const R = 0.5, SEG = ARCS.segments;
  const pos = [], tt = [], ph = [], spark = [];

  for (let i = 0; i < routes.length; i++) {
    const a = cityVec(cities[routes[i][0]]);
    const b = cityVec(cities[routes[i][1]]);
    const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
    const ang = Math.acos(dot);
    const sa = Math.sin(ang);
    const lift = liftOf(ang), phase = phaseOf(i, routes.length), carries = carriesSpark(i) ? 1 : 0;
    let prev = null;

    for (let k = 0; k <= SEG; k++) {
      const t = k / SEG;
      const w1 = sa < 1e-4 ? 1 - t : Math.sin((1 - t) * ang) / sa;
      const w2 = sa < 1e-4 ? t : Math.sin(t * ang) / sa;
      const h = R * (1 + lift * Math.sin(Math.PI * t));
      const p = [
        (a[0] * w1 + b[0] * w2) * h,
        (a[1] * w1 + b[1] * w2) * h,
        (a[2] * w1 + b[2] * w2) * h,
      ];
      if (prev) {
        pos.push(prev[0], prev[1], prev[2], p[0], p[1], p[2]);
        tt.push(prev[3], t);
        ph.push(phase, phase);
        spark.push(carries, carries);
      }
      prev = [p[0], p[1], p[2], t];
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(tt, 1));
  g.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1));
  g.setAttribute('aSpark', new THREE.Float32BufferAttribute(spark, 1));
  return g;
}

function buildCityGeo(THREE, cities) {
  const pos = new Float32Array(cities.length * 3);
  const rr = new Float32Array(cities.length);
  for (let i = 0; i < cities.length; i++) {
    const v = cityVec(cities[i]);

    pos[i * 3] = v[0] * 0.503;
    pos[i * 3 + 1] = v[1] * 0.503;
    pos[i * 3 + 2] = v[2] * 0.503;
    rr[i] = i / cities.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aR', new THREE.BufferAttribute(rr, 1));
  return g;
}

const EXPO_KF = [
  [0.0, 0.86], [0.30, 0.94], [0.60, 1.06],
  [0.95, 1.12], [1.30, 1.06], [1.80, 1.00],
];

function keyframe(table, t) {
  const n = table.length;
  if (t <= table[0][0]) return table[0][1];
  if (t >= table[n - 1][0]) return table[n - 1][1];
  for (let i = 0; i < n - 1; i++) {
    if (t < table[i + 1][0]) {
      const a = table[i], b = table[i + 1];
      let f = (t - a[0]) / (b[0] - a[0]);
      f = f * f * (3 - 2 * f);
      return a[1] + (b[1] - a[1]) * f;
    }
  }
  return table[n - 1][1];
}

function alphaAt(t) {
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  return clamp01(t / 0.3) * (0.7 + 0.3 * clamp01((t - 0.25) / 0.75)) * keyframe(EXPO_KF, t);
}

const GLOBE_SPAN = REF.globeBottom - REF.globeTop;

function initNetworkGlobe() {
  const host = document.getElementById('network-globe');
  if (!host) return null;

  const THREE = globalThis.THREE;
  if (!THREE) return null;

  const reduced = prefersReducedMotion(); // one still frame, already gathered

  const canvas = document.createElement('canvas');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  host.appendChild(canvas);

  const HALF =
    renderer.capabilities.isWebGL2 || renderer.extensions.get('OES_texture_half_float')
      ? THREE.HalfFloatType
      : THREE.UnsignedByteType;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
  const globe = new THREE.Group();
  const spinner = new THREE.Group();
  globe.rotation.z = MOTION.tiltZ;
  globe.rotation.x = MOTION.tiltX;
  globe.add(spinner);
  scene.add(globe);

  const vec3 = (arr) => new THREE.Vector3().fromArray(arr);
  const col = (arr) => new THREE.Color().fromArray(arr);

  const hits = Array.from({ length: S.waves }, () => new THREE.Vector4(0, 1, 0, 0));
  const globeMat = new THREE.ShaderMaterial({
    uniforms: {
      uSizeL: { value: 4 }, uSizeS: { value: 2 }, uCamD: { value: 4 },
      uRimPow: { value: SHADING.rimPow },
      uRimA: { value: SHADING.rimA }, uRimB: { value: SHADING.rimB },
      uBackMul: { value: SHADING.backMul },
      uSeaDim: { value: SHADING.seaDim },
      uRimLight: { value: SHADING.rimLight },
      uGain: { value: SHADING.gain },
      uStreak: { value: 0 }, uTime: { value: 0 }, uAlpha: { value: 0 },
      uLight: { value: vec3(SHADING.light).normalize() },
      uGather: { value: 1 }, uHits: { value: hits },
      uDeep: { value: col(SHADING.colDeep) },
      uHot: { value: col(SHADING.colHot) },
    },
    vertexShader: GLOBE_VERT,
    fragmentShader: GLOBE_FRAG,
    blending: THREE.AdditiveBlending,
    depthTest: false, depthWrite: false, transparent: true,
  });

  const arcMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uAlpha: { value: 0 }, uGain: { value: ARCS.gain },
      uBase: { value: ARCS.base }, uTail: { value: ARCS.tail },
      uSpeed: { value: ARCS.speed }, uStreak: { value: 0 },
      uDim: { value: col(ARCS.dim) }, uLit: { value: col(ARCS.lit) },
    },
    vertexShader: ARC_VERT,
    fragmentShader: ARC_FRAG,
    blending: THREE.AdditiveBlending,
    depthTest: false, depthWrite: false, transparent: true,
  });

  const cityMat = new THREE.ShaderMaterial({
    uniforms: {
      uPx: { value: CITIES.size }, uCamD: { value: 4 }, uTime: { value: 0 },
      uAlpha: { value: 0 }, uGain: { value: CITIES.gain }, uStreak: { value: 0 },
      uLit: { value: col(ARCS.lit) },
    },
    vertexShader: CITY_VERT,
    fragmentShader: CITY_FRAG,
    blending: THREE.AdditiveBlending,
    depthTest: false, depthWrite: false, transparent: true,
  });

  const sphere = new THREE.Points(buildSphere(THREE), globeMat);
  sphere.frustumCulled = false;
  spinner.add(sphere);

  let cluster = getCluster(DEFAULT_CLUSTER);
  const arcs = new THREE.LineSegments(buildArcs(THREE, cluster.cities, cluster.routes), arcMat);
  arcs.frustumCulled = false;
  spinner.add(arcs);

  const cityDots = new THREE.Points(buildCityGeo(THREE, cluster.cities), cityMat);
  cityDots.frustumCulled = false;
  spinner.add(cityDots);

  const additive = (uniforms, vertexShader, fragmentShader) => new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
  });
  let routes = sparkRoutes(cluster);
  const sparks = new THREE.Points(buildSparks(THREE, routes), additive({
    uTime: arcMat.uniforms.uTime, uSpeed: { value: ARCS.speed }, uPx: { value: 4 },
    uGain: { value: S.spark }, uAlpha: { value: 0 },
  }, SPARK_VERT, SPARK_FRAG));
  const rings = new THREE.Mesh(buildRings(THREE, routes), additive({ uAlpha: { value: 0 } }, RING_VERT, RING_FRAG));
  const rim = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), additive({
    uAlpha: { value: 0 }, uEdge: { value: 0.5 }, uPx: { value: 0.004 },
  }, RIM_VERT, RIM_FRAG));
  sparks.frustumCulled = rings.frustumCulled = rim.frustumCulled = false;
  spinner.add(sparks, rings);
  scene.add(rim);

  // The previous category, kept while it fades out.
  const ownAlpha = (mat) => {
    const m = mat.clone();
    m.uniforms = { ...mat.uniforms, uAlpha: { value: 0 } };
    return m;
  };
  const oldArcs = new THREE.LineSegments(new THREE.BufferGeometry(), ownAlpha(arcMat));
  const oldDots = new THREE.Points(new THREE.BufferGeometry(), ownAlpha(cityMat));
  oldArcs.frustumCulled = oldDots.frustumCulled = oldArcs.visible = oldDots.visible = false;
  spinner.add(oldArcs, oldDots);

  let switchedAt = -Infinity, outLevel = 0;
  const fadeAt = (t) => reduced ? 1 : smooth((t - switchedAt) / S.switchSec);

  let activeSeed = DEFAULT_CLUSTER;

  function setCluster(seed) {
    if (!Number.isFinite(seed) || seed === activeSeed) return;
    activeSeed = seed;
    cluster = getCluster(seed);
    outLevel = fadeAt(loop.time);
    oldArcs.geometry.dispose(); oldArcs.geometry = arcs.geometry;
    oldDots.geometry.dispose(); oldDots.geometry = cityDots.geometry;
    switchedAt = loop.time;
    arcs.geometry = buildArcs(THREE, cluster.cities, cluster.routes);
    cityDots.geometry = buildCityGeo(THREE, cluster.cities);
    routes = sparkRoutes(cluster);
    sparks.geometry.dispose(); sparks.geometry = buildSparks(THREE, routes);
    rings.geometry.dispose(); rings.geometry = buildRings(THREE, routes);
    loop.redraw();
  }

  const quadScene = new THREE.Scene();
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  quadScene.add(quadMesh);

  const makeQuadMat = (fragmentShader, uniforms) =>
    new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD_VERT, fragmentShader,
      depthTest: false, depthWrite: false });

  const brightMat = makeQuadMat(BRIGHT_FRAG, {
    tD: { value: null }, uThr: { value: POST.bloomThreshold },
    uTexel: { value: new THREE.Vector2() },
  });
  const blurMat = makeQuadMat(BLUR_FRAG, {
    tD: { value: null }, uDir: { value: new THREE.Vector2() },
  });
  const downMat = makeQuadMat(DOWN_FRAG, {
    tD: { value: null }, uTexel: { value: new THREE.Vector2() },
  });
  const compMat = makeQuadMat(COMP_FRAG, {
    tScene: { value: null }, tB0: { value: null }, tB1: { value: null },
    uBloom: { value: POST.bloom }, uExp: { value: POST.exposure },
    uGrain: { value: POST.grain }, uTime: { value: 0 },
  });

  function pass(material, target) {
    quadMesh.material = material;
    renderer.setRenderTarget(target || null);
    renderer.clear(true, false, false);
    renderer.render(quadScene, quadCam);
  }

  const makeRT = (w, h) =>
    new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat, type: HALF,
      depthBuffer: false, stencilBuffer: false,
    });

  let rtScene = null;
  let mips = [];

  function allocTargets(w, h) {
    if (rtScene) {
      rtScene.dispose();
      mips.forEach((m) => { m.a.dispose(); m.b.dispose(); });
    }
    rtScene = makeRT(w, h);

    if (renderer.capabilities.isWebGL2 && 'samples' in rtScene) rtScene.samples = 2;
    mips = [];
    let mw = Math.floor(w / 2), mh = Math.floor(h / 2);
    for (let i = 0; i < POST.mips; i++) {
      mw = Math.max(2, Math.floor(mw / 2));
      mh = Math.max(2, Math.floor(mh / 2));
      mips.push({ a: makeRT(mw, mh), b: makeRT(mw, mh), w: mw, h: mh });
    }
  }

  let vw = 0, vh = 0, dpr = 1, scale = 1, camD = 0, quality = POST.maxPixelRatio;

  function layout() {
    const rect = host.getBoundingClientRect();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (w < 2 || h < 2) return false;

    vw = w; vh = h;
    dpr = Math.min(globalThis.devicePixelRatio || 1, quality);

    scale = (FILL * Math.min(w, h)) / GLOBE_SPAN;

    renderer.setPixelRatio(dpr);
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;

    const visible = vh / (GLOBE_SPAN * scale);
    camD = visible / (2 * Math.tan((CAMERA.fov * Math.PI) / 360));
    camera.updateProjectionMatrix();

    allocTargets(Math.round(vw * dpr), Math.round(vh * dpr));

    globeMat.uniforms.uSizeL.value = SHADING.ptLand * scale * dpr;
    globeMat.uniforms.uSizeS.value = SHADING.ptSea * scale * dpr;
    globeMat.uniforms.uCamD.value = camD;
    cityMat.uniforms.uPx.value = CITIES.size * scale * dpr;
    cityMat.uniforms.uCamD.value = camD;
    sparks.material.uniforms.uPx.value = S.sparkSize * scale * dpr;
    // The outline of a sphere seen in perspective is a little wider than its radius.
    rim.material.uniforms.uEdge.value = 0.5 / Math.sqrt(1 - (0.5 / camD) ** 2);
    rim.material.uniforms.uPx.value = 1.3 / (GLOBE_SPAN * scale * 0.5);
    return true;
  }

  // The planet leans towards the pointer, with a lag.
  let leanX = 0, leanY = 0, goalX = 0, goalY = 0;
  host.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const box = host.getBoundingClientRect();
    goalX = ((event.clientX - box.left) / box.width - 0.5) * S.lean;
    goalY = ((event.clientY - box.top) / box.height - 0.5) * S.lean * 0.6;
  }, { passive: true });
  host.addEventListener('pointerleave', () => { goalX = goalY = 0; });

  function gathered() {
    if (reduced) return 1;
    const box = host.getBoundingClientRect();
    return clamp01((innerHeight - box.top - box.height * 0.18) / (innerHeight * 0.62));
  }

  const spot = new THREE.Vector3();
  function land(t) {
    const ages = rings.geometry.attributes.aAge, fresh = [];
    routes.forEach(({ b, phase }, i) => {
      const rate = ARCS.speed * (0.62 + 0.55 * phase);
      const age = ((t * rate + phase) % 1) / rate; // seconds since this route's last landing
      const seen = t - age > 0 && t - age > switchedAt;
      for (let k = 0; k < 4; k++) ages.setX(i * 4 + k, seen ? age / S.ringSec : 0);
      if (!seen || age > S.waveSec) return;
      if (spot.fromArray(b).applyMatrix4(spinner.matrixWorld).z > 0.1) fresh.push({ b, age });
    });
    ages.needsUpdate = true;
    fresh.sort((x, y) => x.age - y.age);
    hits.forEach((slot, i) => (fresh[i] ? slot.set(...fresh[i].b, fresh[i].age) : slot.set(0, 1, 0, 0)));
  }

  let shown = 0;
  function draw(t, dt) {
    if (!camD && !layout()) return;

    camera.position.set(0, 0, camD);
    camera.lookAt(0, 0, 0);

    // Turns faster past the empty Pacific, slower over the continents.
    spinner.rotation.y = t * MOTION.spin - S.linger * Math.sin(t * MOTION.spin - 0.35);
    globe.rotation.z = MOTION.tiltZ;
    leanX += (goalX - leanX) * Math.min(1, dt * 3);
    leanY += (goalY - leanY) * Math.min(1, dt * 3);
    globe.rotation.y = MOTION.tiltY + leanX;
    globe.rotation.x = MOTION.tiltX + leanY;
    scene.updateMatrixWorld();
    land(t);

    // Follow the scroll, but never faster than the eye can.
    const target = gathered();
    shown = dt ? shown + Math.max(-dt * 1.4, Math.min(dt * 1.1, target - shown)) : target;
    globeMat.uniforms.uGather.value = shown;
    const settled = smooth((shown - 0.62) / 0.38), fade = fadeAt(t);

    const a = alphaAt(t);
    globeMat.uniforms.uAlpha.value = a;
    globeMat.uniforms.uTime.value = t;
    arcMat.uniforms.uAlpha.value = a * settled * fade;
    arcMat.uniforms.uTime.value = t;
    cityMat.uniforms.uAlpha.value = a * settled * fade;
    sparks.material.uniforms.uAlpha.value = rings.material.uniforms.uAlpha.value = a * settled * fade;
    rim.material.uniforms.uAlpha.value = a * smooth((shown - 0.3) / 0.6);
    const out = a * settled * outLevel * (1 - fade);
    oldArcs.material.uniforms.uAlpha.value = oldDots.material.uniforms.uAlpha.value = out;
    oldArcs.visible = oldDots.visible = out > 0;
    cityMat.uniforms.uTime.value = t;
    compMat.uniforms.uTime.value = t;

    renderer.setRenderTarget(rtScene);
    renderer.clear(true, true, true);
    renderer.render(scene, camera);

    brightMat.uniforms.tD.value = rtScene.texture;
    brightMat.uniforms.uTexel.value.set(2 / rtScene.width, 2 / rtScene.height);
    pass(brightMat, mips[0].a);

    for (let i = 0; i < mips.length; i++) {
      if (i > 0) {
        downMat.uniforms.tD.value = mips[i - 1].a.texture;
        downMat.uniforms.uTexel.value.set(1 / mips[i - 1].w, 1 / mips[i - 1].h);
        pass(downMat, mips[i].a);
      }
      blurMat.uniforms.tD.value = mips[i].a.texture;
      blurMat.uniforms.uDir.value.set(1 / mips[i].w, 0);
      pass(blurMat, mips[i].b);
      blurMat.uniforms.tD.value = mips[i].b.texture;
      blurMat.uniforms.uDir.value.set(0, 1 / mips[i].h);
      pass(blurMat, mips[i].a);
    }

    compMat.uniforms.tScene.value = rtScene.texture;
    compMat.uniforms.tB0.value = mips[0].a.texture;
    compMat.uniforms.tB1.value = mips[mips.length - 1].a.texture;
    pass(compMat, null);
  }

  const loop = createLoop(host, draw, { still: 3, onSlow() { quality = 1; layout(); } });
  layout();
  loop.redraw();
  host.dataset.globe = 'ready';
  new ResizeObserver(() => {
    const box = host.getBoundingClientRect();
    if (Math.round(box.width) !== vw || Math.round(box.height) !== vh) { layout(); loop.redraw(); }
  }).observe(host);

  const api = {
    setCategory(slug) { setCluster(CLUSTER_BY_CATEGORY[slug] ?? DEFAULT_CLUSTER); },
    seek: loop.seek,
  };
  globalThis.__networkGlobe = api; // modules/network-axes.js drives the categories
  return api;
}
return { initNetworkGlobe };
})();

// case-art.js
const module27 = (() => {

const { $, $$ } = module2;
const { createLoop, clamp01, hash } = module14;
const { CASES: S } = module15;

const { PI, sin, cos, exp, floor, round, min } = Math;
const N = S.blocks, TOP = S.levels - 1;

function hide(seed) {
  let n = 0;
  const roll = (a, b) => a + (b - a) * hash(seed + ++n * 7919);
  const lights = Array.from({ length: 5 }, (_, i) => ({
    x: roll(0.1, 0.9), y: roll(0.05, 0.8), way: roll(0, 2 * PI), turn: roll(0.5, 1.2) * (i % 2 ? 1 : -1),
    reach: roll(0.12, 0.34), wide: roll(0.13, 0.27), tall: roll(0.13, 0.27),
    power: i < 3 ? roll(0.62, 0.95) : -roll(0.4, 0.8), // two of them are shadows
  }));
  const palette = S.palettes[floor(roll(0, S.palettes.length - 0.01))];
  const grain = Array.from({ length: N * N }, () => roll(-0.13, 0.13));
  const at = (block, t) => {
    const x = (block % N + 0.5) / N, y = (floor(block / N) + 0.5) / N;
    let sum = 0.14 + grain[block];
    for (const l of lights) {
      const a = l.way + t * l.turn;
      const dx = (x - l.x - l.reach * cos(a)) / l.wide, dy = (y - l.y - l.reach * sin(a)) / l.tall;
      sum += l.power * exp(-(dx * dx + dy * dy) / 2);
    }
    return clamp01(sum < 0.6 ? sum : 0.6 + (sum - 0.6) * 0.55); // few blocks reach the top step
  };
  return { palette, at };
}

function initCaseArt() {
  const root = $('[data-carousel]'), track = $('.carousel__track', root);
  if (!track) return null;
  const seed = S.seed ?? floor(Math.random() * 1e6);
  const size = round(80 * min(2, devicePixelRatio || 1));
  const pitch = size / (N * S.dots);

  // One picture per case, shown on the card and on its copies.
  const arts = new Map();
  for (const card of $$('.case-card', track)) {
    const id = card.dataset.case;
    if (!arts.has(id)) {
      const picture = hide(floor(hash(seed + Number(id) * 104729) * 1e6));
      const time = hash(seed + Number(id)) * 20;
      const level = Array.from({ length: N * N }, (_, i) => round(picture.at(i, time) * TOP));
      arts.set(id, { ...picture, time, level, canvases: [] });
    }
    const canvas = document.createElement('canvas');
    canvas.className = 'case-card__art';
    canvas.width = size;
    canvas.height = size;
    $('.case-card__media', card).prepend(canvas);
    arts.get(id).canvases.push(canvas);
  }

  function paint(art) {
    const [first, ...copies] = art.canvases, g = first.getContext('2d');
    g.clearRect(0, 0, size, size);
    for (let step = 0; step <= TOP; step++) {
      g.fillStyle = art.palette[min(step, art.palette.length - 1)];
      g.beginPath();
      art.level.forEach((level, block) => {
        if (round(level) !== step) return;
        const r = pitch * (0.13 + 0.36 * (level / TOP));
        const left = (block % N) * S.dots, top = floor(block / N) * S.dots;
        for (let i = 0; i < S.dots * S.dots; i++) {
          const x = (left + i % S.dots + 0.5) * pitch, y = (top + floor(i / S.dots) + 0.5) * pitch;
          g.moveTo(x + r, y);
          g.arc(x, y, r, 0, 2 * PI);
        }
      });
      g.fill();
    }
    for (const copy of copies) {
      const c = copy.getContext('2d');
      c.clearRect(0, 0, size, size);
      c.drawImage(first, 0, 0);
    }
  }
  arts.forEach(paint);

  // Only the card in the middle is live; the others wait as they are.
  return createLoop(root, (_, dt) => {
    const art = arts.get($('.case-card.is-active', track)?.dataset.case);
    if (!art || !dt) return;
    art.time += dt * S.pace;
    let moved = false;
    art.level = art.level.map((level, block) => {
      const goal = round(art.at(block, art.time) * TOP), away = goal - level;
      if (!away) return level;
      moved = true;
      return Math.abs(away) < 0.02 ? goal : level + away * min(1, dt * S.settle);
    });
    if (moved) paint(art);
  });
}
return { initCaseArt };
})();

// chart.js
const module28 = (() => {

const { $, $$, prefersReducedMotion } = module2;
const { observe } = module6;
const { clamp01, smooth } = module14;
const { CHART: S } = module15;

const NS = 'http://www.w3.org/2000/svg';
const START = 56, BUDGET = 362.38, END = 852, SOFT = 90;
const FULL = S.riseSec + S.holdSec + S.afterSec + S.popSec;

const lerp = (a, b, k) => a + (b - a) * k;
const settle = (k) => 1 - (1 - clamp01(k)) ** 3;

const pop = (k) => { const x = clamp01(k) - 1; return 1 + 2.4 * x ** 3 + 1.4 * x ** 2; };

function sweep(t) {
  const rise = t / S.riseSec;
  if (rise < 1) return lerp(START, BUDGET, smooth(rise));
  return lerp(BUDGET, END, smooth((t - S.riseSec - S.holdSec) / S.afterSec));
}

function reach(x) {
  let from = 0, to = FULL;
  for (let i = 0; i < 24; i++) { const mid = (from + to) / 2; if (sweep(mid) < x) from = mid; else to = mid; }
  return to;
}
const add = (parent, name, attributes) => {
  const el = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  return parent.appendChild(el);
};

function profile(path) {
  const length = path.getTotalLength();
  const points = Array.from({ length: 241 }, (_, i) => path.getPointAtLength((length * i) / 240));
  return (x) => {
    const i = Math.max(1, points.findIndex((p) => p.x >= x));
    const a = points[i - 1], b = points[i];
    return lerp(a.y, b.y, clamp01((x - a.x) / (b.x - a.x || 1)));
  };
}

function growing(line, still) {
  const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map((name) => Number(line.getAttribute(name)));
  return (k) => {
    line.style.visibility = k > 0 ? '' : 'hidden';
    if (still === 1) { line.setAttribute('x2', lerp(x1, x2, k)); line.setAttribute('y2', lerp(y1, y2, k)); }
    else { line.setAttribute('x1', lerp(x2, x1, k)); line.setAttribute('y1', lerp(y2, y1, k)); }
  };
}

function initChart() {
  const graph = document.getElementById('organic-chart');
  if (!graph) return null;

  // The lines sit behind a window that opens to the right, the fills behind a soft one.
  const pane = add(add($('defs', graph), 'clipPath', { id: 'chartSweep' }), 'rect', { x: 0, y: -40, height: 500, width: 0 });
  for (const el of $$('.chart__line, .chart__line--tail', graph)) el.setAttribute('clip-path', 'url(#chartSweep)');
  const fade = add($('defs', graph), 'linearGradient', { id: 'chartVeilFade' });
  add(fade, 'stop', { offset: 1 - SOFT / 1000, 'stop-color': '#FFF' });
  add(fade, 'stop', { offset: 1, 'stop-color': '#FFF', 'stop-opacity': 0 });
  const mask = add($('defs', graph), 'mask', { id: 'chartVeil', maskUnits: 'userSpaceOnUse', x: -60, y: -60, width: 980, height: 520 });
  const veil = add(mask, 'rect', { y: -60, width: 1000, height: 520, fill: 'url(#chartVeilFade)' });
  for (const el of $$('.chart__area', graph)) el.setAttribute('mask', 'url(#chartVeil)');

  const paidLine = $('.chart__line:not(.chart__line--klippin)', graph);
  const klippin = profile($('.chart__line--klippin', graph)), paid = profile(paidLine);
  const heads = $('.chart__dots', graph);
  const headPaid = add(heads, 'circle', { class: 'chart__head chart__head--paid', r: 3 });
  const headKlippin = add(heads, 'circle', { class: 'chart__dot chart__head', r: 3.6 });

  const circles = $$('.chart__dot:not(.chart__head)', graph);
  const [ruleBudget, ruleAfter] = $$('.chart__rule line', graph);
  const leaders = $$('.chart__leader line', graph), notes = $$('.chart__note text', graph);
  // In the markup the budget comes first; on the chart the lift does.
  const points = [
    { x: 212, circle: circles[0], leader: growing(leaders[1], 2), note: notes[1] },
    { x: BUDGET, circle: circles[1], leader: growing(leaders[0], 2), note: notes[0], rule: growing(ruleBudget, 1) },
    { x: 704.5, circle: circles[2], leader: growing(leaders[2], 2), note: notes[2], rule: growing(ruleAfter, 2) },
  ].map((p) => ({ ...p, at: reach(p.x), size: Number(p.circle.getAttribute('r')) }));

  function draw(t) {
    const x = sweep(t), started = smooth((x - START) / 12);
    pane.setAttribute('width', x);
    veil.setAttribute('x', x - 1000 + SOFT * smooth((x - 600) / (END - 600)));
    headKlippin.setAttribute('cx', x); headKlippin.setAttribute('cy', klippin(Math.min(x, 704.4)));
    headKlippin.style.opacity = started * (1 - smooth((x - 690) / 14));
    headPaid.setAttribute('cx', x); headPaid.setAttribute('cy', paid(Math.min(x, 704.4)));
    headPaid.style.opacity = started * (1 - smooth((x - BUDGET - 10) / 70)); // paid goes out

    for (const p of points) {
      const k = (t - p.at) / S.popSec;
      p.circle.setAttribute('r', Math.max(0, p.size * pop(k)));
      p.circle.style.visibility = k > 0 ? '' : 'hidden';
      p.rule?.(settle(k));
      p.leader(settle(k - 0.25));
      const shown = settle(k - 0.45);
      p.note.style.opacity = shown;
      p.note.style.transform = `translateY(${((1 - shown) * 7).toFixed(2)}px)`;
    }
  }

  graph.dataset.timed = '';
  const seek = (t) => { cancelAnimationFrame(frame); stop(); draw(t); };
  let frame = 0, stop = () => {};
  if (prefersReducedMotion()) { draw(FULL * 2); return { seek }; }
  draw(0);
  stop = observe(graph, () => {
    const began = performance.now();
    const tick = (now) => {
      const t = Math.max(0, now - began) / 1000;
      draw(t);
      if (t < FULL + 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }, { threshold: S.threshold });
  return { seek };
}
return { initChart };
})();

// app.js
const module29 = (() => {

const { initI18n } = module4;
const { initModalTriggers } = module5;

const { initReveal } = module8;
const { initNavigation } = module9;
const { initLangSwitcher } = module10;
const { initMarquee } = module11;
const { initCounters } = module12;
const { initNetworkAxes } = module13;
const { initFlow } = module16;
const { initCarousel } = module17;
const { initFaq } = module18;
const { initLeadForm } = module21;
const { initHeroEclipse } = module23;
const { initNetworkGlobe } = module26;
const { initCaseArt } = module27;
const { initChart } = module28;

function safely(name, fn) {
  try {
    fn();
  } catch (err) {
    console.error(`[app] ${name} failed to initialise:`, err);
  }
}

async function boot() {
  safely('reveal', initReveal);

  await initI18n();

  safely('navigation', initNavigation);
  safely('lang-switcher', initLangSwitcher);
  safely('modal-triggers', initModalTriggers);
  safely('marquee', initMarquee);
  safely('counters', initCounters);
  safely('network-axes', initNetworkAxes);

  safely('flow', () => { globalThis.__flow = initFlow(); });
  safely('carousel', initCarousel);
  safely('case-art', () => { globalThis.__cases = initCaseArt(); });
  safely('faq', initFaq);
  safely('organic-chart', () => { globalThis.__chart = initChart(); });
  safely('lead-form', initLeadForm);

  startWebGL();
}

function startWebGL() {
  const boot = () => {
    safely('hero-eclipse', () => { globalThis.__hero = initHeroEclipse(); });

    safely('network-globe', initNetworkGlobe);
  };
  if (globalThis.THREE) boot();
  else globalThis.addEventListener('load', boot, { once: true });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
return {  };
})();
