/* Review tool, not part of the design: a small handle on the right edge of the screen. It opens onto two things,
   a switch between this page and the client's original mockup (original/), and the colour panel of tweak.js.
   Both versions open on the same screen, factory and dates. Remove this file, its <script> tag and original/ for handoff. */
{
  const root = document.documentElement, app = document.getElementById('app'), bar = document.getElementById('twBar'), colours = document.getElementById('twOpen');
  const PAGE = 'original/index.html', TITLE = 'The client’s original mockup';
  bar.insertAdjacentHTML('afterbegin', `<div class="tools" id="tools" hidden><div class="cmp" role="group" aria-label="Version"><button data-v="newest" aria-pressed="true">Newest</button><button data-v="original" title="${TITLE}" aria-pressed="false">Original</button></div></div><button id="toolsTab" aria-expanded="false" aria-controls="tools" aria-label="Versions and colours" title="Versions and colours"><svg viewBox="0 0 256 256" aria-hidden="true"><use href="#i-caret-left"/></svg></button>`);
  const tools = document.getElementById('tools'), tab = document.getElementById('toolsTab'), buttons = tools.querySelectorAll('.cmp button');
  tools.append(colours);
  const unfold = on => { tools.hidden = !on; tab.setAttribute('aria-expanded', on); };
  tab.onclick = () => unfold(tools.hidden);
  addEventListener('pointerdown', e => { if (!tools.hidden && !bar.contains(e.target) && !e.target.closest?.('.tw')) unfold(false); });
  addEventListener('blur', () => { if (document.activeElement?.matches('.cmp-page')) unfold(false); }); // a click inside the original
  addEventListener('keydown', e => { if (e.key === 'Escape' && !tools.hidden && bar.contains(document.activeElement)) { unfold(false); tab.focus(); } });

  /* The mockup keeps its factory and dates in the browser under this name. It has no sample factory, so that one opens as the first. */
  const KEY = 'kp3en', TO = { most: 'kestrel2' };
  let now = 'newest', page = null, hash = '', y = 0;
  const parts = () => { const [view, query] = hash.slice(1).split('?'); return [view || 'dashboard', new URLSearchParams(query)]; };

  /* Where the original is, as an address of this page. */
  function read() {
    try {
      const [, q] = parts(), was = q.get('factory') || 'kestrel2', dates = q.get('dates') || '30', s = JSON.parse(localStorage.getItem(KEY) || '{}');
      const view = page.contentWindow.location.hash.slice(1) || 'dashboard', before = hash;
      if (s.factory && s.factory !== (TO[was] || was)) { q.set('factory', s.factory); q.delete('pillars'); }
      if (s.preset && s.preset !== 'custom' && s.preset !== (dates.includes('_') ? '30' : dates)) q.set('dates', s.preset);
      hash = '#' + view + '?' + q;
      if (view !== before.slice(1).split('?')[0]) y = 0;
    } catch { /* stays where it was */ }
  }
  function open() {
    hash = location.hash; y = scrollY;
    const [view, q] = parts(), f = q.get('factory') || 'kestrel2', dates = q.get('dates') || '30';
    try { localStorage.setItem(KEY, JSON.stringify({ factory: TO[f] || f, preset: dates.includes('_') ? '30' : dates })); } catch { /* opens on its first factory */ }
    const frame = page = document.createElement('iframe');
    frame.className = 'cmp-page'; frame.title = TITLE; frame.src = PAGE + '#' + view;
    frame.onload = () => { if (page !== frame) return; frame.classList.add('up'); root.classList.add('cmp-on'); app.inert = true; };
    document.body.append(frame);
  }
  function close() {
    read(); page.remove(); page = null; root.classList.remove('cmp-on'); app.inert = false;
    if (hash && hash !== location.hash) { addEventListener('hashchange', () => setTimeout(() => scrollTo(0, y), 60), { once: true }); location.hash = hash; } else scrollTo(0, y);
  }
  buttons.forEach(b => b.onclick = () => {
    if (b.dataset.v === now) return;
    now = b.dataset.v;
    buttons.forEach(x => x.setAttribute('aria-pressed', x === b));
    now === 'newest' ? close() : open();
  });
}
