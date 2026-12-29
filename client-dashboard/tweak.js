/* Review tool, not part of the design: a live colour and corner panel for the preview.
   It overrides the CSS variables from tokens.css in this browser only. Remove this file and its
   <script> tag before handing the dashboard over. Icons: Phosphor. */
{
  const ico = n => `<svg viewBox="0 0 256 256" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  /* The brand kit's main blues, plus the chart's lavender. Pale blue and Cyan are not in tokens.css as solid colours, so their values are here. */
  const MAIN = [['--primitive-ice', 'Ice', '#BFD3FA'], ['--primitive-pale', 'Pale blue', '#A0BCE6'], ['--primitive-cornflower', 'Cornflower', '#87A8ED'], ['--primitive-royal', 'Royal', '#3C5FBE'],
    ['--primitive-sky', 'Sky', '#45B5FF'], ['--primitive-cyan', 'Cyan (glows)', '#49DBFF'], ['--primitive-lavender', 'Lavender', '#A3A9F5']];
  const GROUPS = [
    ['Backgrounds', '', [
      ['--color-page', 'Page, filters'], ['--color-page-light', 'Page light'], ['--color-panel-top', 'Side panel, top'], ['--color-panel-bottom', 'Side panel, low'], ['--color-panel-button', 'Panel button'], ['--color-card-top', 'Card, top'], ['--color-card-bottom', 'Card, bottom'],
      ['--color-overlay', 'Menus, tooltips'], ['--color-bg-tint', 'Tags, table head'], ['--color-track', 'Meter tracks'], ['--color-bg-control', 'Grey buttons']]],
    ['Lines', '', [
      ['--color-rim-top', 'Outline, top'], ['--color-rim-bottom', 'Outline, bottom'], ['--color-border-default', 'Dividers'], ['--color-border-control', 'Grey button line']]],
    ['Text', '', [
      ['--color-text-primary', 'Main'], ['--color-text-secondary', 'Secondary'], ['--color-text-tertiary', 'Quiet'], ['--color-link', 'Links']]],
    ['Charts', '', [
      ['--color-data-start', 'Line start, bars'], ['--color-data-mid', 'Middle, top bar'], ['--color-data-end', 'Line end'],
      ['--color-series-views', 'Views'], ['--color-series-clips', 'Clips'], ['--color-tier-1', 'First price'], ['--color-tier-2', 'Second price'], ['--color-tier-3', 'Third price'], ['--color-rank-top', 'Places 1 to 3']]],
    ['Accents', '', [
      ['--color-button-top', 'Button, top'], ['--color-button-bottom', 'Button, bottom'], ['--color-text-on-primary-button', 'Button text'], ['--color-selected', 'Switch, checkbox'],
      ['--color-ongoing', 'Ongoing'], ['--color-rise', 'Rise'], ['--color-upcoming', 'Upcoming'], ['--color-fall', 'Fall'], ['--color-danger', 'Log out, errors'], ['--color-live', 'Live dot'], ['--color-focus', 'Keyboard focus'], ['--color-accent', 'Icons by titles']]],
  ];
  const SHAPES = [['--radius-sheet', 'Side panel', 40], ['--radius-card', 'Cards', 32], ['--radius-inner', 'Inside cards', 20], ['--radius-button', 'Buttons', 22]];
  const SHEET = '--surface-page', SHEETS = [['flat', 'Flat'], ['angled', 'Angled'], ['corner', 'Corner'], ['top', 'Top']];
  /* Soft fills that follow their main colour */
  const SOFT = { '--color-ongoing': '--color-ongoing-subtle', '--color-rise': '--color-rise-subtle', '--color-upcoming': '--color-upcoming-subtle', '--color-fall': '--color-fall-subtle', '--color-selected': '--color-selected-subtle' };
  const KEY = 'klippin-dashboard-tweaks', root = document.documentElement;
  const now = n => getComputedStyle(root).getPropertyValue(n).trim();
  const hex = v => { v = v.replace('#', '').toUpperCase(); if (v.length < 5) v = [...v].map(c => c + c).join(''); return '#' + v; };
  const isColour = n => n.startsWith('--color') || n.startsWith('--primitive') || n.startsWith('--main');
  for (const g of GROUPS) g[2] = g[2].filter(([n]) => now(n)); // a token the design no longer has
  const NAMES = Object.fromEntries([...MAIN, ...GROUPS.flatMap(g => g[2]), ...SHAPES, [SHEET, 'Page gradient']]);
  const base = Object.fromEntries(Object.keys(NAMES).map(n => [n, n === SHEET ? 'corner' : isColour(n) ? hex(now(n) || MAIN.find(m => m[0] === n)[2]) : now(n)]));
  const ROLES = GROUPS.flatMap(g => g[2].map(r => r[0]));
  const rules = () => { const out = []; const walk = list => { for (const r of list) { if (r.media) { if (matchMedia(r.media.mediaText).matches) walk(r.cssRules); } else if (r.selectorText) out.push(r); } }; for (const s of document.styleSheets) { try { walk(s.cssRules); } catch { /* another site's sheet */ } } return out; };
  /* See-through versions of a main colour in the palette, which follow it */
  const TINTS = Object.fromEntries(MAIN.map(([m]) => [m, []]));
  for (const r of rules()) if (r.selectorText === ':root') for (const p of r.style) if (p.startsWith('--primitive-')) {
    const v = hex(r.style.getPropertyValue(p).trim()), m = v.length === 9 && MAIN.find(([k]) => base[k] === v.slice(0, 7)); if (m) TINTS[m[0]].push([p, v.slice(7)]);
  }
  /* A colour is saved as "#RRGGBB[AA]", or as "@--primitive-sky[#AA]" when it follows a main colour. Main colours added here are "--main-1" and so on. */
  const HOME = {}; for (const n of ROLES) { const m = MAIN.find(([k]) => base[k] === base[n].slice(0, 7)); if (m) HOME[n] = '@' + m[0] + (base[n].length > 7 ? '#' + base[n].slice(7) : ''); }
  const SOFTNESS = Object.fromEntries(Object.values(SOFT).map(n => [n, hex(now(n)).slice(7) || '26']));
  let set = {}, past = [], last = '';
  try { set = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* storage is off: changes last until reload */ }
  const RENAMED = { '--primitive-blue-cornflower': '--primitive-cornflower', '--primitive-blue-royal': '--primitive-royal', '--primitive-blue-sky': '--primitive-sky', '--color-bg-surface-low': '--color-page', '--color-sheet-light': '--color-page-light', '--color-bg-raised': '--color-overlay', '--color-bg-tint-strong': '--color-track', '--color-text-brand': '--color-link', '--color-brand-primary': '--color-selected', '--color-status-success': '--color-ongoing', '--color-status-warning': '--color-upcoming', '--color-status-error': '--color-fall', '--surface-sheet': '--surface-page' }; /* token names before 29 Dec 2026 */
  for (const n in RENAMED) if (n in set) { set[RENAMED[n]] ??= set[n]; delete set[n]; }
  const isMain = n => n.startsWith('--primitive') || n.startsWith('--main');
  const mains = (values = set) => [...MAIN.map(([k, name]) => [k, name]), ...Object.keys(values).filter(k => k.startsWith('--main-')).map(k => [k, values['name:' + k] || 'New colour'])];
  const mainHex = (k, values = set) => (values[k] || base[k] || '#000000').slice(0, 7);
  const parts = (n, values = set) => { /* what a colour is now: its main colour if it follows one, the solid colour, and how see-through */
    const v = values[n] ?? HOME[n] ?? base[n];
    if (v[0] !== '@') return { rgb: v.slice(0, 7), a: v.slice(7) };
    const [main, a = ''] = v.slice(1).split('#'); return { main, rgb: mainHex(main, values), a };
  };
  const full = (n, values = set) => { const p = parts(n, values); return p.rgb + p.a; };
  const tidy = (n, v) => { /* the shortest way to say it, or null when nothing changed */
    if (v === null || isMain(n) || !isColour(n)) return v === base[n] ? null : v;
    if (v[0] !== '@') { const m = mains().find(([k]) => mainHex(k) === v.slice(0, 7)); if (m) v = '@' + m[0] + (v.length > 7 ? '#' + v.slice(7) : ''); }
    return v === HOME[n] || (!HOME[n] && v === base[n]) ? null : v;
  };
  for (const n in set) if (!(n in NAMES) && !/^(name:)?--main-\d+$/.test(n)) delete set[n];
  for (const n of [...MAIN.map(m => m[0]), ...ROLES]) if (n in set) { const v = tidy(n, set[n]); v === null ? delete set[n] : set[n] = v; }
  for (const n of [...SHAPES.map(x => x[0]), SHEET]) if (set[n] === base[n]) delete set[n];

  const put = (n, v) => v ? root.style.setProperty(n, v) : root.style.removeProperty(n);
  const apply = (values = set) => {
    const oldRadius = now('--radius-sheet');
    for (const [k] of MAIN) { put(k, values[k]?.slice(0, 7)); for (const [t, a] of TINTS[k]) put(t, values[k] && mainHex(k, values) + a); }
    for (const n of ROLES) { const v = full(n, values); put(n, v !== base[n] || n in values ? v : ''); if (SOFT[n]) put(SOFT[n], v.slice(0, 7) !== base[n].slice(0, 7) ? v.slice(0, 7) + SOFTNESS[SOFT[n]] : ''); }
    for (const [n] of SHAPES) put(n, values[n]);
    put(SHEET, values[SHEET] && `var(--sheet-${values[SHEET]})`);
    if (oldRadius !== now('--radius-sheet')) dispatchEvent(new Event('klippin:radius'));
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* as above */ } };
  const done = () => { apply(); save(); refresh(); };
  const change = (n, v) => {
    v = tidy(n, v);
    if (v === (set[n] ?? null)) return;
    if (last !== n) { past.push({ ...set }); last = n; }
    v === null ? delete set[n] : set[n] = v;
    done();
  };
  const step = f => { last = ''; past.push({ ...set }); f(); done(); };
  const follow = (k, a) => '@' + k + (a ? '#' + a : '');

  document.head.insertAdjacentHTML('beforeend', `<style>
  .tw, .tw-open { font: 500 13px/1.3 Manrope, system-ui, sans-serif; color: #fff; }
  .tw-open { position: fixed; z-index: 50; right: 20px; bottom: 20px; height: 44px; padding: 0 5px; display: flex; align-items: center; gap: 8px; border: 1px solid #5a6172; border-radius: 22px; background: #22262f; box-shadow: 0 8px 24px #000a; }
  .tw svg, .tw-open svg { width: 18px; height: 18px; fill: currentColor; flex: none; }
  .tw { position: fixed; z-index: 50; inset: 0 0 0 auto; width: 340px; display: flex; flex-direction: column; background: #1b1e25; border-left: 1px solid #3a3f4b; }
  .tw header { display: flex; align-items: center; gap: 2px; padding: 10px 8px 10px 16px; border-bottom: 1px solid #3a3f4b; }
  .tw header b { flex: 1; font-size: 14px; }
  .tw button { border: 0; background: none; color: inherit; font: inherit; border-radius: 8px; }
  .tw .ib { width: 36px; height: 36px; display: grid; place-items: center; color: #c3c8d2; }
  .tw .ib:hover, .tw .wide:hover { background: #2f3440; color: #fff; }
  .tw .ib:disabled { opacity: .35; pointer-events: none; }
  .tw .body { flex: 1; overflow-y: auto; padding: 4px 0 16px; }
  .tw h3 { margin: 16px 16px 4px; font: 600 13px/1.3 Manrope, system-ui, sans-serif; }
  .tw h3 small { display: block; margin-top: 2px; font-size: 12px; font-weight: 400; color: #a5acb9; }
  .tw .row { display: grid; grid-template-columns: 24px minmax(0, 1fr) 104px 44px 28px; align-items: center; gap: 6px; padding: 0 6px 0 16px; min-height: 36px; }
  .tw .row:hover { background: #242831; }
  .tw .row > span { line-height: 1.2; color: #dde1e8; }
  .tw .row.main { grid-template-columns: 24px minmax(0, 1fr) 104px 28px; }
  .tw .dd { width: 100%; height: 28px; padding: 0 6px 0 8px; display: flex; align-items: center; gap: 4px; background: #2a2e38; font-size: 12px; border-radius: 6px; cursor: pointer; }
  .tw .dd:hover, .tw .dd[aria-expanded="true"] { background: #3a404e; }
  .tw .dd span { flex: 1; min-width: 0; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .tw .dd svg { width: 12px; height: 12px; color: #a5acb9; }
  .tw .dd.own span { color: #a5acb9; }
  .tw input.nm { background: none; padding: 0 4px; margin-left: -5px; font-size: 13px; color: #dde1e8; } .tw input.nm:hover { background: #2a2e38; }
  .tw .row .ib[data-remove] { visibility: visible; }
  .tw-pop { position: fixed; z-index: 1; width: 236px; max-height: calc(100vh - 16px); overflow-y: auto; padding: 6px; background: #22262f; border: 1px solid #4a505d; border-radius: 12px; box-shadow: 0 12px 32px #000b; }
  .tw-pop .op { width: 100%; height: 34px; padding: 0 8px; display: grid; grid-template-columns: 20px minmax(0, 1fr) auto 16px; align-items: center; gap: 8px; text-align: left; cursor: pointer; }
  .tw-pop .op:hover, .tw-pop .op:focus-visible { background: #343a47; } .tw-pop .op i { width: 20px; height: 20px; border-radius: 6px; border: 1px solid #6b7280; }
  .tw-pop .op span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .tw-pop .op small { font-size: 11px; color: #a5acb9; } .tw-pop .op svg { width: 14px; height: 14px; } .tw-pop .op:not([aria-pressed="true"]) svg { visibility: hidden; }
  .tw-pop .cu { display: grid; grid-template-columns: 24px minmax(0, 1fr) 84px; align-items: center; gap: 8px; margin-top: 6px; padding: 10px 8px 6px 6px; border-top: 1px solid #3a3f4b; }
  .tw-pop .wide { width: 100%; height: 32px; margin-top: 2px; background: #343a47; font-size: 12px; cursor: pointer; } .tw-pop .wide:hover { background: #434a59; }
  .tw button:focus-visible { outline: 2px solid #87a8ed; outline-offset: 1px; }
  .tw .row.shape { grid-template-columns: 104px minmax(0, 1fr) 44px 28px; }
  .tw .row.choice { display: block; padding: 6px 16px; } .tw .row.choice:hover { background: none; }
  .tw .choice div { display: grid; grid-template-columns: repeat(4, 1fr); gap: 2px; margin-top: 6px; padding: 3px; border-radius: 10px; background: #2a2e38; }
  .tw .choice button { height: 30px; font-size: 12px; color: #c3c8d2; cursor: pointer; } .tw .choice button[aria-pressed="true"] { background: #4a505d; color: #fff; }
  .tw .sw { position: relative; width: 24px; height: 24px; border-radius: 6px; overflow: hidden; border: 1px solid #6b7280; background: repeating-conic-gradient(#1a1d24 0 25%, #4a505d 0 50%) 0 0 / 8px 8px; }
  .tw .sw i { position: absolute; inset: 0; }
  .tw .sw input { position: absolute; inset: -8px; width: 48px; height: 48px; opacity: 0; cursor: pointer; }
  .tw .sw:focus-within { outline: 2px solid #87a8ed; outline-offset: 2px; }
  .tw input.t { width: 100%; height: 28px; padding: 0 6px; border: 1px solid transparent; border-radius: 6px; background: #2a2e38; color: #fff; font: 500 12px/1 Manrope, system-ui, sans-serif; }
  .tw input.t:focus { border-color: #87a8ed; outline: 0; }
  .tw input[type=range] { width: 100%; accent-color: #87a8ed; }
  .tw .row .ib { width: 28px; height: 28px; visibility: hidden; } .tw .row.on .ib { visibility: visible; } .tw .row .ib svg { width: 15px; height: 15px; }
  .tw footer { display: grid; gap: 6px; padding: 12px 16px; border-top: 1px solid #3a3f4b; }
  .tw .wide { height: 38px; display: flex; align-items: center; justify-content: center; gap: 8px; background: #2a2e38; }
  .tw .wide.tw-main { background: #fff; color: #10131a; font-weight: 600; } .tw .wide.tw-main:hover { background: #dfe6f7; color: #10131a; }
  .tw .wide:disabled { opacity: .4; pointer-events: none; }
  .tw textarea { width: 100%; height: 96px; background: #2a2e38; color: #fff; border: 1px solid #5a6172; border-radius: 8px; font: 12px/1.4 monospace; }
  .tw .ib.active { background: #87a8ed; color: #10131a; }
  .tw-mark { position: fixed; z-index: 49; pointer-events: none; border: 2px solid #ff5fd2; border-radius: 4px; }
  .tw-picking, .tw-picking * { cursor: crosshair !important; }
  .tw-open button { height: 32px; padding: 0 12px; display: flex; align-items: center; gap: 6px; border: 0; border-radius: 16px; background: none; color: #c3c8d2; font: inherit; cursor: pointer; }
  .tw-open #twOpen { background: #fff; color: #10131a; }
  body { padding-bottom: 64px; }
  @media (min-width: 1101px) { .tw-on body { padding-right: 340px; } }
  @media (max-width: 700px) { .tw { inset: auto 0 0 0; width: auto; height: 46vh; border: 0; border-top: 1px solid #3a3f4b; } .tw-on body { padding-bottom: 46vh; } .tw footer { grid-template-columns: 1fr 1fr; } .tw input.t { font-size: 16px; } .tw .row { grid-template-columns: 28px minmax(0, 1fr) 120px 52px 28px; } .tw .row.main { grid-template-columns: 28px minmax(0, 1fr) 120px 28px; } }
  </style>`);

  const swatch = label => `<div class="sw"><i></i><input type="color" aria-label="${label}, colour"></div>`;
  const esc = t => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  const mainRow = ([n, name]) => { const own = n.startsWith('--main'), t = esc(name); return `<div class="row main" data-n="${n}" title="${own ? 'Added here' : n}">${swatch(t)}${own ? `<input class="t nm" aria-label="Name" maxlength="24" spellcheck="false" value="${t}">` : `<span>${t}</span>`}<input class="t hx" aria-label="${t}, hex" maxlength="7" spellcheck="false">${own ? `<button class="ib" data-remove title="Remove from main colours" aria-label="Remove ${t} from main colours">${ico('x')}</button>` : `<button class="ib" data-reset aria-label="Reset ${t}">${ico('arrow-counter-clockwise')}</button>`}</div>`; };
  const colourRow = ([n, label]) => isMain(n) ? mainRow([n, label]) : `<div class="row" data-n="${n}" title="${n}">${swatch(label)}<span>${label}</span><button class="dd" data-drop aria-haspopup="dialog" aria-expanded="false" aria-label="${label}, choose a colour"><span></span>${ico('caret-down')}</button><input class="t al" aria-label="${label}, opacity" inputmode="numeric" maxlength="4"><button class="ib" data-reset aria-label="Reset ${label}">${ico('arrow-counter-clockwise')}</button></div>`;
  const shapeRow = ([n, label, max]) => `<div class="row shape" data-n="${n}" title="${n}"><span>${label}</span><input type="range" min="0" max="${max}" aria-label="${label}, corner radius"><input class="t px" aria-label="${label}, corner radius in pixels" inputmode="numeric" maxlength="4"><button class="ib" data-reset aria-label="Reset ${label}">${ico('arrow-counter-clockwise')}</button></div>`;
  document.body.insertAdjacentHTML('beforeend', `<div class="tw-open" id="twBar" role="region" aria-label="Review tools"><button id="twOpen" aria-label="Edit colours">${ico('palette')}<span>Edit colours</span></button></div>
  <aside class="tw" id="tw" aria-label="Edit colours" hidden><header><b>Edit colours</b>
    <button class="ib" id="twPick" title="Click something on the page to see its colours" aria-label="Pick from the page" aria-pressed="false">${ico('cursor-click')}</button>
    <button class="ib" id="twUndo" title="Undo" aria-label="Undo">${ico('arrow-u-up-left')}</button>
    <button class="ib" id="twEye" title="Hold to see the original" aria-label="Hold to see the original">${ico('eye')}</button>
    <button class="ib" id="twClose" title="Close" aria-label="Close">${ico('x')}</button></header>
    <div class="body"><div id="twSel"></div><div id="twAll"><h3>Main colours<small>Each one changes everything that uses it</small></h3><div id="twMain"></div>${GROUPS.map(([t, note, rows]) => `<h3>${t}${note ? `<small>${note}</small>` : ''}</h3>${rows.map(colourRow).join('')}${t === 'Backgrounds' ? `<div class="row choice" data-n="${SHEET}" title="${SHEET}"><span>Page gradient</span><div role="group" aria-label="Page gradient">${SHEETS.map(([k, l]) => `<button data-sheet="${k}">${l}</button>`).join('')}</div></div>` : ''}`).join('')}
      <h3>Corners</h3>${SHAPES.map(shapeRow).join('')}
      <h3>Data status<small>Only to preview each state</small></h3><div class="row choice"><div style="grid-template-columns: repeat(4, 1fr)">${[['live', 'Live'], ['offline', 'Offline'], ['loading', 'Loading'], ['failed', 'Failed']].map(([k, n]) => `<button data-live="${k}" aria-pressed="${k === 'live'}">${n}</button>`).join('')}</div></div></div></div>
    <footer><button class="wide tw-main" id="twCopy">${ico('copy')}<span>Copy changes</span></button><button class="wide" id="twReset">${ico('arrow-counter-clockwise')}Reset everything</button></footer></aside>`);
  const $t = id => document.getElementById(id), panel = $t('tw');
  let shown = '', pop = null;

  function refresh() {
    const list = mains(), key = list.map(m => m[0]).join();
    if (key !== shown) { shown = key; $t('twMain').innerHTML = list.map(mainRow).join(''); }
    panel.querySelectorAll('.row').forEach(row => {
      if (!row.dataset.n) return;
      const n = row.dataset.n, q = s => row.querySelector(s), put = (e, v) => { if (e && e !== document.activeElement) e.value = v; };
      row.classList.toggle('on', n in set);
      if (n === SHEET) row.querySelectorAll('[data-sheet]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sheet === (set[n] || base[n])));
      else if (isMain(n)) { if (n in base || n in set) { const v = mainHex(n); q('i').style.background = v; put(q('[type=color]'), v.toLowerCase()); put(q('.hx'), v); put(q('.nm'), set['name:' + n]); } else row.remove(); }
      else if (isColour(n)) {
        const p = parts(n), d = q('.dd');
        q('i').style.background = p.rgb + p.a; put(q('[type=color]'), p.rgb.toLowerCase());
        d.firstElementChild.textContent = p.main ? list.find(m => m[0] === p.main)[1] : p.rgb; d.classList.toggle('own', !p.main); d.title = p.rgb;
        put(q('.al'), Math.round((p.a ? parseInt(p.a, 16) / 255 : 1) * 100) + '%');
      } else { const v = parseInt(now(n)), r = q('[type=range]'); put(r, v); put(q('.px'), v > +r.max ? 'Full' : v); }
    });
    if (pop) fillPop();
    const n = Object.keys(set).filter(k => !k.startsWith('name:')).length;
    $t('twCopy').disabled = $t('twReset').disabled = !n; $t('twUndo').disabled = !past.length;
    $t('twCopy').lastElementChild.textContent = n ? `Copy ${n} change${n > 1 ? 's' : ''}` : 'Copy changes';
    panel.querySelector('textarea')?.remove();
  }
  const seeThrough = row => { const a = Math.max(0, Math.min(100, parseInt(row.querySelector('.al').value))); return a >= 100 ? '' : Math.round(a * 2.55).toString(16).padStart(2, '0').toUpperCase(); };
  const typed = t => { const m = t.value.trim().match(/^#?([\da-f]{6}|[\da-f]{3})$/i); return m && hex(m[1]); };
  panel.addEventListener('input', e => {
    const row = e.target.closest('.row'); if (!row) return;
    const n = row.dataset.n, t = e.target, a = isMain(n) || !isColour(n) ? '' : parts(n).a;
    if (t.matches('.nm')) { if (last !== 'name:' + n) { past.push({ ...set }); last = 'name:' + n; } set['name:' + n] = t.value.trim() || 'New colour'; save(); refresh(); }
    else if (t.type === 'color') change(n, hex(t.value) + a);
    else if (t.type === 'range') change(n, +t.value === +t.max && n === '--radius-button' ? '999px' : t.value + 'px');
    else if (t.matches('.hx')) { const v = typed(t); if (v) change(n, v + a); }
    else if (t.matches('.al') && /\d/.test(t.value)) { const p = parts(n), to = seeThrough(row); change(n, p.main ? follow(p.main, to) : p.rgb + to); }
    else if (t.matches('.px') && /^\d+$/.test(t.value)) change(n, t.value + 'px');
  });

  /* The drop-down of one colour: the main colours, then a custom one */
  function fillPop() {
    const p = parts(pop.n), box = pop.box, list = mains(), key = list.map(m => m[0] + mainHex(m[0]) + m[1]).join() + p.main;
    if (pop.key !== key) { pop.key = key; const at = [...box.querySelectorAll('.op')].indexOf(document.activeElement);
      box.querySelector('.ops').innerHTML = list.map(([k, name]) => `<button class="op" data-main="${k}" aria-pressed="${k === p.main}"><i style="background:${mainHex(k)}"></i><span>${esc(name)}</span><small>${mainHex(k)}</small>${ico('check')}</button>`).join('');
      if (at >= 0) box.querySelectorAll('.op')[at]?.focus(); }
    const c = box.querySelector('[type=color]'), h = box.querySelector('.hx'); box.querySelector('.cu i').style.background = p.rgb;
    if (c !== document.activeElement) c.value = p.rgb.toLowerCase(); if (h !== document.activeElement) h.value = p.rgb;
    box.querySelector('[data-promote]').hidden = !!p.main;
  }
  const closePop = back => { if (!pop) return; const { box, button } = pop; pop = null; box.remove(); button.setAttribute('aria-expanded', 'false'); if (back) button.focus(); };
  const openPop = button => {
    const n = button.closest('.row').dataset.n, r = button.getBoundingClientRect(), box = document.createElement('div');
    box.className = 'tw-pop'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', `${NAMES[n]}, choose a colour`);
    box.innerHTML = `<div class="ops"></div><div class="cu">${swatch('Custom')}<span>Custom</span><input class="t hx" aria-label="Custom, hex" maxlength="7" spellcheck="false"></div><button class="wide" data-promote>Add to main colours</button>`;
    pop = { n, box, button, top: r.top }; panel.append(box); button.setAttribute('aria-expanded', 'true'); last = ''; fillPop();
    const h = 7 + 34 * mains().length + 100, below = innerHeight - r.bottom - 8; // the height with the button shown, so it never jumps
    box.style.left = Math.max(8, Math.min(innerWidth - 244, r.right - 236)) + 'px';
    if (below >= h || below > r.top) box.style.top = Math.max(8, Math.min(r.bottom + 4, innerHeight - h - 8)) + 'px'; else box.style.bottom = Math.min(innerHeight - r.top + 4, Math.max(8, innerHeight - h - 8)) + 'px';
    (box.querySelector('[aria-pressed="true"]') || box.querySelector('.hx')).focus();
    box.addEventListener('input', e => { const v = e.target.type === 'color' ? hex(e.target.value) : typed(e.target); if (v) change(n, v + parts(n).a); });
    box.addEventListener('keydown', e => { const ops = [...box.querySelectorAll('.op')], i = ops.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d && i >= 0) { e.preventDefault(); ops[(i + d + ops.length) % ops.length].focus(); } if (e.key === 'Enter' && e.target.matches('.hx')) { e.preventDefault(); closePop(true); } });
    box.addEventListener('click', e => {
      const op = e.target.closest('[data-main]');
      if (op) { last = ''; const { a } = parts(n); closePop(true); change(n, follow(op.dataset.main, a)); last = ''; }
      if (e.target.closest('[data-promote]')) {
        const { rgb } = parts(n), id = 1 + Math.max(0, ...Object.keys(set).map(k => +(k.match(/^--main-(\d+)$/)?.[1] || 0))), k = '--main-' + id;
        closePop();
        step(() => { set[k] = rgb; set['name:' + k] = 'New colour ' + id; for (const m of ROLES) { const p = parts(m); if (!p.main && p.rgb === rgb) set[m] = follow(k, p.a); } });
        const name = $t('twMain').querySelector(`[data-n="${k}"] .nm`); name.scrollIntoView({ block: 'center' }); name.focus(); name.select();
        name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); button.scrollIntoView({ block: 'center' }); button.focus(); } });
      }
    });
  };
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-drop]'); if (b) { const same = pop?.button === b; closePop(); if (!same) openPop(b); }
    const x = e.target.closest('[data-remove]'); if (x) { const k = x.closest('.row').dataset.n; step(() => { for (const n of ROLES) { const p = parts(n); if (p.main === k) set[n] = p.rgb + p.a; } delete set[k]; delete set['name:' + k]; }); }
  });
  addEventListener('pointerdown', e => { if (pop && !pop.box.contains(e.target) && !pop.button.contains(e.target)) closePop(); }, true);
  addEventListener('resize', () => closePop());
  panel.querySelector('.body').addEventListener('scroll', () => { if (pop && Math.abs(pop.button.getBoundingClientRect().top - pop.top) > 4) closePop(); });
  panel.addEventListener('focusout', () => { last = ''; setTimeout(refresh); });
  panel.addEventListener('change', () => { last = ''; });
  panel.addEventListener('click', e => { const b = e.target.closest('[data-reset]'); if (b) { last = ''; change(b.closest('.row').dataset.n, null); last = ''; } });

  panel.addEventListener('click', e => { const b = e.target.closest('[data-sheet]'); if (b) { last = ''; change(SHEET, b.dataset.sheet); last = ''; } });

  panel.addEventListener('click', e => { const b = e.target.closest('[data-live]'), k = b && b.dataset.live; if (b) dispatchEvent(new CustomEvent('klippin:data', { detail: { state: k === 'loading' || k === 'failed' ? k : 'ready', live: k !== 'offline' } })); });
  addEventListener('klippin:data', e => { const { state = 'ready', live = true } = e.detail, k = state !== 'ready' ? state : live ? 'live' : 'offline'; panel.querySelectorAll('[data-live]').forEach(x => x.setAttribute('aria-pressed', x.dataset.live === k)); });

  const undo = () => { if (!past.length) return; set = past.pop(); last = ''; done(); };
  $t('twUndo').onclick = undo;
  $t('twReset').onclick = () => step(() => { set = {}; });
  const eye = $t('twEye');
  eye.onpointerdown = () => apply({}); eye.onpointerup = eye.onpointerleave = eye.onpointercancel = () => apply();
  eye.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') apply({}); }; eye.onkeyup = eye.onblur = () => apply();
  $t('twCopy').onclick = async () => {
    const names = Object.fromEntries(mains()), say = (n, v) => { if (v?.[0] !== '@') return v; const [k, a] = v.slice(1).split('#'); return names[k] + (a ? ` ${Math.round(parseInt(a, 16) / 2.55)}%` : ''); };
    const line = n => n.startsWith('--main-') ? `New main colour, ${names[n]}: ${set[n]}` : `${NAMES[n]} (${n}): ${say(n, HOME[n]) || base[n]} to ${say(n, set[n])}`;
    const text = 'Dashboard colour changes\n' + Object.keys(set).filter(n => !n.startsWith('name:')).sort((a, b) => isMain(b) - isMain(a)).map(line).join('\n');
    try { await navigator.clipboard.writeText(text); $t('twCopy').lastElementChild.textContent = 'Copied'; }
    catch { refresh(); $t('twCopy').insertAdjacentHTML('beforebegin', '<textarea readonly aria-label="Your changes"></textarea>'); const a = panel.querySelector('textarea'); a.value = text; a.select(); }
  };

  /* Pick: which of the listed colours does the clicked thing use? */
  const mark = Object.assign(document.createElement('div'), { className: 'tw-mark', hidden: true }); document.body.append(mark);
  let picking = false;
  function coloursOf(el) {
    const all = rules(), defs = {}, found = new Set();
    for (const r of all) if (r.selectorText === ':root' || r.selectorText.includes('data-system')) for (const p of r.style) if (p.startsWith('--')) defs[p] = r.style.getPropertyValue(p);
    const follow = (text, depth = 0) => { for (const [, n] of text.matchAll(/var\((--[\w-]+)/g)) { if (n in NAMES && isColour(n)) found.add(n); else if (defs[n] && depth < 5) follow(defs[n], depth + 1); }
      for (const [, id] of text.matchAll(/url\(["']?#([\w-]+)/g)) follow(document.getElementById(id)?.outerHTML || '', depth + 1); };
    const text = getComputedStyle(el).color, probe = document.createElement('i'); document.body.append(probe);
    if (el.textContent.trim()) for (const n of Object.keys(NAMES).filter(n => /^--color-(text|link|selected|ongoing|rise|fall|upcoming|danger|series|live)/.test(n))) { probe.style.color = `var(${n})`; if (getComputedStyle(probe).color === text) { found.add(n); break; } }
    probe.remove();
    if (el.closest('#chart')) ['--color-data-start', '--color-data-mid', '--color-data-end', '--color-series-views', '--color-series-clips'].forEach(n => found.add(n));
    for (let e = el; e && e !== document.body.parentNode; e = e.parentElement) {
      for (const r of all) { if (/:hover|:focus|:disabled|data-system/.test(r.selectorText)) continue;
        const sel = r.selectorText.replace(/::[\w-]+(\([^)]*\))?/g, ''); let hit = false; try { hit = e.matches(sel); } catch { /* selector left empty */ }
        if (hit) follow([...r.style].filter(p => !p.startsWith('--') && p !== 'color').map(p => r.style.getPropertyValue(p)).join(' ') + ' ' + (/background|border/.test(r.cssText) ? r.cssText.replace(/[{;]\s*color:[^;]+;/g, ';') : '')); }
      if (e.getAttribute('fill') || e.getAttribute('stroke')) follow(e.getAttribute('fill') + ' ' + e.getAttribute('stroke'));
      const c = getComputedStyle(e); if (!(e instanceof SVGElement) && (c.backgroundImage !== 'none' || c.backgroundColor !== 'rgba(0, 0, 0, 0)')) break;
    }
    return [...found];
  }
  const setPick = on => { picking = on; root.classList.toggle('tw-picking', on); $t('twPick').classList.toggle('active', on); $t('twPick').setAttribute('aria-pressed', on); if (!on) mark.hidden = true; };
  $t('twPick').onclick = () => setPick(!picking);
  const mine = e => e.target.closest?.('.tw, .tw-open');
  addEventListener('pointermove', e => { if (!picking || mine(e)) return; const r = e.target.getBoundingClientRect(); mark.hidden = false; Object.assign(mark.style, { left: r.left - 2 + 'px', top: r.top - 2 + 'px', width: r.width + 4 + 'px', height: r.height + 4 + 'px' }); }, true);
  for (const type of ['pointerdown', 'mousedown', 'click']) addEventListener(type, e => {
    if (!picking || mine(e)) return;
    e.preventDefault(); e.stopPropagation(); if (type !== 'click') return;
    const names = coloursOf(e.target); setPick(false);
    $t('twSel').innerHTML = `<h3>In what you clicked${names.length ? '' : '<small>Nothing from the list. Try a spot next to it.</small>'}</h3>${names.map(n => colourRow([n, NAMES[n]])).join('')}`;
    refresh(); panel.querySelector('.body').scrollTop = 0;
  }, true);

  const show = on => { panel.hidden = !on; $t('twBar').hidden = on; root.classList.toggle('tw-on', on); if (!on) { setPick(false); closePop(); } dispatchEvent(new Event('resize')); };
  $t('twOpen').onclick = () => { show(true); $t('twClose').focus(); }; $t('twClose').onclick = () => { show(false); $t('twOpen').focus(); };
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && pop) { e.stopPropagation(); return closePop(true); }
    if (e.key === 'Escape' && picking) setPick(false);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !panel.hidden && !e.target.matches('.t, #pillarQ')) { e.preventDefault(); undo(); }
  });
  apply(); refresh();
}
