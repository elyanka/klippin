// core/dom.js
const module1 = (() => {

const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function on(target, type, handler, options) {
  target.addEventListener(type, handler, options);
  return () => target.removeEventListener(type, handler, options);
}

const prefersReducedMotion = () =>
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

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

function whenQuiet(el, fn) {
  let observer, done = false;
  const run = () => {
    if (done) return;
    done = true;
    observer?.disconnect();
    fn();
  };
  const idle = () => (window.requestIdleCallback ? requestIdleCallback(run, { timeout: 4000 }) : setTimeout(run, 1200));
  if (document.readyState === 'complete') idle();
  else addEventListener('load', idle, { once: true });
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) run();
    }, { rootMargin: '100% 0px' });
    observer.observe(el);
  }
}
return { $, $$, on, prefersReducedMotion, queryParam, storage, whenQuiet };
})();

// modules/hero-app.js
const module2 = (() => {

const { $ } = module1;

const AUTOPLAY_MS = 3800;

// In cover-sheet order. Each campaign has a title, clipper count, reward per
// million views, time to start/end, budget and % paid.
const categories = {
  gaming: {
    platforms: ['tiktok', 'instagram', 'youtube-shorts'],
    campaigns: [
      ['Iron Front · Season 4', 86, 1500, '6h', 8000, 64],
      ['Afterdark Drift', 42, 1200, '3h', 5000, 0, 'upcoming'],
      ['Frostbound · Reveal', 117, 2000, '9h', 12000, 81],
      ['Duck Dash · Co-op', 29, 850, '3d', 3000, 23],
    ],
  },
  music: {
    platforms: ['tiktok', 'instagram'],
    campaigns: [
      ['Luna Rae · Live', 72, 1250, '12h', 6000, 55],
      ['Chrome Heart · EP', 38, 900, '4d', 4000, 21],
      ['Sunset Tour', 108, 1800, '5h', 10000, 74],
      ['Fresh Press · Vol. 2', 54, 1100, '2d', 5500, 0, 'upcoming'],
    ],
  },
  esports: {
    platforms: ['tiktok', 'youtube-shorts'],
    campaigns: [
      ['Apex Cup · Finals', 184, 2400, '4h', 15000, 78],
      ['Tigers · Best Plays', 65, 1350, '1d', 7500, 42],
      ['Road to Pro · Ep. 3', 31, 1000, '1d', 4500, 0, 'upcoming'],
      ['Hawks · Matchday', 93, 1600, '8h', 9000, 67],
    ],
  },
  streaming: {
    platforms: ['tiktok', 'instagram', 'youtube-shorts'],
    campaigns: [
      ['Kairos · Marathon', 126, 1450, '9h', 8500, 69],
      ['Mic Check · Live', 47, 950, '2d', 3500, 36],
      ['Mia Reacts', 81, 1150, '14h', 6500, 52],
      ['Pizza Night IRL', 22, 800, '5h', 2500, 0, 'upcoming'],
    ],
  },
  film: {
    platforms: ['instagram', 'youtube-shorts'],
    campaigns: [
      ['Last Call · Trailer', 105, 2200, '1d', 12000, 58],
      ['Orbit Nine · Teaser', 152, 2500, '8h', 18000, 0, 'upcoming'],
      ['Rouge · Premiere', 68, 1750, '2d', 8000, 41],
      ['The Pines · Pilot', 36, 1400, '4d', 5000, 19],
    ],
  },
};
const platformNames = { tiktok: 'TikTok', instagram: 'Instagram', 'youtube-shorts': 'YouTube Shorts' };

// One clip per category, posted to that category's first campaign:
// caption, age, platform, views, likes, comments.
const clips = {
  gaming:    ['Solo mech boss in 40 seconds, no hits taken #gaming', '2h ago', 'tiktok', 48200, 3100, 214],
  music:     ['The crowd took over the last chorus #LunaRae', '1h ago', 'instagram', 62400, 5400, 328],
  esports:   ['One round away from defeat to lifting the cup #esports', '3h ago', 'youtube-shorts', 36600, 2700, 185],
  streaming: ['His reaction after 12 hours on stream #Kairos', '45m ago', 'tiktok', 72800, 6300, 421],
  film:      ['That shadow in the final shot #LastCall', '1h ago', 'instagram', 29500, 1900, 142],
};

const wholeEuros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const euros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
const numbers = new Intl.NumberFormat('en-IE');

function watchActive(root, reduced, onChange) {
  let onScreen = true;
  const state = { get active() { return onScreen && !document.hidden && !reduced.matches; } };
  document.addEventListener('visibilitychange', onChange);
  reduced.addEventListener('change', onChange);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === onScreen) return;
      onScreen = entry.isIntersecting;
      onChange();
    }).observe(root);
  }
  return state;
}

function createFeed(root) {
  const feed = $('.hv-feed', root);
  const template = $('template[data-campaign]', root).content.firstElementChild;
  const panels = {};
  Object.entries(categories).forEach(([key, { platforms, campaigns }], row) => {
    const panel = document.createElement('ul');
    panel.className = 'hv-campaigns';
    panel.setAttribute('role', 'list');
    panel.style.setProperty('--slot', $('[data-filter=' + key + ']', root).style.getPropertyValue('--slot'));
    campaigns.forEach(([title, clippers, reward, time, budget, percent, status], column) => {
      const card = template.cloneNode(true);
      const find = selector => card.querySelector(selector);
      find('.hv-thumb').style.backgroundPosition = `${column * 100 / 3}% ${row * 25}%`;
      find('strong').textContent = title;
      find('[data-clippers]').textContent = `${clippers} clippers ·`;
      const icons = find('.hv-platforms [role=img]');
      icons.setAttribute('aria-label', platforms.map(name => platformNames[name]).join(', '));
      icons.innerHTML = platforms.map(name => `<svg aria-hidden="true"><use href="#hv-icon-${name}"/></svg>`).join('');
      find('.hv-rewards b').textContent = wholeEuros.format(reward);
      find('[data-time]').textContent = status === 'upcoming' ? `Starts in ${time}` : `${time} left`;
      if (status === 'upcoming') {
        const badge = find('.hv-live');
        badge.classList.add('is-upcoming');
        badge.replaceChildren(find('.hv-rewards svg').cloneNode(true), 'Upcoming');
      }
      find('.hv-budget b').textContent = wholeEuros.format(budget * percent / 100);
      find('[data-budget]').textContent = `/ ${wholeEuros.format(budget)}`;
      find('[data-percent]').textContent = `${percent}%`;
      find('i').style.setProperty('--progress', `${percent}%`);
      panel.append(card);
    });
    panels[key] = panel;
    feed.append(panel);
  });
  return panels;
}

function createSubmissions(root, reduced, state) {
  const template = $('template[data-submission]', root).content.firstElementChild;
  const banner = $('.hv-euro strong', root);
  let balance = Math.round(Number(banner.textContent.replace(/[€,]/g, '')) * 100);
  let active;
  const behind = []; // newest first, two at most
  const stats = {};
  const tickers = [];

  function render(card) {
    const { views, likes, comments, earned } = stats[card.dataset.category];
    card.querySelector('[data-views]').textContent = numbers.format(views);
    card.querySelector('[data-likes]').textContent = numbers.format(likes);
    card.querySelector('[data-comments]').textContent = numbers.format(comments);
    card.querySelector('strong').textContent = euros.format(earned / 100);
  }

  // The opening balance already includes the sample clips. Each clip keeps
  // earning between appearances, independently of the carousel timer.
  for (const [key, [, , , views, likes, comments]] of Object.entries(clips)) {
    const reward = categories[key].campaigns[0][2];
    const cents = n => Math.round(n * reward / 10000);
    const clip = stats[key] = { views, likes, comments, earned: cents(views) };
    let timer;
    tickers.push(function schedule() {
      clearTimeout(timer);
      if (!state.active) return;
      const delay = 550 + Math.random() * 900;
      const perSecond = 1 + Math.random() * 9;
      timer = setTimeout(() => {
        clip.views += Math.max(1, Math.round(perSecond * delay / 1000));
        clip.likes = Math.round(clip.views * likes / views);
        clip.comments = Math.round(clip.views * comments / views);
        const earned = cents(clip.views);
        if (earned !== clip.earned) {
          balance += earned - clip.earned;
          clip.earned = earned;
          banner.textContent = euros.format(balance / 100);
        }
        for (const card of [active, ...behind]) {
          if (card?.dataset.category === key) render(card);
        }
        schedule();
      }, delay);
    });
  }

  // Alternate sides when possible so the next card doesn't hide the last one.
  const opposite = {
    'upper-right': 'lower-left', 'lower-left': 'upper-right',
    'upper-left': 'lower-right', 'lower-right': 'upper-left',
  };
  const slots = [...Object.keys(opposite), 'bottom'];
  const recent = [];
  const lastForClip = {};
  const onLeft = slot => slot.endsWith('left');
  function chooseSlot(key) {
    // On a manual reversal the two surviving cards may skip a history entry.
    const choices = slots.filter(slot => !behind.some(card => card.dataset.slot === slot));
    const diagonal = opposite[recent[0]];
    // Seed on the right so the first foreground card leaves the balance clear.
    const across = choices.filter(slot => recent.length
      ? onLeft(slot) !== onLeft(recent[0]) : !onLeft(slot));
    const options = across.length ? across : choices;
    const fresh = options.filter(slot => slot !== recent[2] && slot !== lastForClip[key]);
    const pool = fresh.length ? fresh : options;
    const slot = pool.includes(diagonal) && Math.random() < .6
      ? diagonal : pool[Math.floor(Math.random() * pool.length)];
    recent.unshift(slot);
    recent.length = Math.min(3, recent.length);
    lastForClip[key] = slot;
    return slot;
  }

  function createCard(key) {
    const [caption, age, platform] = clips[key];
    const card = template.cloneNode(true);
    card.dataset.slot = chooseSlot(key);
    card.dataset.category = key;
    card.style.setProperty('--cover', `${Object.keys(categories).indexOf(key) * 25}%`);
    card.querySelector('.hv-clip-platform use').setAttribute('href', `#hv-icon-${platform}`);
    card.querySelector('.hv-clip-name').textContent = categories[key].campaigns[0][0].split(' · ')[0];
    card.querySelector('p').textContent = caption;
    card.querySelector('.hv-clip-footer span').textContent = age;
    render(card);
    root.append(card);
    return card;
  }

  function retire(nextKey) {
    // A quick swipe back can select a submission that's still behind the phone.
    for (const card of behind.slice()) {
      for (const animation of card.getAnimations()) animation.cancel();
      if (card.dataset.category === nextKey) {
        behind.splice(behind.indexOf(card), 1);
        card.remove();
      }
    }
    for (const animation of active.getAnimations()) animation.cancel();
    active.classList.add('is-lingering');
    behind.unshift(active);
    if (behind.length > 2) behind.pop().remove();
    if (reduced.matches || behind.length === 1) return;

    // Clip at the bezel in phone coordinates. Viewport bounds include the
    // rotation, while the card's own scale is anchored at its top left.
    const style = getComputedStyle(active);
    const x = parseFloat(style.left);
    const width = parseFloat(style.width) * (parseFloat(style.scale) || 1);
    const left = onLeft(active.dataset.slot);
    const overlap = left ? x + width : root.clientWidth - x;
    const edge = 100 * overlap / width + '%';
    active.animate([
      { zIndex: 2, opacity: 1, filter: 'brightness(1)', clipPath: 'inset(-50%)' },
      { zIndex: 2, opacity: .8, filter: 'brightness(.88)', clipPath: left
        ? `inset(-50% ${edge} -50% -50%)` : `inset(-50% -50% -50% ${edge})` },
    ], { duration: 340, easing: 'ease-in-out' });

    // Keep the most recent card until another replaces it, even while paused.
    const older = behind[1];
    const drift = onLeft(older.dataset.slot) ? 1 : -1;
    const exit = older.animate([
      { opacity: .8, transform: 'none' },
      { opacity: 0, transform: `translateX(${drift * 12}%)` },
    ], { delay: 1900 + Math.random() * 950, duration: 720, easing: 'ease-in', fill: 'forwards' });
    exit.onfinish = () => {
      if (behind[1] === older) behind.pop().remove();
    };
  }

  function show(key, previous) {
    if (active) {
      retire(key);
    } else {
      const seed = createCard(previous);
      seed.classList.add('is-lingering');
      behind.push(seed);
    }
    active = createCard(key);
    if (reduced.matches || behind.length === 1) return;
    const offset = onLeft(active.dataset.slot) ? 12 : -12;
    active.animate([
      { opacity: 0, transform: `translate(${offset}%,10%) scale(.82)` },
      { opacity: 1, transform: 'scale(1.025)', offset: .68 },
      { opacity: 1, transform: 'none' },
    ], { delay: 340, duration: 530 + Math.random() * 170, easing: 'ease-out', fill: 'backwards' });
  }

  return { show, sync: () => tickers.forEach(schedule => schedule()) };
}

function initHeroApp() {
  const root = $('[data-hero-app]');
  if (!root) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const state = watchActive(root, reduced, () => { schedule(); submissions.sync(); });
  const wheel = $('.hv-filters', root);
  const buttons = [...wheel.children];
  const panels = createFeed(root);
  const submissions = createSubmissions(root, reduced, state);
  let selected = buttons[0];
  let timer;

  const neighbor = step => buttons[(buttons.indexOf(selected) + step + buttons.length) % buttons.length];

  // Give each button and its panel the same position in one render pass.
  // Only offscreen pairs wrap, in either direction.
  function position() {
    const center = buttons.indexOf(selected);
    const half = Math.floor(buttons.length / 2);
    const edge = selected.offsetWidth * .66 + wheel.clientWidth * .035;
    wheel.style.setProperty('--edge', edge + 'px');
    buttons.forEach((button, index) => {
      const slot = (center - index + half + buttons.length) % buttons.length - half;
      const wrapping = Math.abs(button.style.getPropertyValue('--slot') - slot) > half;
      const panel = panels[button.dataset.filter];
      for (const element of [button, panel]) {
        element.classList.toggle('is-wrapping', wrapping);
        element.style.setProperty('--slot', slot);
      }
      button.setAttribute('aria-pressed', String(slot === 0));
      button.tabIndex = slot === 0 ? 0 : -1;
      panel.setAttribute('aria-hidden', String(slot !== 0));
    });
  }

  function select(button) {
    if (button === selected) return;
    selected = button;
    position();
    submissions.show(button.dataset.filter);
  }

  function schedule() {
    clearTimeout(timer);
    if (!state.active || root.matches(':has(:focus-visible)')) return;
    timer = setTimeout(() => {
      select(neighbor(-1));
      schedule();
    }, AUTOPLAY_MS);
  }

  // A swipe ends in a click on the chip under the finger: skip that one.
  let swiped = false;
  let startX = null;
  for (const button of buttons) button.addEventListener('click', event => {
    if (swiped && event.detail) return;
    select(button);
    schedule();
  });
  wheel.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    select(neighbor(event.key === 'ArrowLeft' ? 1 : -1));
    selected.focus({ preventScroll: true });
  });
  wheel.addEventListener('pointerdown', event => {
    swiped = false;
    startX = event.clientX;
    event.target.setPointerCapture(event.pointerId);
  });
  wheel.addEventListener('pointerup', event => {
    const dx = startX === null ? 0 : event.clientX - startX;
    startX = null;
    swiped = Math.abs(dx) > 24;
    if (swiped) select(neighbor(Math.sign(dx)));
  });
  wheel.addEventListener('pointercancel', () => { startX = null; });
  let lastWheel = 0;
  wheel.addEventListener('wheel', event => {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    if (event.timeStamp - lastWheel > 220) select(neighbor(-Math.sign(event.deltaX)));
    lastWheel = event.timeStamp;
  }, { passive: false });

  // Any interaction restarts the countdown to the next category.
  for (const event of ['pointermove', 'pointerup', 'pointercancel', 'pointerleave', 'wheel']) {
    root.addEventListener(event, schedule, { passive: true });
  }
  root.addEventListener('pointerdown', () => clearTimeout(timer));
  root.addEventListener('focusin', () => clearTimeout(timer));
  root.addEventListener('focusout', () => queueMicrotask(schedule));

  position();
  submissions.show(selected.dataset.filter, neighbor(1).dataset.filter);
  new ResizeObserver(position).observe(wheel);
  document.fonts.ready.then(position);
  submissions.sync();
  schedule();
}
return { initHeroApp };
})();

// config/i18n.config.js
const module3 = (() => {

const DEFAULT_LOCALE = 'en';

const SUPPORTED_LOCALES = ['en', 'fr'];

const OG_LOCALE = {
  en: 'en_US',
  fr: 'fr_FR',
};

const STORAGE_KEY = 'klippin.locale';

const QUERY_PARAM = 'lang';

const DICT_PATH = new URL('../i18n/', import.meta.url).href + '{locale}.json';

const FETCH_TIMEOUT_MS = 4000;

const ALLOWED_INLINE_TAGS = ['span', 'br', 'strong', 'em', 'b', 'i'];

const ALLOWED_INLINE_CLASSES = ['t-brand', 'tier__to'];
return { DEFAULT_LOCALE, SUPPORTED_LOCALES, OG_LOCALE, STORAGE_KEY, QUERY_PARAM, DICT_PATH, FETCH_TIMEOUT_MS, ALLOWED_INLINE_TAGS, ALLOWED_INLINE_CLASSES };
})();

// core/i18n.js
const module4 = (() => {

const {
  DEFAULT_LOCALE, SUPPORTED_LOCALES, STORAGE_KEY, QUERY_PARAM,
  DICT_PATH, FETCH_TIMEOUT_MS, OG_LOCALE,
  ALLOWED_INLINE_TAGS, ALLOWED_INLINE_CLASSES,
} = module3;
const { $$, storage, queryParam } = module1;

const dictionaries = new Map();

let currentLocale = DEFAULT_LOCALE;

const listeners = new Set();

const isSupported = (l) => SUPPORTED_LOCALES.includes(l);

function pageLocale() {
  const lang = document.documentElement.getAttribute('lang');
  return isSupported(lang) ? lang : DEFAULT_LOCALE;
}

function resolveInitialLocale() {
  const fromQuery = queryParam(QUERY_PARAM);
  if (fromQuery && isSupported(fromQuery)) return fromQuery;
  const stored = storage.get(STORAGE_KEY);
  if (stored && isSupported(stored)) return stored;
  return pageLocale();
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
  // Pages with their own title/description (blog) set <html data-own-meta>.
  const ownMeta = document.documentElement.hasAttribute('data-own-meta');
  const title = ownMeta ? undefined : t('meta.title');
  const description = ownMeta ? undefined : t('meta.description');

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
  // The alternate is the other language, never the current one.
  const alternate = SUPPORTED_LOCALES.find((l) => l !== locale);
  if (alternate) setMeta('property', 'og:locale:alternate', OG_LOCALE[alternate]);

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
  document.documentElement.dataset.locale = locale;
  await setLocale(locale, { persist: false });
  return currentLocale;
}
return { pageLocale, resolveInitialLocale, getLocale, t, translate, onLocaleChange, setLocale, initI18n };
})();

// modules/navigation.js
const module5 = (() => {

const { $, on } = module1;
const { t } = module4;

function initNavigation() {
  const nav = $('#nav');
  const burger = $('#burger', nav ?? document);
  const menu = $('#nav-menu', nav ?? document);
  if (!nav || !burger || !menu) return;

  const isOpen = () => burger.getAttribute('aria-expanded') === 'true';

  const setOpen = (open) => {
    burger.setAttribute('aria-expanded', String(open));
    menu.hidden = !open;
    const label = t(open ? 'nav.menu.close' : 'nav.menu.open');
    if (label) burger.setAttribute('aria-label', label);
  };

  on(burger, 'click', () => setOpen(!isOpen()));

  on(menu, 'click', (event) => {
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

  globalThis.matchMedia('(min-width: 1100px)')
    .addEventListener('change', (e) => { if (e.matches) setOpen(false); });
}
return { initNavigation };
})();

// modules/lang-switcher.js
const module6 = (() => {

const { $$, on } = module1;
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

// modules/faq.js
const module7 = (() => {

const { $$, on, prefersReducedMotion } = module1;

const OPEN_MS = 340;
const CLOSE_MS = 280;
const EASE_OPEN = 'cubic-bezier(.22, 1, .36, 1)'; // --ease-out
const EASE_CLOSE = 'cubic-bezier(.4, 0, .2, 1)';  // --ease-standard

const INVITE = { rootMargin: '0px 0px -8% 0px', delayMs: 120 };

const GLOW_PEAK = '0 1.25rem 2.5rem -1.25rem rgb(250 73 72 / .60), 0 0 3rem 0 rgb(255 104 57 / .12)';
const GLOW_OFF  = '0 1rem 2rem -1.25rem rgb(250 73 72 / 0), 0 0 3rem 0 rgb(255 104 57 / 0)';

function initFaq() {
  const list = document.querySelector('[data-faq]');
  if (!list) return;

  const items = $$('details.faq-item', list);
  if (!items.length) return;

  const reduced = prefersReducedMotion();

  const running = new Map();

  const isOpen = (details) => details.open && !details.classList.contains('is-closing');

  function slide(details, opening) {
    const summary = details.querySelector('summary');
    const panel = details.querySelector('.faq-item__a');
    if (!summary || !panel || reduced || typeof details.animate !== 'function') {
      details.open = opening;
      return;
    }

    // Start from wherever the card is now, mid-animation included.
    const start = details.getBoundingClientRect().height;
    const prev = running.get(details);
    if (prev) {
      prev.height.onfinish = null;
      prev.height.cancel();
      prev.fade.cancel();
      prev.glow?.cancel();
    }

    details.classList.toggle('is-closing', !opening);
    details.classList.toggle('is-folding', opening); // highlight on unfold only
    if (opening) details.open = true;

    // Closed height = question row + the card's borders.
    const borders = details.offsetHeight - details.clientHeight;
    const end = opening
      ? details.scrollHeight + borders
      : summary.getBoundingClientRect().height + borders;

    const ms = opening ? OPEN_MS : CLOSE_MS;
    const easing = opening ? EASE_OPEN : EASE_CLOSE;
    // Clip the answer while the height moves, but leave the 1px rim on the
    // border visible (overflow: hidden would clip it to the padding box).
    details.style.overflow = 'clip';
    details.style.overflowClipMargin = '1px';

    const height = details.animate(
      [{ height: `${start}px` }, { height: `${end}px` }],
      { duration: ms, easing },
    );
    const fade = panel.animate(
      opening
        ? [{ opacity: 0, transform: 'translateY(-.25rem)' }, { opacity: 1, transform: 'none' }]
        : [{ opacity: 1 }, { opacity: 0 }],
      { duration: opening ? ms : ms * 0.7, easing, fill: 'forwards' },
    );
    // Glow (unfold only): peaks early and is gone a little after the card has settled.
    const glow = opening
      ? details.animate(
        [{ boxShadow: GLOW_OFF }, { boxShadow: GLOW_PEAK, offset: 0.3 }, { boxShadow: GLOW_OFF }],
        { duration: ms * 2.2, easing: 'ease-out' },
      )
      : null;
    running.set(details, { height, fade, glow });

    height.onfinish = () => {
      running.delete(details);
      if (!opening) details.open = false;
      details.classList.remove('is-closing', 'is-folding');
      details.style.overflow = '';
      details.style.overflowClipMargin = '';
      fade.cancel();
    };
  }

  let invite = null; // cancels the pending invite

  for (const details of items) {
    const summary = details.querySelector('summary');
    if (!summary) continue;

    on(summary, 'click', (event) => {
      event.preventDefault();
      invite?.();
      const opening = !isOpen(details);

      if (opening) {
        for (const other of items) {
          if (other !== details && isOpen(other)) slide(other, false);
        }
      }
      slide(details, opening);
    });
  }

  const fromHash = () => {
    const hash = location.hash;
    if (!/^#[A-Za-z][\w-]*$/.test(hash)) return;
    const target = document.querySelector(hash);
    if (target?.matches('details.faq-item') && !isOpen(target)) {
      for (const other of items) if (other !== target && isOpen(other)) slide(other, false);
      slide(target, true);
    }
  };
  on(globalThis, 'hashchange', () => { invite?.(); fromHash(); });

  if (location.hash) {
    fromHash();
  } else if (!reduced && items[0].open && 'IntersectionObserver' in globalThis
    && typeof items[0].animate === 'function') {
    invite = startInvite(items[0], () => { invite = null; slide(items[0], true); });
  }
}

function startInvite(first, open) {
  first.open = false;
  let timer = 0;
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    timer = setTimeout(open, INVITE.delayMs);
  }, { rootMargin: INVITE.rootMargin });
  io.observe(first);
  return () => { io.disconnect(); clearTimeout(timer); };
}
return { initFaq };
})();

// modules/earnings.js
const module8 = (() => {

const { $, $$, prefersReducedMotion } = module1;

const DESKTOP = '(min-width: 900px)';

const SWOOSH = {
  desktopMs: 950,    // the run, horizontal line
  mobileMs: 1250,    // the run, vertical line (longer distance)
  startAt: 0.78,     // fires when the ladder's top is this far down the screen (× height)
  afterglowMs: 2200, // how long the finish takes to settle
  flare: 0.75,       // how much brighter than normal the trail gets at the finish
  headLinger: 0.22,  // share of the afterglow the head stays visible at the end
  replay: true,      // play again each time the ladder comes back on screen
  keepAlive: true,   // the lit-state breathing + sweeping head on the last stage
  loopMs: 2400,      // lit state: one ping + sweep every this long (sweep ~1.5s, then a short rest)
  pingLeadMs: 180,   // lit state: the dot pops first, the head leaves it this much later
                     // (around the peak of the pop)
  sweepMs: 1300,     // lit state: how long the head takes from the Advanced dot to the end
  sweepBright: 0.85, // lit state: the sweep head's brightness
};

const clamp01 = (v) => Math.min(1, Math.max(0, v));

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

function initEarnings() {
  const ladder = $('.earnings');
  if (!ladder || prefersReducedMotion() || !('IntersectionObserver' in globalThis)) return;

  const tiers = $$('.tier', ladder);
  const dots = tiers.map((t) => t.querySelector('.tier__dot'));
  const desktop = globalThis.matchMedia(DESKTOP);

  // The head: an extra list item, out of the grid and hidden from readers.
  const spark = document.createElement('li');
  spark.className = 'earnings__spark';
  spark.setAttribute('aria-hidden', 'true');
  spark.setAttribute('role', 'presentation');
  ladder.append(spark);

  // The head's own numbers go on the head: written on the ladder, every tier
  // would be restyled on every frame. Unchanged values aren't written again.
  const HEAD_ONLY = new Set(['--head', '--from', '--spark']);
  const written = {};
  const set = (name, value) => {
    const text = value.toFixed(4);
    if (written[name] === text) return;
    written[name] = text;
    (HEAD_ONLY.has(name) ? spark : ladder).style.setProperty(name, text);
  };

  let phase = 'unlit';
  let raf = 0;

  function reset() {
    cancelAnimationFrame(raf);
    phase = 'unlit';
    ladder.classList.remove('is-flare', 'is-lit');
    tiers[2]?.classList.remove('is-ping');
    set('--fill', 0); set('--head', 0); set('--spark', 0); set('--trail', 0); set('--from', 0);
    tiers.forEach((tier, i) => tier.classList.toggle('is-reached', i === 0));
  }

  function dotPositions() {
    const r = ladder.getBoundingClientRect();
    const cs = getComputedStyle(ladder, '::before');
    const horizontal = desktop.matches;
    const start = horizontal ? r.left + parseFloat(cs.left) : r.top + parseFloat(cs.top);
    const length = (horizontal ? parseFloat(cs.width) : parseFloat(cs.height)) || (horizontal ? r.width : r.height);
    return dots.map((dot) => {
      if (!dot) return 0;
      const d = dot.getBoundingClientRect();
      const centre = horizontal ? d.left + d.width / 2 : d.top + d.height / 2;
      return clamp01((centre - start) / length);
    });
  }

  function ping() {
    const tier = tiers[2];
    if (!tier) return;
    tier.classList.remove('is-ping');
    void tier.offsetWidth; // restart the CSS animations
    tier.classList.add('is-ping');
  }

  function sweepLoop(at) {
    const adv = at[2] ?? 0.68;
    set('--from', adv);
    let cycleStart = performance.now();
    let pinged = false;

    const frame = (now) => {
      let t = now - cycleStart;
      // a long gap (tab hidden): start a fresh cycle instead of jumping
      if (t > SWOOSH.loopMs * 2) { cycleStart = now; t = 0; pinged = false; }
      if (t >= SWOOSH.loopMs) { cycleStart += SWOOSH.loopMs; t -= SWOOSH.loopMs; pinged = false; }

      if (!pinged) { pinged = true; ping(); }

      const p = clamp01((t - SWOOSH.pingLeadMs) / SWOOSH.sweepMs);
      const running = t >= SWOOSH.pingLeadMs && p < 1;
      // quick out of the dot, soft landing at the end
      set('--head', running ? adv + (1 - adv) * easeOut(p) : adv);
      // the head grows out of the dot (--from), so it can light up almost at once;
      // the CSS fades it out over the line's end
      set('--spark', running ? SWOOSH.sweepBright * clamp01(p / 0.06) : 0);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  function swoosh() {
    phase = 'running';
    const at = dotPositions();
    const trailFrom = at[1] ?? 0.35;
    let pinged = false;
    const runMs = desktop.matches ? SWOOSH.desktopMs : SWOOSH.mobileMs;
    const t0 = performance.now();

    const frame = (now) => {
      const elapsed = now - t0;

      if (elapsed < runMs) {
        // 1. run
        const fill = ease(elapsed / runMs);
        set('--fill', fill); set('--head', fill); set('--spark', 1);
        set('--trail', clamp01((fill - trailFrom) / (1 - trailFrom || 1)));
        tiers.forEach((tier, i) => { if (fill >= at[i] && !tier.classList.contains('is-reached')) tier.classList.add('is-reached'); });
        if (!pinged && fill >= (at[2] ?? 0.68)) { pinged = true; ping(); }
        raf = requestAnimationFrame(frame);
        return;
      }

      // 2. afterglow
      const t = clamp01((elapsed - runMs) / SWOOSH.afterglowMs);
      if (!ladder.classList.contains('is-flare')) {
        set('--fill', 1); set('--head', 1);
        tiers.forEach((tier) => tier.classList.add('is-reached'));
        if (!pinged) { pinged = true; ping(); }
        ladder.classList.add('is-flare');
      }
      set('--spark', 1 - clamp01(t / SWOOSH.headLinger));
      set('--trail', 1 + SWOOSH.flare * (1 - easeOut(t)));
      if (t < 1) {
        raf = requestAnimationFrame(frame);
        return;
      }

      // 3. lit
      phase = 'lit';
      ladder.classList.remove('is-flare');
      if (SWOOSH.keepAlive) {
        ladder.classList.add('is-lit');
        sweepLoop(at);
      }
    };
    raf = requestAnimationFrame(frame);
  }

  ladder.classList.add('is-swoosh');
  reset();

  // Fire when the ladder's top crosses the start line.
  const enter = new IntersectionObserver((entries) => {
    if (phase !== 'unlit' || !entries.some((e) => e.isIntersecting)) return;
    if (!SWOOSH.replay) enter.disconnect();
    swoosh();
  }, { rootMargin: `0px 0px -${Math.round((1 - SWOOSH.startAt) * 100)}% 0px` });
  enter.observe(ladder);

  // Back to unlit once it is completely off screen, ready to play again.
  if (SWOOSH.replay) {
    new IntersectionObserver((entries) => {
      if (entries.every((e) => !e.isIntersecting)) reset();
    }).observe(ladder);
  }
}
return { initEarnings };
})();

// modules/stats.js
const module9 = (() => {

const { $$, prefersReducedMotion } = module1;
const { onLocaleChange } = module4;

const COUNT = {
  ms: 1100,       // one figure's run
  stagger: 120,   // delay between the figures, left to right
};

const ease = (t) => 1 - Math.pow(1 - t, 4);

function parse(text) {
  const m = text.trim().match(/^(\D*?)(\d[\d.,\s  ]*\d|\d)(.*)$/s);
  if (!m) return null;
  const [, prefix, digits, suffix] = m;
  const sep = digits.match(/[^\d]/)?.[0] ?? '';
  const value = Number(digits.replace(/\D/g, ''));
  return Number.isFinite(value) ? { prefix, suffix, value, sep } : null;
}

function format({ prefix, suffix, sep }, n) {
  const digits = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return prefix + digits + suffix;
}

function initStats() {
  const values = $$('.stat__value');
  if (!values.length || prefersReducedMotion() || !('IntersectionObserver' in globalThis)) return;

  let runId = 0;

  let finals = null;

  // A language switch rewrites the figures: stop counting and leave its text alone.
  onLocaleChange(() => { runId += 1; finals = null; });

  function zero() {
    finals = values.map((el) => el.textContent);
    values.forEach((el, i) => {
      const parts = parse(finals[i]);
      if (parts) el.textContent = format(parts, 0);
    });
  }

  function run() {
    const id = runId;
    const texts = finals ?? values.map((el) => el.textContent);
    finals = texts;
    values.forEach((el, i) => {
      const parts = parse(texts[i]);
      if (!parts) return;
      el.textContent = format(parts, 0);
      const t0 = performance.now() + i * COUNT.stagger;

      const frame = (now) => {
        if (id !== runId) return;
        const t = Math.min(1, Math.max(0, (now - t0) / COUNT.ms));
        // The last frame writes the authored text back, untouched.
        el.textContent = t < 1 ? format(parts, Math.round(parts.value * ease(t))) : texts[i];
        if (t < 1) requestAnimationFrame(frame);
        else if (i === values.length - 1) finals = null;
      };
      requestAnimationFrame(frame);
    });
  }

  const row = values[0].closest('.stats') ?? values[0];
  let first = true;
  const io = new IntersectionObserver((entries) => {
    const visible = entries.some((e) => e.isIntersecting);
    if (first && !visible) zero();
    first = false;
    if (!visible) return;
    io.disconnect();
    run();
  }, { threshold: 0.6 });
  io.observe(row);
}
return { initStats };
})();

// core/noise.js
const module10 = (() => {

function noise(seed, x, y, channel) {
  const address = (channel << 14) | ((x + 64) << 7) | (y + 64);
  let n = Math.imul(seed + 1, 0x9e3779b1) ^ address;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
}
return { noise };
})();

// modules/jakarta-paths.js
const module11 = (() => {
// Plus Jakarta Sans ExtraBold, traced from the local landing font and centered in Dotpress units.
const outlines = {
  "A": [[-1.274,-4.622,1.274,-4.622,4.402,4.622,2.308,4.622,1.688,2.735,-1.702,2.735,-2.322,4.622,-4.402,4.622,-1.274,-4.622],[0.007,-2.487,-0.227,-1.839,-1.164,1.068,1.15,1.068,0.007,-2.487]],
  "B": [[-3.651,-4.622,0.248,-4.622,0.62,-4.609,1.061,-4.554,1.681,-4.388,2.108,-4.182,2.549,-3.851,2.824,-3.534,3.017,-3.217,3.21,-2.666,3.279,-2.198,3.279,-1.688,3.21,-1.33,3.114,-1.054,2.893,-0.654,2.645,-0.379,2.645,-0.351,2.852,-0.214,3.114,0.048,3.334,0.351,3.486,0.654,3.637,1.247,3.665,1.481,3.665,2.032,3.555,2.666,3.376,3.121,3.059,3.589,2.618,3.989,2.26,4.209,1.915,4.361,1.46,4.498,0.882,4.595,0.51,4.622,-3.665,4.622,-3.651,-4.622],[-1.722,-2.997,-1.736,-1.15,0.648,-1.164,0.896,-1.247,1.061,-1.357,1.212,-1.522,1.295,-1.674,1.364,-1.963,1.364,-2.184,1.295,-2.473,1.171,-2.68,1.047,-2.804,0.868,-2.914,0.565,-2.997,-1.722,-2.997],[-1.722,0.53,-1.736,2.942,0.785,2.928,1.061,2.845,1.323,2.694,1.502,2.514,1.612,2.349,1.736,1.977,1.75,1.66,1.722,1.44,1.653,1.219,1.557,1.04,1.378,0.834,1.212,0.71,0.923,0.586,0.606,0.53,-1.722,0.53]],
  "C": [[0.048,-4.767,0.875,-4.753,1.481,-4.657,2.142,-4.45,2.749,-4.147,3.272,-3.775,3.754,-3.293,4.071,-2.838,4.306,-2.328,4.292,-2.287,4.25,-2.287,3.892,-2.094,3.851,-2.094,3.493,-1.901,2.597,-1.488,2.556,-1.64,2.446,-1.86,2.253,-2.149,1.922,-2.494,1.619,-2.714,1.247,-2.893,0.82,-3.004,0.586,-3.031,-0.048,-3.017,-0.296,-2.976,-0.668,-2.866,-0.944,-2.742,-1.274,-2.535,-1.688,-2.149,-1.839,-1.956,-2.032,-1.64,-2.253,-1.088,-2.377,-0.413,-2.39,0.22,-2.308,0.854,-2.129,1.419,-1.839,1.943,-1.495,2.342,-1.082,2.659,-0.613,2.88,-0.103,3.004,0.462,3.031,0.765,3.004,1.095,2.935,1.509,2.769,1.977,2.439,2.225,2.177,2.377,1.97,2.514,1.722,2.597,1.488,2.707,1.516,3.865,2.094,4.306,2.287,4.25,2.466,4.099,2.783,3.782,3.252,3.314,3.734,2.914,4.037,2.377,4.34,1.729,4.588,1.247,4.698,0.599,4.767,0.103,4.767,-0.42,4.712,-0.944,4.602,-1.33,4.478,-2.115,4.092,-2.404,3.899,-2.762,3.61,-3.134,3.238,-3.41,2.893,-3.686,2.466,-3.865,2.122,-4.044,1.681,-4.182,1.212,-4.264,0.772,-4.306,0.358,-4.292,-0.551,-4.237,-0.964,-4.113,-1.502,-3.92,-2.039,-3.727,-2.439,-3.52,-2.783,-3.231,-3.169,-2.79,-3.624,-2.762,-3.624,-2.487,-3.872,-2.115,-4.12,-1.702,-4.34,-1.371,-4.478,-0.834,-4.643,-0.282,-4.74,0.048,-4.767]],
  "D": [[-3.954,-4.622,-0.951,-4.622,-0.207,-4.581,0.4,-4.485,0.73,-4.402,1.309,-4.195,1.915,-3.878,2.494,-3.451,3.045,-2.873,3.362,-2.404,3.568,-2.005,3.734,-1.591,3.83,-1.261,3.913,-0.847,3.968,-0.365,3.968,0.351,3.94,0.668,3.83,1.261,3.761,1.495,3.624,1.881,3.362,2.404,3.128,2.762,2.852,3.107,2.576,3.382,2.549,3.382,2.452,3.493,2.191,3.699,1.667,4.03,1.295,4.209,0.703,4.416,0.069,4.554,-0.675,4.622,-3.968,4.622,-3.954,-4.622],[-2.025,-2.942,-2.039,2.942,-0.551,2.942,-0.096,2.873,0.455,2.694,0.896,2.446,1.323,2.074,1.323,2.046,1.474,1.894,1.681,1.578,1.915,1.026,2.025,0.503,2.053,-0.2,1.956,-0.889,1.791,-1.371,1.598,-1.729,1.254,-2.156,0.84,-2.487,0.386,-2.721,-0.055,-2.859,-0.51,-2.928,-2.025,-2.942]],
  "E": [[-3.093,-4.622,3.107,-4.622,3.107,-2.942,-1.178,-2.942,-1.178,-0.847,2.859,-0.847,2.859,0.834,-1.178,0.834,-1.178,2.942,3.107,2.942,3.107,4.622,-3.107,4.622,-3.093,-4.622]],
  "F": [[-3.148,-4.622,3.162,-4.622,3.162,-2.942,-1.233,-2.942,-1.233,-0.599,2.542,-0.599,2.542,1.082,-1.233,1.082,-1.233,4.622,-3.162,4.622,-3.148,-4.622]],
  "G": [[-0.172,-4.767,0.654,-4.753,1.261,-4.657,1.922,-4.45,2.528,-4.147,3.052,-3.775,3.534,-3.293,3.851,-2.838,4.016,-2.508,4.085,-2.301,2.377,-1.488,2.335,-1.64,2.142,-1.998,1.977,-2.218,1.702,-2.494,1.302,-2.769,1.026,-2.893,0.737,-2.976,0.365,-3.031,-0.103,-3.031,-0.517,-2.976,-0.889,-2.866,-1.137,-2.756,-1.633,-2.425,-1.908,-2.149,-2.06,-1.956,-2.363,-1.405,-2.528,-0.868,-2.611,-0.234,-2.583,0.51,-2.528,0.827,-2.404,1.254,-2.225,1.64,-2.032,1.943,-1.646,2.37,-1.385,2.576,-1.137,2.728,-0.613,2.935,-0.021,3.031,0.517,3.017,1.013,2.921,1.261,2.838,1.633,2.659,2.032,2.356,2.253,2.108,2.377,1.915,2.556,1.447,2.597,1.171,2.597,0.964,0.131,0.964,0.131,-0.661,4.526,-0.648,4.512,0.744,4.43,1.405,4.319,1.846,4.182,2.232,3.989,2.632,3.741,3.031,3.479,3.362,3.148,3.692,2.818,3.954,2.377,4.23,1.936,4.436,1.536,4.574,1.082,4.684,0.613,4.753,-0.062,4.767,-0.393,4.74,-0.834,4.671,-1.219,4.574,-1.646,4.423,-2.156,4.175,-2.473,3.982,-2.859,3.692,-3.107,3.444,-3.134,3.444,-3.465,3.086,-3.713,2.756,-3.934,2.397,-4.126,2.012,-4.319,1.502,-4.443,1.006,-4.512,0.524,-4.512,-0.551,-4.457,-0.964,-4.333,-1.502,-4.14,-2.039,-3.947,-2.439,-3.741,-2.783,-3.451,-3.169,-3.01,-3.624,-2.983,-3.624,-2.707,-3.872,-2.335,-4.12,-1.922,-4.34,-1.591,-4.478,-1.054,-4.643,-0.503,-4.74,-0.172,-4.767]],
  "H": [[-3.706,-4.622,-1.791,-4.609,-1.791,-0.627,1.805,-0.627,1.805,-4.622,3.72,-4.622,3.72,4.622,1.805,4.622,1.805,1.054,-1.791,1.054,-1.791,4.622,-3.72,4.622,-3.706,-4.622]],
  "I": [[-0.951,-4.622,0.964,-4.609,0.964,4.622,-0.964,4.622,-0.951,-4.622]],
  "J": [[-0.055,-4.622,1.86,-4.609,1.86,1.743,1.805,2.294,1.653,2.845,1.392,3.355,1.171,3.644,0.937,3.878,0.606,4.126,0.124,4.374,-0.358,4.526,-1.075,4.622,-1.86,4.622,-1.86,2.886,-1.171,2.886,-0.964,2.859,-0.675,2.762,-0.427,2.597,-0.262,2.418,-0.138,2.184,-0.083,1.991,-0.055,-4.622]],
  "K": [[-3.768,-4.622,-1.853,-4.609,-1.853,-0.82,1.316,-4.622,3.699,-4.622,3.686,-4.567,3.341,-4.182,3.286,-4.085,2.942,-3.699,2.886,-3.603,2.611,-3.3,2.556,-3.203,2.211,-2.818,2.156,-2.721,1.812,-2.335,1.757,-2.239,1.412,-1.853,1.357,-1.757,1.288,-1.702,0.586,-0.834,3.782,4.622,1.536,4.622,-0.71,0.723,-1.853,2.087,-1.853,4.622,-3.782,4.622,-3.768,-4.622]],
  "L": [[-2.9,-4.622,-0.985,-4.609,-0.985,2.942,2.914,2.942,2.914,4.622,-2.914,4.622,-2.9,-4.622]],
  "M": [[-4.822,-4.622,-2.976,-4.622,0.041,-0.613,2.99,-4.622,4.836,-4.622,4.836,4.622,2.921,4.622,2.921,-1.316,2.714,-1.082,2.632,-0.944,2.576,-0.902,2.108,-0.269,1.571,0.393,1.488,0.53,1.047,1.068,0.152,2.253,-0.124,2.266,-2.893,-1.454,-2.907,4.622,-4.836,4.622,-4.822,-4.622]],
  "N": [[-3.768,-4.622,-2.308,-4.622,1.853,0.861,1.867,-4.622,3.782,-4.622,3.782,4.622,2.294,4.622,1.564,3.644,1.536,3.575,1.33,3.327,1.302,3.258,1.054,2.955,1.026,2.886,0.82,2.638,0.792,2.57,0.544,2.266,0.517,2.198,0.31,1.95,0.282,1.881,0.034,1.578,0.007,1.509,-0.2,1.261,-0.227,1.192,-0.475,0.889,-0.503,0.82,-0.71,0.572,-0.737,0.503,-0.985,0.2,-1.013,0.131,-1.219,-0.117,-1.247,-0.186,-1.454,-0.434,-1.481,-0.503,-1.729,-0.806,-1.839,-0.985,-1.853,4.622,-3.782,4.622,-3.768,-4.622]],
  "O": [[-0.324,-4.767,0.31,-4.767,0.641,-4.74,1.219,-4.643,1.578,-4.547,1.936,-4.423,2.363,-4.23,2.749,-4.009,3.272,-3.624,3.865,-3.017,4.071,-2.742,4.319,-2.342,4.526,-1.915,4.691,-1.46,4.815,-0.951,4.884,-0.4,4.898,0.041,4.87,0.537,4.802,0.992,4.664,1.516,4.498,1.943,4.25,2.425,3.989,2.824,3.686,3.196,3.355,3.527,2.983,3.83,2.583,4.092,2.129,4.326,1.757,4.478,1.192,4.643,0.71,4.726,0.255,4.767,-0.255,4.767,-0.723,4.726,-1.137,4.657,-1.605,4.533,-2.142,4.326,-2.57,4.106,-2.955,3.858,-3.286,3.596,-3.672,3.224,-3.672,3.196,-3.947,2.893,-4.223,2.494,-4.485,1.998,-4.622,1.667,-4.76,1.226,-4.857,0.744,-4.898,0.344,-4.898,-0.358,-4.857,-0.772,-4.76,-1.254,-4.609,-1.736,-4.457,-2.094,-4.209,-2.549,-3.92,-2.962,-3.686,-3.21,-3.686,-3.238,-3.3,-3.61,-2.983,-3.858,-2.625,-4.092,-2.142,-4.34,-1.798,-4.478,-1.233,-4.643,-0.765,-4.726,-0.324,-4.767],[-0.255,-3.031,-0.902,-2.921,-1.247,-2.797,-1.55,-2.645,-1.991,-2.328,-2.335,-1.97,-2.597,-1.584,-2.762,-1.24,-2.859,-0.964,-2.969,-0.386,-2.969,0.372,-2.859,0.951,-2.638,1.502,-2.294,2.012,-1.977,2.328,-1.784,2.48,-1.426,2.7,-0.861,2.921,-0.351,3.017,0.338,3.017,0.847,2.921,1.44,2.687,1.95,2.342,2.211,2.094,2.211,2.067,2.404,1.86,2.694,1.364,2.886,0.799,2.969,0.22,2.955,-0.413,2.818,-1.061,2.57,-1.612,2.335,-1.956,1.95,-2.356,1.44,-2.7,0.889,-2.921,0.255,-3.031,-0.255,-3.031]],
  "P": [[-3.396,-4.622,0.145,-4.622,0.778,-4.581,1.426,-4.443,1.798,-4.306,2.17,-4.113,2.473,-3.892,2.694,-3.686,2.694,-3.658,2.9,-3.438,3.093,-3.134,3.245,-2.79,3.341,-2.446,3.41,-1.963,3.41,-1.371,3.3,-0.737,3.176,-0.393,2.928,0.034,2.79,0.214,2.666,0.324,2.666,0.351,2.335,0.641,2.032,0.834,1.619,1.026,1.33,1.123,0.82,1.233,0.379,1.274,-1.481,1.274,-1.481,4.622,-3.41,4.622,-3.396,-4.622],[-1.467,-2.942,-1.481,-0.406,0.462,-0.42,0.682,-0.475,0.916,-0.586,1.123,-0.737,1.247,-0.875,1.398,-1.137,1.467,-1.357,1.495,-1.564,1.481,-1.908,1.412,-2.17,1.316,-2.363,1.206,-2.514,1.013,-2.694,0.668,-2.873,0.296,-2.942,-1.467,-2.942]],
  "Q": [[-0.324,-5.249,0.517,-5.236,1.219,-5.125,1.936,-4.905,2.611,-4.574,3.19,-4.175,3.699,-3.692,4.154,-3.1,4.526,-2.397,4.691,-1.943,4.774,-1.626,4.884,-0.882,4.898,-0.441,4.87,0.055,4.802,0.51,4.691,0.951,4.416,1.64,3.989,2.342,3.686,2.714,3.355,3.045,2.9,3.389,3.975,5.249,1.95,5.249,1.316,4.133,0.434,4.271,-0.448,4.271,-1.261,4.147,-1.77,3.996,-2.142,3.844,-2.57,3.624,-2.955,3.376,-3.286,3.114,-3.672,2.742,-3.672,2.714,-3.906,2.466,-4.223,2.012,-4.54,1.392,-4.76,0.744,-4.857,0.262,-4.898,-0.138,-4.898,-0.84,-4.857,-1.254,-4.719,-1.888,-4.526,-2.425,-4.209,-3.031,-3.865,-3.513,-3.438,-3.968,-3.41,-3.968,-3.3,-4.092,-2.983,-4.34,-2.625,-4.574,-1.95,-4.905,-1.454,-5.07,-0.861,-5.194,-0.324,-5.249],[-0.255,-3.513,-0.902,-3.403,-1.247,-3.279,-1.55,-3.128,-1.991,-2.811,-2.335,-2.452,-2.597,-2.067,-2.762,-1.722,-2.859,-1.447,-2.969,-0.868,-2.969,-0.11,-2.859,0.468,-2.638,1.02,-2.294,1.529,-1.977,1.846,-1.784,1.998,-1.426,2.218,-0.861,2.439,-0.351,2.535,0.338,2.535,0.393,2.521,0.379,2.48,-0.792,0.441,1.192,0.441,1.991,1.819,2.211,1.612,2.211,1.584,2.404,1.378,2.611,1.047,2.804,0.606,2.886,0.317,2.955,-0.096,2.955,-0.896,2.818,-1.543,2.57,-2.094,2.335,-2.439,1.95,-2.838,1.44,-3.183,0.889,-3.403,0.255,-3.513,-0.255,-3.513]],
  "R": [[-3.644,-4.622,-0.117,-4.622,0.406,-4.595,0.778,-4.54,1.33,-4.388,1.908,-4.113,2.308,-3.81,2.611,-3.479,2.762,-3.258,2.914,-2.969,3.024,-2.666,3.107,-2.322,3.148,-1.977,3.148,-1.357,3.093,-0.958,2.914,-0.393,2.749,-0.09,2.583,0.145,2.198,0.544,1.894,0.765,1.564,0.93,1.564,0.971,3.658,4.622,1.509,4.622,-0.365,1.274,-1.729,1.274,-1.729,4.622,-3.658,4.622,-3.644,-4.622],[-1.715,-2.942,-1.729,-0.406,0.117,-0.406,0.282,-0.434,0.654,-0.586,0.861,-0.737,0.985,-0.875,1.15,-1.164,1.206,-1.357,1.233,-1.55,1.219,-1.908,1.192,-2.046,1.082,-2.322,0.958,-2.501,0.751,-2.694,0.448,-2.859,0.048,-2.942,-1.715,-2.942]],
  "S": [[-0.296,-4.767,0.296,-4.767,1.026,-4.657,1.536,-4.492,2.087,-4.216,2.528,-3.899,2.942,-3.486,3.3,-2.962,3.534,-2.439,1.977,-1.722,1.853,-1.984,1.688,-2.246,1.33,-2.632,0.93,-2.893,0.503,-3.045,0.255,-3.086,-0.09,-3.1,-0.365,-3.072,-0.696,-2.976,-0.834,-2.907,-1.054,-2.742,-1.164,-2.604,-1.261,-2.411,-1.302,-2.246,-1.302,-1.956,-1.274,-1.832,-1.15,-1.584,-0.958,-1.392,-0.792,-1.281,-0.544,-1.171,1.605,-0.482,2.294,-0.152,2.666,0.11,3.024,0.468,3.217,0.744,3.341,0.992,3.451,1.309,3.506,1.584,3.534,1.929,3.493,2.494,3.327,3.045,3.203,3.293,2.997,3.596,2.597,4.009,2.129,4.326,1.564,4.574,1.206,4.671,0.792,4.74,0.117,4.767,-0.572,4.698,-1.233,4.519,-1.812,4.257,-2.142,4.051,-2.446,3.816,-2.845,3.417,-3.038,3.169,-3.272,2.797,-3.534,2.204,-3.534,2.163,-3.506,2.149,-1.963,1.474,-1.66,2.012,-1.509,2.204,-1.192,2.521,-0.792,2.797,-0.351,2.99,0.145,3.086,0.572,3.086,0.916,3.017,1.192,2.893,1.33,2.797,1.454,2.673,1.564,2.508,1.646,2.191,1.619,1.86,1.509,1.626,1.343,1.447,1.206,1.35,0.944,1.226,-1.261,0.51,-1.963,0.165,-2.39,-0.152,-2.68,-0.455,-2.969,-0.909,-3.134,-1.364,-3.203,-1.832,-3.203,-2.232,-3.148,-2.632,-2.983,-3.141,-2.818,-3.444,-2.625,-3.706,-2.225,-4.092,-1.991,-4.257,-1.66,-4.436,-1.04,-4.657,-0.696,-4.726,-0.296,-4.767]],
  "T": [[-3.286,-4.622,3.286,-4.609,3.286,-2.942,0.985,-2.942,0.985,4.622,-0.944,4.622,-0.944,-2.942,-3.286,-2.942,-3.286,-4.622]],
  "U": [[-3.768,-4.698,-1.853,-4.684,-1.853,1.24,-1.812,1.516,-1.702,1.86,-1.564,2.122,-1.426,2.315,-1.178,2.563,-0.958,2.714,-0.71,2.838,-0.365,2.935,-0.131,2.962,0.296,2.948,0.558,2.893,0.82,2.797,1.082,2.645,1.206,2.549,1.509,2.218,1.715,1.846,1.784,1.653,1.867,1.171,1.867,-4.698,3.782,-4.698,3.782,1.447,3.754,1.708,3.672,2.122,3.589,2.384,3.3,2.99,2.942,3.472,2.652,3.761,2.377,3.982,2.005,4.216,1.633,4.395,1.247,4.533,0.834,4.629,0.145,4.698,-0.406,4.684,-0.737,4.643,-1.137,4.56,-1.522,4.436,-2.142,4.133,-2.707,3.706,-3.162,3.183,-3.369,2.852,-3.575,2.397,-3.699,1.97,-3.768,1.502,-3.768,-4.698]],
  "V": [[-4.264,-4.622,-2.184,-4.622,-2.156,-4.595,-0.007,2.129,0.034,2.06,2.17,-4.622,4.278,-4.609,1.123,4.622,-1.123,4.622,-4.154,-4.223,-4.278,-4.595,-4.264,-4.622]],
  "W": [[-5,-3.691,-3.339,-3.691,-2.107,1.557,-2.085,1.535,-0.787,-3.691,0.798,-3.68,2.096,1.557,3.328,-3.68,4.989,-3.691,4.978,-3.581,3.075,3.691,1.282,3.691,0.006,-1.249,-0.017,-1.227,-1.282,3.691,-3.075,3.691,-5,-3.691]],
  "X": [[-4.078,-4.622,-1.888,-4.622,0,-1.743,1.888,-4.622,4.078,-4.622,4.078,-4.581,3.913,-4.361,3.899,-4.306,3.679,-4.002,3.665,-3.947,3.472,-3.686,3.458,-3.63,3.238,-3.327,3.224,-3.272,3.031,-3.01,3.017,-2.955,2.797,-2.652,2.783,-2.597,2.563,-2.294,2.549,-2.239,2.356,-1.977,2.342,-1.922,2.122,-1.619,2.108,-1.564,1.888,-1.261,1.874,-1.206,1.075,0.007,4.092,4.622,1.874,4.622,0.014,1.757,-0.276,2.156,-0.289,2.211,-1.888,4.622,-4.092,4.622,-1.075,0.021,-1.088,-0.048,-1.199,-0.186,-1.212,-0.241,-4.037,-4.512,-4.078,-4.622]],
  "Y": [[-4.009,-4.622,-1.832,-4.622,0,-1.385,0.248,-1.784,0.289,-1.894,1.846,-4.622,4.023,-4.622,4.009,-4.554,3.899,-4.402,3.872,-4.319,3.72,-4.099,3.555,-3.782,3.403,-3.562,3.238,-3.245,3.086,-3.024,2.921,-2.707,2.769,-2.487,2.604,-2.17,0.978,0.558,0.978,4.622,-0.951,4.622,-0.951,0.586,-2.632,-2.239,-2.659,-2.322,-2.811,-2.542,-2.838,-2.625,-2.99,-2.845,-3.017,-2.928,-3.169,-3.148,-3.196,-3.231,-3.348,-3.451,-3.513,-3.768,-3.665,-3.989,-3.692,-4.071,-3.844,-4.292,-3.872,-4.374,-4.023,-4.595,-4.009,-4.622]],
  "Z": [[-3.128,-4.622,3.252,-4.622,3.238,-3.024,-0.923,2.942,3.376,2.942,3.376,4.622,-3.376,4.622,-3.362,3.038,0.827,-2.928,-3.128,-2.942,-3.128,-4.622]],
};
return { outlines };
})();

// modules/clipper-avatar.js
const module12 = (() => {

const { noise } = module10;
const { outlines } = module11;

const palettes = [
  { tint: '#fc4b84', from: '#ffcf98', to: '#ff6395' },
  { tint: '#1b85ed', from: '#9dffdc', to: '#34bfff' },
  { tint: '#ff6738', from: '#ffda7c', to: '#ff6159' },
  { tint: '#6759ff', from: '#9befff', to: '#8965ff' },
  { tint: '#ff512d', from: '#ffadda', to: '#ff5e37' },
  { tint: '#2a71ff', from: '#6effeb', to: '#5480ff' },
  { tint: '#ea328e', from: '#ffcced', to: '#ff4e97' },
  { tint: '#a047ff', from: '#ff98fb', to: '#797dff' },
  { tint: '#ff6250', from: '#ffe19d', to: '#ff643e' },
  { tint: '#6e6cfa', from: '#99ecff', to: '#ad73ff' },
];

const hasLetter = letter => Boolean(outlines[letter]);

const half = 7, step = 6 / half;
const fields = new Map();

function field(letter) {
  if (fields.has(letter)) return fields.get(letter);
  const paths = outlines[letter]?.map(path => path.map(v => v * .8));
  if (!paths) return [];
  const points = [];
  for (let y = -half; y <= half; y++) for (let x = -half; x <= half; x++) {
    const u = x * step, v = y * step;
    if (u*u + v*v > 39.00001) continue;
    let d = Infinity, inside = false;
    for (const path of paths) {
      for (let i = 0; i < path.length - 2; i += 2) {
        const x0 = path[i], y0 = path[i+1], dx = path[i+2] - x0, dy = path[i+3] - y0;
        const px = u - x0, py = v - y0;
        if ((y0 > v) !== (y0 + dy > v) && u < x0 + py*dx/dy) inside = !inside;
        const t = Math.max(0, Math.min(1, (px*dx + py*dy) / (dx*dx + dy*dy || 1)));
        const ex = px - dx*t, ey = py - dy*t;
        d = Math.min(d, ex*ex + ey*ey);
      }
    }
    const distance = (inside ? -1 : 1) * Math.sqrt(d);
    const weight = 1 / (1 + Math.exp((distance - .7 * (.6 - 1)) / .21));
    points.push({x, y, u, v, size:.12 + 1.4 * weight});
  }
  fields.set(letter, points);
  return points;
}

function avatarDots(letter, seed) {
  const dots = [];
  for (const {x, y, u, v, size} of field(letter)) {
    const r = size * (1 + .59 * noise(seed,x,y,1));
    if (r < .005 || (r < .28 && noise(seed,x,y,2) < .22)) continue;
    const cx = 22 + u*3.07 + .36*step*noise(seed,x,y,3);
    const cy = 22 + v*3.07 + .36*step*(12/13)*noise(seed,x,y,4);
    dots.push([+cx.toFixed(2), +cy.toFixed(2), +(r*step).toFixed(2)]);
  }
  return dots;
}

const SIZE = 44, COLUMNS = 10;

async function maskSheet(avatars) {
  const rows = Math.ceil(avatars.length / COLUMNS);
  const scale = Math.max(2, Math.ceil(devicePixelRatio || 1));
  const width = COLUMNS * SIZE, height = rows * SIZE;
  const dots = avatars.map(({ letter, seed }, i) => {
    const left = i % COLUMNS * SIZE, top = Math.floor(i / COLUMNS) * SIZE;
    return avatarDots(letter, seed).map(([x, y, r]) =>
      `<circle cx="${(left + x).toFixed(2)}" cy="${(top + y).toFixed(2)}" r="${r}"/>`).join('');
  }).join('');
  // Through an SVG, because canvas arcs lose the faintest dots.
  const image = new Image(width * scale, height * scale);
  image.src = 'data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}">${dots}</svg>`);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  canvas.getContext('2d').drawImage(image, 0, 0);
  const blob = await new Promise(resolve => canvas.toBlob(resolve));
  return {
    url: `url("${URL.createObjectURL(blob)}")`,
    size: `${COLUMNS * 100}% ${rows * 100}%`,
    position: i => `${i % COLUMNS * 100 / (COLUMNS - 1)}% ${rows > 1 ? Math.floor(i / COLUMNS) * 100 / (rows - 1) : 0}%`,
  };
}
return { palettes, hasLetter, maskSheet };
})();

// modules/earnings-band.js
const module13 = (() => {

const { $, prefersReducedMotion, whenQuiet } = module1;
const { hasLetter, maskSheet, palettes } = module12;

const SECONDS_PER_CARD = 2.85;

// Keep the CSS loop's position continuous, including rapid changes of
// direction. Only run a frame callback during the short speed transitions.
function bindBandControls(viewport, track) {
  if (!viewport || !track.getAnimations) return;
  const loop = () => track.getAnimations().find(a => a.animationName === 'earnings-band-slide');
  let frame = 0, resume = 0, drag = null;
  function glide(stop, touch = false) {
    clearTimeout(resume);
    cancelAnimationFrame(frame);
    const slide = loop();
    if (!slide || drag) return;
    const start = performance.now(), from = slide.playbackRate;
    const duration = stop ? 125 : touch ? 320 : 275;
    const kick = touch ? 2.25 : 3.1;
    function tick(now) {
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      const rate = stop ? from * (1-t)**2 : 1 + (1-from) * (1-t)**2 * (kick*t-1);
      slide.updatePlaybackRate(rate);
      if (t<1) frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
  }
  viewport.addEventListener('pointerenter',e=>{
    if (e.pointerType==='mouse') glide(true);
  });
  viewport.addEventListener('pointerleave',e=>{
    if (e.pointerType==='mouse') glide(false);
  });

  // The card coming up from the right compresses the gap a little more.
  // Animate translate separately from the hovered card's vertical lift.
  const recoils = new WeakMap();
  function recoil(card, travel) {
    if (!card) return;
    const running = recoils.get(card);
    if (!travel && !running) return;
    const start = running ? getComputedStyle(card).translate : 'none';
    running?.cancel();
    const frames = travel ? [
      { translate: start, easing: 'cubic-bezier(.25,.55,.45,1)' },
      { translate: -travel + 'px', offset: .26, easing: 'ease-in-out' },
      { translate: travel * .28 + 'px', offset: .62, easing: 'ease-in-out' },
      { translate: 'none' },
    ] : [{ translate: start, easing: 'ease-out' }, { translate: 'none' }];
    const motion = card.animate(frames, { duration: travel ? 440 : 110 });
    recoils.set(card, motion);
    motion.onfinish = () => {
      if (recoils.get(card) === motion) recoils.delete(card);
    };
  }
  track.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse' || drag || prefersReducedMotion()) return;
    const card = e.target.closest('.band-card');
    if (!card || card.contains(e.relatedTarget)) return;
    recoil(card, 0);
    recoil(card.previousElementSibling, 5);
    recoil(card.nextElementSibling, 7);
  });

  // Scrub the existing loop so a drag across the seam stays continuous.
  viewport.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || !e.isPrimary || drag) return;
    const slide = loop();
    if (!slide) return;
    clearTimeout(resume);
    cancelAnimationFrame(frame);
    slide.playbackRate = 0;
    const first = track.firstElementChild;
    const copy = track.children[track.children.length / 2];
    drag = {
      id: e.pointerId, x: e.clientX, slide, start: slide.currentTime,
      duration: slide.effect.getTiming().duration,
      distance: copy.getBoundingClientRect().left - first.getBoundingClientRect().left,
    };
    viewport.setPointerCapture(e.pointerId);
  });
  viewport.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return;
    const { x, start, duration, distance, slide } = drag;
    const time = start + (x - e.clientX) * duration / distance;
    slide.currentTime = ((time % duration) + duration) % duration;
  });
  function release(e) {
    if (e.pointerId !== drag?.id) return;
    drag = null;
    resume = setTimeout(() => glide(false, true), e.type === 'pointerup' ? 450 : 0);
  }
  viewport.addEventListener('pointerup', release);
  viewport.addEventListener('pointercancel', release);
  viewport.addEventListener('lostpointercapture', release);
  if (viewport.matches(':hover') && matchMedia('(hover: hover)').matches) glide(true);
}

function initEarningsBand() {
  const band = $('[data-earnings-band]');
  if (!band) return;
  const track = $('.earnings-band__track', band);
  if (track) whenQuiet(band, () => build(band, track));
}

async function build(band, track) {
  const cards = Array.from(track.children);
  // Keep the original text as a fallback. Copies inherit the same mask and hue.
  if (CSS.supports('mask-image', 'linear-gradient(black, transparent)')) {
    // Alternate shuffled warm and cool swatches so adjacent cards stay distinct.
    const bags = [[], []];
    const first = Math.floor(Math.random() * 1000000);
    const avatars = cards.map((card, index) => {
      const element = card.querySelector('.band-card__avatar');
      return { element, letter: element?.textContent.trim()[0], seed: (first + 7919 * index) % 1000000 };
    }).filter(({ letter }) => hasLetter(letter));
    const sheet = await maskSheet(avatars);
    band.style.setProperty('--dot-sheet', sheet.url);
    band.style.setProperty('--dot-sheet-size', sheet.size);
    avatars.forEach(({ element }, index) => {
      const family = (index + first) % 2;
      const bag = bags[family];
      if (!bag.length) {
        for (let i=family; i<palettes.length; i+=2) bag.push(i);
      }
      const [swatch] = bag.splice(Math.floor(Math.random() * bag.length), 1);
      const palette = palettes[swatch];
      element.style.setProperty('--dot-tint', palette.tint);
      element.style.setProperty('--dot-start', palette.to);
      element.style.setProperty('--dot-end', palette.from);
      element.style.setProperty('--dot-position', sheet.position(index));
      element.classList.add('is-halftone');
    });
  }
  if (prefersReducedMotion()) return;
  for (const card of cards) {
    const copy = card.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    for (const img of copy.querySelectorAll('img')) img.alt = '';
    track.appendChild(copy);
  }
  band.style.setProperty('--band-duration', `${Math.round(cards.length * SECONDS_PER_CARD)}s`);
  band.classList.add('is-looping');
  bindBandControls(band.querySelector('.earnings-band__viewport'), track);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      band.classList.toggle('is-paused', !entry.isIntersecting);
    }).observe(band);
  }
}
return { initEarningsBand };
})();

// modules/globe/math.js
const module14 = (() => {
const clamp = t => Math.max(0, Math.min(1, t));

function ease(t) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}

const BASE_RADIUS = 208;
return { clamp, ease, BASE_RADIUS };
})();

// modules/globe/settings.js
const module15 = (() => {

const settings = {
  // Scroll
  fadeFrom: .7,       // how far the reveal is (0 to 1) when the globe is mid-screen.
                      // The dots start fading at .7; lower = the fade starts later

  // Sphere
  surface: .23,       // opacity of the dark ball
  edgeWidth: 1.8,     // rim, px
  edge: .85,          // rim opacity
  glow: 2,            // halo spread ×
  glowOpacity: .6,
  turn: .05,          // idle rotation, radians per second

  // Dots
  gridSize: .5,       // resting dot size ×
  gridLight: 1.05,    // brightness ×
  twinkle: .25,       // opacity of the glints
  twinkleRate: .5,    // ×

  // Avatars (colours are the page's own CSS variables)
  background: '--brand',
  icon: '--text-on-orange',
  iconSize: .55,      // of the avatar
  borderWidth: 1.1,   // px

  // Signals between avatars
  gap: .42,           // pause between launches, s
  flight: .9,         // s
  jitter: .1,         // ± on gap and flight, s
  spark: .95,         // spark length ×
  every: 3,           // every 3rd signal wraps behind the globe
  face: 2.9,          // how long a trail lasts, s
  rim: 7.6,           // same, for the wrapping ones
  outline: .42,       // resting opacity of the wrapping trails

  // The wave of dots around an avatar when a signal lands
  peak: 1.2,          // dot size ×
  variation: 1.5,     // ×
  reach: 1.1,         // ×
  width: 1.65,        // ×
  duration: .95,      // s
  spawnWave: .55,     // strength of the softer wave when an avatar appears

  // The ring and the press of the avatar itself
  ping: 1.75,         // s
  ringWidth: 1.6,     // px
  burst: .1,          // glow on arrival
  pop: .1,            // growth on arrival
  dip: .06,           // shrink on arrival
};
return { settings };
})();

// modules/globe/signals.js
const module16 = (() => {

const { BASE_RADIUS, clamp } = module14;
const { settings } = module15;

const { hypot, abs, min, max } = Math;
const LEAD = .18; // s between the launch pulse and the spark leaving
const out = t => 1 - (1 - clamp(t)) ** 3;

// Project a bow through the spherical midpoint. Keep the two endpoints
// attached to their seats through scroll, rotation and pointer parallax.
function arc(a, b, cx, cy, r, side) {
  const dx = b.x - a.x, dy = b.y - a.y, len = hypot(dx, dy) || 1;
  const x = (a.x + b.x) / 2 - cx, y = (a.y + b.y) / 2 - cy;
  const scale = 1.045 / hypot(x / r, y / r, (a.z + b.z) / 2) - 1;
  const lift = min(.23 * r, max(.13 * len, abs(y * dx - x * dy) * scale / len));
  const bx = -dy / len * lift * side, by = dx / len * lift * side;
  return t => {
    const k = 4 * t * (1 - t);
    return [a.x + t * dx + k * bx, a.y + t * dy + k * by];
  };
}

// Lift a great-circle route off the surface. Both endpoints already use
// the globe's current camera transform, including the hidden seat's depth.
function orbit(front, back, cx, cy, r, incoming) {
  const ax = front.x - cx, ay = front.y - cy, bx = back.x - cx, by = back.y - cy;
  const dot = (ax * bx + ay * by) / (r * r) + front.z * back.z;
  const angle = Math.acos(max(-.9999, min(.9999, dot)));
  const scale = 1 / Math.sin(angle);
  function project(t) {
    const height = 1 + .168 * Math.sin(Math.PI * t);
    const u = height * scale * Math.sin((1 - t) * angle), v = height * scale * Math.sin(t * angle);
    return [cx + u * ax + v * bx, cy + u * ay + v * by, u * front.z + v * back.z];
  }
  // Cut the path where it passes behind the opaque disk. The spark and
  // its afterglow use the same cut, including on the way back into view.
  let lo = 0, hi = 1;
  for (let i = 0; i < 11; i++) {
    const mid = (lo + hi) / 2, [x, y, z] = project(mid);
    if (z < 0 && (x - cx) ** 2 + (y - cy) ** 2 < r * r) hi = mid;
    else lo = mid;
  }
  return t => project(lo * (incoming ? 1 - t : t));
}

function chooseOrbit({ nodes, rear, cx, cy, r }, routes, recent, incoming) {
  // Give the remaining outlines some space as the globe rotates.
  const outlines = [];
  for (const route of routes) {
    if (!route.rear) continue;
    const front = nodes.find(n => n.person === route.from || n.person === route.to);
    const back = rear.find(n => n.person === route.rear);
    if (front && back) outlines.push(orbit(front, back, cx, cy, r, false)(.62));
  }
  let best = null, score = -Infinity;
  for (const a of nodes) {
    if (!a.person.open || a.z < .32 || a.z > .84) continue;
    const busy = routes.some(t => t.age < LEAD + t.duration && (t.from === a.person || t.to === a.person));
    for (const b of rear) {
      if (b.z > -.35 || b.z < -.91 || recent.includes(b.person)) continue;
      const chord = hypot((a.x - b.x) / r, (a.y - b.y) / r, a.z - b.z);
      if (chord < 1.02 || chord > 1.68) continue;
      const point = orbit(a, b, cx, cy, r, false);
      const [x, y] = point(1), span = hypot(a.x - x, a.y - y) / r;
      if (span < .48 || span > 1.28) continue;
      let clear = 1;
      for (let i = 1; i <= 12; i++) {
        const [u, v] = point(i / 12);
        for (const n of nodes) {
          if (n !== a) clear = min(clear, hypot(n.x - u, n.y - v) / n.radius - 1.25);
        }
      }
      if (clear < 0) continue;
      const [u, v] = point(.62);
      let overlap = 0;
      for (const [ox, oy] of outlines) overlap = max(overlap, 1 - hypot(u - ox, v - oy) / (.86 * r));
      if (overlap > .98) continue;
      const value = clear - abs(span - .88) - abs(a.z - .55) - abs(a.z + b.z) * .6
        - (busy ? 3 : 0) - (recent.includes(a.person) ? 1 : 0) - 2 * overlap;
      if (value > score) {
        score = value;
        best = { from: incoming ? b.person : a.person, to: incoming ? a.person : b.person, rear: b.person, age: 0 };
      }
    }
  }
  return best;
}

function chooseArc({ nodes, cx, cy, r }, routes, recent) {
  const ready = nodes.filter(n => n.person.open && n.z > .34);
  const busy = new Set(), paths = [];
  let receiver;
  for (const route of routes) {
    if (route.age >= LEAD + route.duration) {
      receiver = route.to;
      continue;
    }
    busy.add(route.from); busy.add(route.to);
    if (route.rear) continue;
    const a = nodes.find(n => n.person === route.from), b = nodes.find(n => n.person === route.to);
    if (!a || !b) continue;
    const point = arc(a, b, cx, cy, r, route.side);
    for (let i = 1; i < 10; i++) paths.push(point(i / 10));
  }
  let best = null, score = -Infinity;
  for (const a of ready) for (const b of ready) {
    const len = hypot(b.x - a.x, b.y - a.y) / r;
    if (len < .56 || len > 1.64) continue;
    const from = a.person, to = b.person;
    // Keep an old arc from lighting up in reverse while it is fading.
    if (routes.some(t => (t.from === from && t.to === to) || (t.from === to && t.to === from))) continue;
    const relay = receiver === from;
    const side = Math.sign((b.x - a.x) * (a.y - cy) - (b.y - a.y) * (a.x - cx)) || 1;
    const point = arc(a, b, cx, cy, r, side);
    // Avoid sweeping through a third avatar, especially near the limb.
    let clear = 1, space = 1;
    for (let i = 1; i < 12; i++) {
      const [x, y] = point(i / 12);
      for (const n of nodes) {
        if (n === a || n === b) continue;
        clear = min(clear, hypot(n.x - x, n.y - y) / n.radius - 1.3);
      }
      for (const [u, v] of paths) space = min(space, ((u - x) ** 2 + (v - y) ** 2) / (.32 * r) ** 2);
    }
    if (clear < 0) continue;
    const value = (relay ? 1.4 : 0) + clear * .35 - abs(len - 1.13) + .18 * (a.z + b.z)
      + space * 2 - (busy.has(from) ? 3 : 0) - (busy.has(to) ? 3 : 0)
      - (recent.includes(to) ? 1.5 : 0) - (recent.includes(from) && !relay ? 1 : 0);
    if (value > score) { score = value; best = { from, to, side, age: 0 }; }
  }
  return best;
}

// The same taper as the timeline spark, bent along the route. Both sides
// meet at the tip. The widest section sits 88% of the way along the tail.
function drawSpark(g, point, start, end, unit) {
  const [x, y] = point(start), [u, v] = point(end);
  const fill = g.createLinearGradient(x, y, u, v);
  fill.addColorStop(0, '#ff683900'); fill.addColorStop(.6, '#ff6839');
  fill.addColorStop(.9, '#ffd9c7'); fill.addColorStop(1, '#ffd9c780');
  g.beginPath();
  for (const side of [1, -1]) {
    for (let i = 0; i <= 16; i++) {
      const t = side === 1 ? i / 16 : 1 - i / 16;
      const p = start + (end - start) * t;
      const [a, b] = point(p), [c, d] = point(p + .001);
      const w = side * 2.35 * unit * min(t / .88, (1 - t) / .12) / (hypot(c - a, d - b) || 1);
      g.lineTo(a - (d - b) * w, b + (c - a) * w);
    }
  }
  g.closePath();
  g.fillStyle = fill;
  g.shadowColor = '#ff6839'; g.shadowBlur = 6 * unit; g.fill();
  g.shadowBlur = 0;
}

function drawRing(g, n, t, unit, alpha, received) {
  const duration = settings.ping;
  if (t < 0 || t >= duration) return;
  const wave = out(t / duration), flash = out(t / LEAD) * (1 - out((t - LEAD) / (.8 * duration / 1.1)));
  n.ping = max(n.ping, flash * alpha);
  // Only the receiving badge compresses. A short press and a gentler
  // recovery leave the expanding ring and the next launch untouched.
  if (received && t < .36) {
    const u = t < .11 ? t / .11 : (.36 - t) / .25;
    n.dip = max(n.dip, alpha * u * u * (3 - 2 * u));
  }
  g.globalAlpha = alpha * (1 - wave);
  g.lineWidth = settings.ringWidth * unit; g.strokeStyle = '#fa4948';
  g.beginPath(); g.arc(n.x, n.y, n.radius * (1 + wave * .98), 0, Math.PI * 2); g.stroke();
}

// Precompute the coral-to-ivory ramp so highlights change smoothly.
const hitColors = Array.from({ length: 101 }, (_, i) => {
  const t = (i / 100) ** 1.55;
  return `rgb(255,${Math.round(121 + 102 * t)},${Math.round(69 + 123 * t)})`;
});

function ripple(n, age, alpha) {
  const t = age / settings.duration;
  if (t <= 0 || t >= 1) return;
  const crest = 1 + 3.45 * settings.reach * t * (1.36 - .36 * t);
  const strength = alpha * min(1, t / .12) * (1 - t * t);
  for (const d of n.near) {
    if (!d.size) continue;
    const distance = hypot(d.x - n.x, d.y - n.y) / n.radius;
    const offset = (distance - crest) / (1.08 * settings.width);
    if (abs(offset) >= 1) continue;
    const light = strength * (1 - offset * offset) ** 2 * clamp((d.depth - .04) / .28);
    if (light <= d.power) continue;
    // Briefly give each dot back the weight it had while gathering.
    const gathered = min(1.95 * d.size, .18 * d.size + d.introSize * d.room);
    const peak = settings.peak * max(.12 * d.size, d.size + (gathered - d.size) * settings.variation);
    d.power = light;
    d.radius = d.size + (peak - d.size) * Math.sqrt(light);
    d.brightness = clamp(light * (.74 + .23 * d.gain));
    // Keep the warm base. Only the brighter, seeded points catch the
    // apricot and ivory highlights from the intro.
    const heat = clamp(light * (.68 + .46 * Math.sin(d.phase) + .28 * d.gain));
    d.color = hitColors[Math.round(100 * heat)];
    d.glint = clamp((heat - .63) / .37);
  }
}

function createSignals(g) {
  const routes = [], recent = [];
  let delay = 0, untilOrbit = 1, incoming = true, seed = 467772;
  const lifetime = route => route.rear ? settings.rim : settings.face;
  const vary = base => {
    seed = seed * 16807 % 2147483647;
    return max(.22, base + settings.jitter * (2 * (seed / 2147483647) - 1));
  };

  return function step(scene) {
    const { nodes, rear, cx, cy, r, dt, still } = scene;
    if (still || nodes.length < 2) {
      routes.length = recent.length = 0;
      delay = 0; untilOrbit = 1; incoming = true;
      return null;
    }
    for (let i = routes.length - 1; i >= 0; i--) {
      const t = routes[i];
      t.age += dt;
      const over = t.age >= LEAD + t.duration + max(lifetime(t), settings.duration, settings.ping);
      if (over || (t.from !== t.rear && !t.from.pop) || (t.to !== t.rear && !t.to.pop)) routes.splice(i, 1);
    }
    delay -= dt;
    if (delay <= 0) {
      const around = untilOrbit <= 0 ? chooseOrbit(scene, routes, recent, incoming) : null;
      const next = around || chooseArc(scene, routes, recent);
      delay = routes.length ? .12 : 0;
      if (next) {
        // The first avatar pop doubles as the launch pulse. Don't wait for
        // the grid to settle or play an extra wind-up on that first flight.
        if (!routes.length) next.age = LEAD;
        if (around) { incoming = !incoming; untilOrbit = settings.every - 1; }
        else untilOrbit--;
        next.duration = vary(settings.flight);
        delay = vary(settings.gap);
        routes.push(next);
        recent.unshift(next.to, next.from);
        recent.length = min(recent.length, 7);
      }
    }
    const visible = [];
    for (const route of routes) {
      const back = route.rear && rear.find(n => n.person === route.rear);
      const arrives = route.from === route.rear;
      const a = arrives ? back : nodes.find(n => n.person === route.from);
      const b = route.to === route.rear ? back : nodes.find(n => n.person === route.to);
      if (!a || !b) continue;
      const alpha = min(a.pop ?? 1, b.pop ?? 1, 1) * (back ? clamp(-back.z / .2) : 1);
      if (b !== back) ripple(b, route.age - LEAD - route.duration, alpha);
      visible.push({ route, back, arrives, a, b, alpha });
    }
    return () => paint(visible, cx, cy, r);
  };

  function paint(visible, cx, cy, r) {
    const unit = r / BASE_RADIUS;
    g.save();
    for (const { route, back, arrives, a, b, alpha } of visible) {
      const arrival = route.age - LEAD - route.duration;
      if (a !== back) drawRing(g, a, route.age, unit, alpha, false);
      if (b !== back) drawRing(g, b, arrival, unit, alpha, true);
      const point = back ? orbit(arrives ? b : a, back, cx, cy, r, arrives) : arc(a, b, cx, cy, r, route.side);
      const travel = clamp((route.age - LEAD) / route.duration);
      const [x0, y0] = point(0), [x1, y1] = point(1);
      const len = hypot(x1 - x0, y1 - y0) || 1;
      // Start and finish on the rims so arrivals coincide with the ring.
      const [mx, my] = point(.5);
      const speed = hypot(len, 4 * hypot(mx - (x0 + x1) / 2, my - (y0 + y1) / 2));
      const start = (a.radius || 0) * (a.pop ?? 1) / speed, end = 1 - (b.radius || 0) * (b.pop ?? 1) / speed;
      const head = start + (end - start) * (.62 * travel + .38 * out(travel));
      // The spark loses its glow promptly. Only a fine, steady rim line
      // remains, then eases out over the final three seconds.
      const heat = back ? 1 - out(arrival / 1.65) : 1;
      const life = lifetime(route);
      const fade = clamp((life - arrival) / min(life, 3));
      const opacity = back ? (settings.outline + (1 - settings.outline) * heat) * fade * fade * (3 - 2 * fade)
        : (1 - clamp(arrival / life)) ** 2;
      // Aim the fade along the outer half of the bow. A gradient across
      // the full chord can turn transparent before the curve reaches the rim.
      const line = back
        ? g.createLinearGradient(mx, my, arrives ? x0 : x1, arrives ? y0 : y1)
        : g.createLinearGradient(x0, y0, x1, y1);
      if (back) {
        line.addColorStop(0, '#ff6839c9');
        line.addColorStop(.46, '#ff7945');
        line.addColorStop(1, '#ff683900');
      } else {
        line.addColorStop(0, '#ff683959');
        line.addColorStop(.58, '#ff6839');
        line.addColorStop(1, '#fa4948');
      }
      g.strokeStyle = line; g.lineWidth = max(.8, unit * 1.12);
      g.beginPath(); g.moveTo(x0, y0);
      for (let i = 1; i <= 36; i++) g.lineTo(...point(i * head / 36));
      g.globalAlpha = clamp(.66 * alpha * opacity);
      g.shadowColor = '#ff502ac9'; g.shadowBlur = 7 * unit * heat; g.stroke(); g.shadowBlur = 0;
      if (travel > 0 && travel < 1) {
        const depth = back ? clamp(.72 + point(head)[2] * .74) : 1;
        g.globalAlpha = alpha * depth * min(1, travel / .06, (1 - travel) / .11);
        drawSpark(g, point, max(start, head - 52 * unit * settings.spark / len), head, unit * depth);
      }
    }
    g.restore();
  }
}
return { ripple, createSignals };
})();

// modules/globe/avatars.js
const module17 = (() => {

const { noise } = module10;
const { BASE_RADIUS, clamp, ease } = module14;
const { settings } = module15;
const { createSignals, ripple } = module16;

const { sin, cos, PI, sqrt, hypot } = Math;
const SEATS = 20;

// The app kit's Phosphor i-user avatar, in its original 24px viewBox.
const ICON = 'M21.6489 19.875C20.2211 17.4065 18.0208 15.6365 15.4529 14.7975C16.7231 14.0414 17.7099 12.8892 18.2619 11.5179C18.8139 10.1467 18.9004 8.63211 18.5083 7.20688C18.1162 5.78165 17.2671 4.52454 16.0914 3.6286C14.9156 2.73266 13.4783 2.24744 12.0001 2.24744C10.5219 2.24744 9.08463 2.73266 7.90891 3.6286C6.73318 4.52454 5.88406 5.78165 5.49195 7.20688C5.09984 8.63211 5.18641 10.1467 5.73837 11.5179C6.29033 12.8892 7.27716 14.0414 8.54732 14.7975C5.97951 15.6356 3.77919 17.4056 2.35138 19.875C2.29902 19.9604 2.26429 20.0554 2.24924 20.1544C2.23419 20.2534 2.23912 20.3544 2.26375 20.4515C2.28837 20.5486 2.33219 20.6397 2.39262 20.7196C2.45305 20.7995 2.52887 20.8664 2.61559 20.9165C2.70232 20.9666 2.7982 20.9988 2.89758 21.0113C2.99695 21.0237 3.09782 21.0161 3.19421 20.989C3.29061 20.9618 3.38059 20.9156 3.45884 20.8531C3.53709 20.7906 3.60203 20.713 3.64982 20.625C5.41607 17.5725 8.53794 15.75 12.0001 15.75C15.4623 15.75 18.5842 17.5725 20.3504 20.625C20.3982 20.713 20.4632 20.7906 20.5414 20.8531C20.6197 20.9156 20.7097 20.9618 20.806 20.989C20.9024 21.0161 21.0033 21.0237 21.1027 21.0113C21.2021 20.9988 21.2979 20.9666 21.3847 20.9165C21.4714 20.8664 21.5472 20.7995 21.6076 20.7196C21.6681 20.6397 21.7119 20.5486 21.7365 20.4515C21.7611 20.3544 21.7661 20.2534 21.751 20.1544C21.736 20.0554 21.7012 19.9604 21.6489 19.875ZM6.75013 8.99999C6.75013 7.96164 7.05804 6.9466 7.63492 6.08324C8.21179 5.21989 9.03173 4.54698 9.99104 4.14962C10.9504 3.75226 12.006 3.64829 13.0244 3.85086C14.0428 4.05344 14.9782 4.55345 15.7124 5.28768C16.4467 6.0219 16.9467 6.95736 17.1493 7.97576C17.3518 8.99416 17.2479 10.0498 16.8505 11.0091C16.4531 11.9684 15.7802 12.7883 14.9169 13.3652C14.0535 13.9421 13.0385 14.25 12.0001 14.25C10.6082 14.2485 9.27371 13.6949 8.28947 12.7107C7.30522 11.7264 6.75162 10.3919 6.75013 8.99999Z';

function createPainter(g) {
  const styles = getComputedStyle(g.canvas);
  const color = name => styles.getPropertyValue(name).trim();
  const base = color('--bg-base'), background = color(settings.background), icon = color(settings.icon);
  const hoverFill = color('--tint-strong'), hoverLine = color('--border-hover');
  const shape = new Path2D(ICON);
  function disk(x, y, r, fill, line, width) {
    g.beginPath(); g.arc(x, y, r, 0, PI * 2);
    g.fillStyle = fill; g.fill();
    if (line) { g.strokeStyle = line; g.lineWidth = width; g.stroke(); }
  }
  return (x, y, radius, unit, hover) => {
    g.save();
    g.globalAlpha = 1;
    // Opaque backing keeps passing dots outside the avatar.
    disk(x, y, radius + 2 * unit, base);
    disk(x, y, radius, background, background, settings.borderWidth * unit);
    if (hover > 0) {
      g.globalAlpha = hover;
      disk(x, y, radius, hoverFill, hoverLine, settings.borderWidth * unit);
      g.globalAlpha = 1;
    }
    const scale = 2 * radius * settings.iconSize / 24;
    g.translate(x, y); g.scale(scale, scale); g.translate(-12, -11.65);
    g.fillStyle = icon; g.fill(shape);
    g.restore();
  };
}

// Spread the seats around the sphere, then snap them to actual dots, so their
// position, depth and motion come from the grid's own projection.
function createPeople(seats) {
  return Array.from({ length: SEATS }, (_, i) => {
    const y = 1 - (i + .5) / (SEATS / 2), r = sqrt(1 - y * y), angle = .54 + i * PI * (3 - sqrt(5));
    const x = r * cos(angle), z = r * sin(angle);
    const score = p => x * p[0] + y * p[1] + z * p[2];
    const start = .22 * (1 - y) + .22 * ((7 * i + 3) % SEATS) / SEATS;
    return {
      pos: seats.reduce((best, p) => score(p) > score(best) ? p : best),
      // Bring the first pair forward into the gathering highlights, then
      // ease back to the existing stagger for the remaining seats.
      spawnAt: start * (.4 + .88 * ease((start - .15) / .23)),
      open: false, pop: 0, hover: 0, age: 0, near: [],
    };
  });
}

function createAvatarLayer(g, seats, positions) {
  const people = createPeople(seats);
  const paintAvatar = createPainter(g);
  const signals = createSignals(g);

  // Track only the grid points in each avatar's neighborhood. A fixed seed
  // keeps each highlight attached to its dot as the globe turns.
  const lights = new Map();
  for (const person of people) {
    const [a, b, c] = person.pos;
    positions.forEach((point, i) => {
      const [x, y, z] = point;
      const distance = hypot(a - x, b - y, c - z);
      if (distance > .81 || distance < .01) return;
      if (!lights.has(point)) {
        const rand = channel => noise(467772, i % 64, Math.floor(i / 64), channel);
        // Longitude lines converge near the poles. Leave room between dots.
        const room = Math.min(1, 1.32 * hypot(x, z));
        lights.set(point, { x: 0, y: 0, depth: 0, size: 0, introSize: 0, power: 0, room, gain: .82 + .28 * rand(9), phase: PI * rand(10) });
      }
      person.near.push(lights.get(point));
    });
  }

  let stage = 0, last = null, nodes = [], paintSignals;

  function begin() {
    for (const light of lights.values()) light.size = light.power = 0;
  }

  const lightAt = point => lights.get(point);

  function glow(x, y, r, power) {
    const fill = g.createRadialGradient(x, y, 0, x, y, r);
    fill.addColorStop(0, `rgba(255,97,37,${power})`);
    fill.addColorStop(.38, `rgba(255,85,29,${power * .4})`);
    fill.addColorStop(1, 'rgba(255,73,25,0)');
    g.fillStyle = fill;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  function update({ ink, project, r, progress, time, still, mx, my }) {
    const dt = last === null ? 0 : Math.min(.065, Math.max(0, time - last));
    last = time;
    // Start while the loose dots at the rim are still falling into place.
    // The time limit preserves the stagger on fast scrolls and deep links.
    const target = clamp((progress - .49) / .51);
    stage = still ? 1 : Math.min(target, stage + dt / 1.76);
    const unit = r / BASE_RADIUS, enlarge = r < 175 ? 1.23 : 1;
    // The scrolling camera turns quickly at first. Avoid introducing a
    // badge on the horizon that will disappear before its first arrival.
    const entryDepth = .295 + .105 * (1 - ease((progress - .65) / .25));
    const rear = [];
    nodes = people.map(person => {
      const [x, y, z] = project(person.pos);
      // These seats participate in routing only, never in the avatar pass.
      if (z < 0) rear.push({ person, x, y, z });
      // Separate entry/exit thresholds prevent chatter near the silhouette.
      // Once triggered the whole pop runs on the clock, even at slow scroll.
      person.open = stage > person.spawnAt + (person.open ? .006 : .026) && z > (person.open ? .218 : entryDepth);
      person.age = person.open ? person.age + dt : 0;
      person.pop = still || !stage || z <= 0 ? Number(person.open)
        : clamp(person.pop + (person.open ? dt / .34 : -dt / .205));
      const radius = unit * enlarge * (15 + 5 * ease(z));
      const hot = person.open && hypot(mx - x, my - y) < radius * 1.23;
      person.hover = still ? Number(hot) : clamp(person.hover + (hot ? 6 : -4) * dt);
      const bounce = sin(PI * person.pop);
      return {
        person, x, y, z, radius, near: person.near, hover: ease(person.hover),
        pop: ease(person.pop * 1.53) + .13 * bounce, burst: bounce, ping: 0, dip: 0,
      };
    }).filter(n => n.pop > .012).sort((a, b) => a.z - b.z);

    const [cx, cy] = project([0, 0, 0]);
    paintSignals = signals({ nodes, rear, cx, cy, r, dt, still });
    // The entrance wave belongs to the avatar clock, even when it is
    // the only visible seat. Overlapping crests keep the stronger dot.
    if (!still) {
      for (const n of nodes) {
        if (n.person.open) ripple(n, n.person.age, settings.spawnWave * clamp(n.pop));
      }
    }
    for (const d of lights.values()) {
      if (!d.size) continue;
      if (d.power) d.size = d.radius;
      ink.moveTo(d.x + d.size, d.y);
      ink.arc(d.x, d.y, d.size, 0, 2 * PI);
    }
  }

  function draw(r) {
    const unit = r / BASE_RADIUS;
    g.save();
    for (const d of lights.values()) {
      if (d.power < .01 || !d.size) continue;
      g.globalAlpha = d.brightness;
      if (d.glint > .01) { g.shadowColor = '#ff743db0'; g.shadowBlur = unit * 8 * d.glint; }
      g.beginPath(); g.arc(d.x, d.y, d.size, 0, PI * 2);
      g.fillStyle = d.color; g.fill();
      g.shadowBlur = 0;
    }
    paintSignals?.();
    for (const { x, y, pop, hover, ping, dip, burst, radius: size } of nodes) {
      const scale = pop * (1 - dip * settings.dip);
      const radius = size * scale * (1 + hover * .15 + ping * .075 * settings.pop);
      g.globalAlpha = 1;
      const light = Math.max(burst, ping * settings.burst);
      if (light > .01) glow(x, y, radius * 2.35, .76 * light);
      paintAvatar(x, y, radius, unit * scale, hover);
    }
    g.restore();
  }

  return { begin, lightAt, update, draw };
}
return { createAvatarLayer };
})();

// modules/globe/dots.js
const module18 = (() => {

const { noise } = module10;
const { createAvatarLayer } = module17;
const { BASE_RADIUS, clamp, ease } = module14;
const { settings } = module15;

const { PI, sin, cos, sqrt, exp } = Math;
const TAU = PI * 2;
const SEED = 467772;
const ROWS = 43;
const COLUMNS = 86;

function spherePoints() {
  const points = [];
  for (let row = 1; row < ROWS; row++) {
    const lat = PI * row / ROWS, count = Math.round(2 * ROWS * sin(lat));
    for (let n = 0; n < count; n++) {
      const theta = TAU * (n + (row % 2) / 2) / count;
      const y = cos(lat), radius = sqrt(1 - y * y);
      points.push([cos(theta) * radius, y, sin(theta) * radius]);
    }
  }
  return points;
}

// Each dot keeps its own weight, displacement and onset in both directions.
function createDot(p, i) {
  const rand = channel => noise(SEED, i % 64, Math.floor(i / 64), channel);
  const [x, y, z] = p;
  const lat = Math.acos(y), theta = Math.atan2(z, x);
  const a = lat + .009 * rand(3);
  const b = theta + .009 * rand(4) / sin(a);
  const crest = .5 + .5 * sin(theta * 3 + lat * 5 + sin(theta * 4 - lat * 3) * 1.3);
  const offset = rand(6);
  return {
    p, loose: [sin(a) * cos(b), cos(a), sin(a) * sin(b)],
    weight: (.45 + 1.75 * crest + .85 * Math.max(0, offset)) * (1 + .45 * rand(1)),
    onset: rand(2), shake: rand(5), offset,
    phase: PI * rand(7), rate: 1.04 + .47 * rand(8),
  };
}

// Map each existing point to the nearest meridian. Extra points fill the
// gaps on shorter parallels as the sphere settles, with no row reshuffling.
function orderIntoMeridians(dots) {
  const rows = new Map();
  for (const dot of dots) {
    const [x, y, z] = dot.p;
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y).push({ dot, angle: Math.atan2(z, x) });
  }
  const extra = [];
  let parity = 0;
  for (const [y, row] of rows) {
    const radius = sqrt(1 - y * y);
    const slots = Array.from({ length: COLUMNS }, (_, i) => {
      const a = TAU * i / COLUMNS;
      return [cos(a) * radius, y, sin(a) * radius];
    });
    const used = new Set();
    for (const { dot, angle } of row) {
      let k = (Math.round(angle * COLUMNS / TAU) + COLUMNS) % COLUMNS;
      while (used.has(k)) k = (k + 1) % COLUMNS;
      used.add(k);
      dot.target = slots[k];
      dot.alternate = (k + parity) % 2;
    }
    slots.forEach((p, i) => {
      if (used.has(i)) return;
      const { weight, phase, rate } = createDot(p, dots.length + extra.length);
      extra.push({ target: p, alternate: (i + parity) % 2, weight, phase, rate });
    });
    parity = 1 - parity;
  }
  return extra;
}

const settle = (progress, y) => ease((progress - .695 + .056 * y) / .235);
const gatherEdge = z => .36 + .68 * sqrt(z);
// Foreshorten dots at the limb and poles to avoid merging into solid lines.
const poleSize = y => 1.78 * Math.min(1, 2.4 * sqrt(1 - y * y)) * settings.gridSize;
const orderedSize = (d, z) => d.pole * (.4 + .6 * sqrt(z));

// Wrap the earnings track around the sphere. The dim sides keep the
// passing signals readable. The soft halo is painted once and reused.
function createRim(canvas) {
  const styles = getComputedStyle(canvas);
  const brand = styles.getPropertyValue('--brand').trim();
  const coral = styles.getPropertyValue('--coral-red').trim();
  const half = 268;
  function track(g, x, y, r) {
    const color = g.createLinearGradient(x - .6 * r, y - .8 * r, x + .6 * r, y + .8 * r);
    color.addColorStop(0, brand);
    color.addColorStop(.33, brand + '59');
    color.addColorStop(.55, '#fc524445');
    color.addColorStop(.8, '#fc5244b3');
    color.addColorStop(1, coral);
    return color;
  }
  const halo = document.createElement('canvas');
  halo.width = halo.height = half * 2;
  const ctx = halo.getContext('2d');
  // At 2× spread the halo matches the timeline's 14px band blurred by 28px.
  // Taper before the canvas edge.
  const mask = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (let i = 0; i <= 120; i++) {
    const d = Math.abs(half * i / 120 - BASE_RADIUS);
    const a = .2 * exp(-.5 * (d / (14 * settings.glow)) ** 2) * ease((half - BASE_RADIUS - d) / 18);
    mask.addColorStop(i / 120, `rgba(255,255,255,${a})`);
  }
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, halo.width, halo.height);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = track(ctx, half, half, BASE_RADIUS);
  ctx.fillRect(0, 0, halo.width, halo.height);

  return (g, x, y, r, intensity) => {
    const h = half * r / BASE_RADIUS;
    g.globalAlpha = intensity * settings.glowOpacity;
    g.drawImage(halo, x - h, y - h, 2 * h, 2 * h);
    g.globalAlpha = intensity * settings.edge;
    g.lineWidth = settings.edgeWidth * r / BASE_RADIUS;
    g.strokeStyle = track(g, x, y, r);
    g.stroke();
  };
}

function createGlobe(canvas, g) {
  const drawRim = createRim(canvas);
  const dots = spherePoints().map(createDot);
  const extra = orderIntoMeridians(dots);
  // Avatars sit on every other dot.
  const seats = [...dots, ...extra].filter(d => !d.alternate).map(d => d.target);
  const others = [...dots, ...extra].filter(d => d.alternate).map(d => d.target);
  const avatars = createAvatarLayer(g, seats, seats.concat(others));
  for (const d of [...dots, ...extra]) {
    d.pole = poleSize(d.target[1]);
    d.light = avatars.lightAt(d.target);
  }
  const at3 = [0, 0, 0], mixed = [0, 0, 0]; // reused, so a frame allocates nothing per dot

  return function draw({ project, cx, cy, r, progress, time, still, mx, my }) {
    const unit = r / BASE_RADIUS;
    const intensity = .46 + .54 * ease((progress - .04) / .71);
    g.clearRect(0, 0, cx * 2, cy * 2);
    g.save();

    const surface = g.createRadialGradient(cx - r * .24, cy - r * .32, 0, cx, cy, r);
    surface.addColorStop(0, '#2c1919');
    surface.addColorStop(.59, '#1c1215');
    surface.addColorStop(.91, '#130f12');
    surface.addColorStop(1, '#371917');
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.globalAlpha = intensity * settings.surface;
    g.fillStyle = surface;
    g.fill();
    drawRim(g, cx, cy, r, intensity);

    // Let the gathering and its highlights finish at full strength. Only the
    // settled dots recede. The shell and rim keep the same contrast.
    const quiet = ease((progress - .82) / .18);
    const ink = new Path2D(), sparks = new Path2D(), glints = new Path2D();
    const disc = (path, x, y, radius) => { path.moveTo(x + radius, y); path.arc(x, y, radius, 0, TAU); };
    const shimmer = still ? 0 : settings.twinkle * quiet;
    function twinkle(d, x, y, size) {
      if (!shimmer || !size) return;
      const t = time * settings.twinkleRate;
      const main = sin(d.phase + d.rate * t * 1.6) * .65;
      if (main <= .44) return; // the second wave adds .35 at most
      const peak = main + cos(3.1 * d.phase - t * .73) * .35;
      if (peak > .79) disc(glints, x, y, size * 1.65 * ease((peak - .79) / .21));
    }

    // Dots near an avatar are drawn with it, once the waves have sized them.
    function place(d, x, y, z, size, introSize) {
      const light = d.light;
      if (!light) { disc(ink, x, y, size); return; }
      light.x = x; light.y = y; light.depth = z;
      light.size = size; light.introSize = introSize;
    }
    // A dot at its place in the grid.
    function drawSettled(d, align, isExtra) {
      project(d.target, at3);
      const z = at3[2];
      if (z <= 0) return;
      const scale = unit * align * ease(z / .09);
      const size = scale * orderedSize(d, z);
      twinkle(d, at3[0], at3[1], size);
      place(d, at3[0], at3[1], z, size, (isExtra ? scale : unit) * d.weight * gatherEdge(z));
    }

    avatars.begin();
    for (const d of dots) {
      const align = settle(progress, d.p[1]);
      if (align === 1) { drawSettled(d, 1, false); continue; }
      for (let k = 0; k < 3; k++) mixed[k] = d.loose[k] + (d.target[k] - d.loose[k]) * align;
      project(mixed, at3);
      let x = at3[0], y = at3[1];
      const z = at3[2];
      if (z <= 0) continue;
      // Distance on the visible hemisphere. The bright front starts at
      // the nearest point, then wraps toward the silhouette.
      const depth = Math.acos(Math.min(z, 1)) / (PI / 2);
      const at = .28 + .23 * depth + .165 * d.onset;
      const u = (progress - at) / .17;
      const front = exp(-((u - .34) ** 2) * 6.5);
      // Brief overshoot in size at the edge, followed by a quiet finish.
      const introSize = d.weight * gatherEdge(z);
      let size = introSize * (.23 + .77 * ease(u + .42) + .47 * front);
      const loose = 1 - ease((progress - at + .18) / .36);
      const dx = x - cx, dy = y - cy;
      const spin = loose * (.12 + .08 * d.shake);
      const scale = 1 + loose * (.125 + .09 * d.offset);
      x = cx + scale * (dx * cos(spin) - dy * sin(spin)) + r * .067 * loose * d.shake;
      y = cy + scale * (dy * cos(spin) + dx * sin(spin)) + r * .067 * loose * d.offset;
      size += loose * .58;
      size += (orderedSize(d, z) - size) * align;
      size *= ease(z / .09) * unit;
      twinkle(d, x, y, size);
      place(d, x, y, z, size, unit * introSize);
      const flash = front * (1 - align);
      if (flash > .07) disc(sparks, x, y, size * sqrt(flash));
    }
    if (progress > .63) {
      for (const d of extra) {
        const align = settle(progress, d.target[1]);
        if (align) drawSettled(d, align, true);
      }
    }
    avatars.update({ ink, project, r, progress, time, still, mx, my });

    const fill = g.createLinearGradient(cx - .52 * r, cy - r, cx + .52 * r, cy + r);
    fill.addColorStop(0, '#ffb188');
    fill.addColorStop(.48, '#ff7848');
    fill.addColorStop(1, '#ff4b3b');
    g.globalAlpha = clamp(intensity * (.91 - .59 * quiet) * settings.gridLight);
    g.fillStyle = fill;
    g.fill(ink);
    if (shimmer) {
      g.globalAlpha = shimmer;
      g.shadowColor = '#ff743d'; g.shadowBlur = 5 * unit;
      g.fillStyle = '#ffddb8';
      g.fill(glints);
      g.shadowBlur = 0;
    }
    if (progress > 0 && progress < 1) {
      g.globalAlpha = intensity * .91;
      g.shadowColor = '#ff632e'; g.shadowBlur = 9 * unit;
      g.fillStyle = '#ffddb8';
      g.fill(sparks);
    }
    g.restore();
    avatars.draw(r);
  };
}
return { createGlobe };
})();

// modules/community-planet.js
const module19 = (() => {

const { $, whenQuiet } = module1;
const { createGlobe } = module18;
const { ease } = module14;
const { settings } = module15;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function initCommunityPlanet() {
  const canvas = $('[data-community-planet]');
  if (canvas) whenQuiet(canvas, () => start(canvas));
}

function start(canvas) {
  const g = canvas.getContext?.('2d');
  if (!g) return;
  const drawGlobe = createGlobe(canvas, g);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let width = 0, height = 0, cx = 0, cy = 0, radius = 0;
  function layout() {
    const scale = Math.min(2, devicePixelRatio || 1);
    ({ width, height } = canvas.getBoundingClientRect());
    canvas.width = width * scale; canvas.height = height * scale;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    cx = width / 2; cy = height / 2; radius = Math.min(width, height) * .39;
  }

  function scrolled() {
    const box = canvas.getBoundingClientRect();
    return (innerHeight - (box.top + box.height / 2)) / (innerHeight * .5);
  }

  function camera(progress, turn, tilt) {
    const grown = ease(progress / .7);
    const ax = .35 + (1 - grown) * .5 + tilt, r = radius * (.82 + .18 * grown);
    const cosY = Math.cos(turn), sinY = Math.sin(turn), cosX = Math.cos(ax), sinX = Math.sin(ax);
    // Point on the unit sphere -> [x px, y px, depth]. Pass `out` to reuse an array.
    const project = (p, out = [0, 0, 0]) => {
      const a = p[0], b = p[1], c = p[2];
      const x = a * cosY + c * sinY, z = -a * sinY + c * cosY;
      out[0] = cx + x * r; out[1] = cy - (b * cosX - z * sinX) * r; out[2] = b * sinX + z * cosX;
      return out;
    };
    return { project, r };
  }

  // Pointer: the globe leans towards it, with a lag. Far away = no hover.
  const FAR = -1e4;
  let mx = FAR, my = FAR, leanX = 0, leanY = 0;
  canvas.addEventListener('pointermove', event => {
    const box = canvas.getBoundingClientRect();
    mx = event.clientX - box.left; my = event.clientY - box.top;
    if (reduced.matches) frame();
  });
  canvas.addEventListener('pointerleave', () => { mx = my = FAR; if (reduced.matches) frame(); });

  const t0 = performance.now();
  function frame(now = performance.now()) {
    if (!width || !height) return;
    const still = reduced.matches, time = still ? 0 : (now - t0) / 1000;
    const inside = mx !== FAR, follow = still ? 1 : .06;
    leanX += ((inside ? (mx / width - .5) * .55 : 0) - leanX) * follow;
    leanY += ((inside ? (my / height - .5) * .3 : 0) - leanY) * follow;
    const scroll = scrolled(), progress = still ? 1 : clamp(scroll * settings.fadeFrom, 0, 1);
    // Keep turning with the page beyond the reveal.
    const turn = still ? 1.8 : time * settings.turn + clamp(scroll, -1, 2) * 1.2;
    drawGlobe({ ...camera(progress, turn + leanX, leanY), cx, cy, progress, time, still, mx, my });
  }

  // On a slow device draw every other frame: an even 30 a second, with time
  // left over for scrolling. cost is a running average in ms.
  const SLOW_FRAME = 12;
  let cost = 0, skipped = false;

  let visible = true, looping = false;
  function loop(now) {
    if (!visible || reduced.matches) { looping = false; return; }
    requestAnimationFrame(loop);
    skipped = cost > SLOW_FRAME && !skipped;
    if (skipped) return;
    const began = performance.now();
    frame(now);
    cost += (performance.now() - began - cost) * .1;
  }
  function play() {
    if (looping || !visible || reduced.matches) return;
    looping = true;
    requestAnimationFrame(loop);
  }

  layout();
  frame();
  const refit = () => { layout(); frame(); };
  addEventListener('resize', refit); // also covers browser zoom
  new ResizeObserver(() => {
    const box = canvas.getBoundingClientRect();
    if (box.width !== width || box.height !== height) refit();
  }).observe(canvas);
  reduced.addEventListener('change', () => { frame(); play(); });
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; play(); },
    { rootMargin: '40px 0px' }).observe(canvas);
  play();
}
return { initCommunityPlanet };
})();

// app.js
const module20 = (() => {

const { initHeroApp } = module2;
const { initI18n } = module4;
const { initNavigation } = module5;
const { initLangSwitcher } = module6;
const { initFaq } = module7;
const { initEarnings } = module8;
const { initStats } = module9;
const { initEarningsBand } = module13;
const { initCommunityPlanet } = module19;

function safely(name, fn) {
  try {
    fn();
  } catch (err) {
    console.error(`[app] ${name} failed to initialise:`, err);
  }
}

async function boot() {
  safely('hero-app', initHeroApp);

  await initI18n();

  safely('navigation', initNavigation);
  safely('lang-switcher', initLangSwitcher);
  safely('faq', initFaq);
  safely('earnings', initEarnings);
  safely('stats', initStats);
  safely('earnings-band', initEarningsBand);
  safely('community-planet', initCommunityPlanet);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
return {  };
})();
