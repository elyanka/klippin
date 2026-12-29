/* Klippin client dashboard: sample data. Everything is made up: games, studio, accounts, captions, pillars, prices and figures.
   Never put a real client's names or terms here, this file is public.
   Everything on screen is computed from per-clip daily figures, priced the way the
   18 Dec 2026 spec describes (section 2), so every screen shows the same totals. */
const TODAY = new Date(2026, 11, 18);
const UPDATED = '13:00'; // last update of the figures, Paris time
const LIVE = true; // false once an update is overdue
const DAY = 864e5;
const CLIP_LIFE = 60; // days a clip is read for (spec, case 17)

const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayDiff = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY);

/* tiers: [from, to, CPM]. The open-ended €0 tier is added automatically. */
const FACTORIES = {
  kestrel2: {
    name: 'Kestrel Protocol · Season 2', mark: 'KP', phase: 2, short: 'Kestrel Season 2', start: new Date(2026, 9, 12), seed: 7, deposited: 105000,
    deals: [
      { s: new Date(2026, 9, 12), e: new Date(2026, 10, 18), tiers: [[0, 20e6, 1.1]] },
      { s: new Date(2026, 10, 19), e: new Date(2027, 0, 31), tiers: [[0, 45e6, .95], [45e6, 95e6, .7]] },
    ],
    posting: [[new Date(2026, 9, 12), new Date(2026, 10, 20), 24, 22500], [new Date(2026, 10, 21), TODAY, 41, 37000]],
    pillars: [['Best moments', .21], ['Fan edits', .17], ['Player runs', .14], ['Agents', .11], ['Winter Cup', .1], ['Patch notes', .09], ['Hidden details', .08], ['Gear builds', .07], ['Harbor Finals', .06], ['Lore', .05], ['Join the squad', .04], ['Solo queue', .04], ['Last stand', .04], ['Hot takes', .03]],
    platforms: { tiktok: .68, youtube: .2, instagram: .12 },
    who: ['kestrel.desk', 'vaultcam.daily', 'nightjar.plays', 'peregrin.mains', 'squadnotes.clips', 'ladder.recaps', 'optic.nook', 'quietops.edits'],
    captions: ['A wrench from across the map', 'Caught mid-emote', 'One against three at the docks', 'Frostline kit: the build to beat', 'The Lighthouse job in 30 s', 'Top tier, finally', 'Smoke against a turbine, a test nobody needed twice', 'Smoothest shot of the winter'],
    hashtags: ['kestrelprotocol', 'kestrelclips', 'season2', 'gaming', 'fps'],
  },
  bumblewick: {
    name: 'Bumblewick Forest', mark: 'BF', short: 'Bumblewick', start: new Date(2026, 9, 28), seed: 3, deposited: 55000,
    deals: [
      { s: new Date(2026, 9, 28), e: new Date(2026, 11, 6), tiers: [[0, 5e6, 1.4], [5e6, 18e6, .8]] },
      { s: new Date(2027, 0, 5), e: new Date(2027, 1, 28), tiers: [[0, 10e6, 1.2], [10e6, 30e6, .7], [30e6, 60e6, .5]] },
    ],
    posting: [[new Date(2026, 9, 28), new Date(2026, 11, 4), 14, 17500]],
    pillars: [['Player runs', .24], ['Song levels', .19], ['Throwback', .15], ['Big bosses', .12], ['Drawings', .1], ['Best moments', .09], ['Fast runs', .07], ['Two players', .06], ['Glowbugs', .05]],
    platforms: { tiktok: .5, youtube: .32, instagram: .18 },
    who: ['bumble.gang.clips', 'glowbug.tunes', 'wickrunner.plays', 'acorn.collects', 'mossmode.daily', 'bumblewick.fans'],
    captions: ['Clearing the level on the beat', 'Two players, one lantern', 'Last boss, zero hits', 'Nobody clears this one', 'Fastest run so far?', 'Every glowbug in 2 min'],
    hashtags: ['bumblewick', 'bumblewickforest', 'platformer', 'cozygames'],
  },
  kestrel1: {
    name: 'Kestrel Protocol · Season 1', mark: 'KP', phase: 1, short: 'Kestrel Season 1', start: new Date(2026, 3, 20), seed: 11, deposited: 34500,
    deals: [{ s: new Date(2026, 3, 20), e: new Date(2026, 9, 10), tiers: [[0, 30e6, 1.15]] }],
    posting: [[new Date(2026, 3, 20), new Date(2026, 9, 10), 9, 11800]],
    pillars: [['Best moments', .24], ['Fan edits', .2], ['Season 1 launch', .16], ['Agents', .13], ['Solo queue', .1], ['Last stand', .09], ['Hot takes', .08]],
    platforms: { tiktok: .8, youtube: .14, instagram: .06 },
    who: ['kestrel.desk', 'vaultcam.daily', 'drone.pocket', 'frag.almanac'],
    captions: ['First look at Season 1', 'Clean sweep at the depot', 'Drone of the month', 'Solo queue meltdown'],
    hashtags: ['kestrelprotocol', 'season1', 'kestrelclips'],
  },
  /* Shows the most tiers a deal can have (4 with the €0 one), and several deals in a row. */
  most: {
    name: 'Sample · Most price tiers', mark: '4T', short: 'Most tiers', start: new Date(2026, 6, 1), seed: 5, deposited: 160000,
    deals: [
      { s: new Date(2026, 6, 1), e: new Date(2026, 7, 31), tiers: [[0, 10e6, 1.3], [10e6, 30e6, 1]] },
      { s: new Date(2026, 8, 1), e: new Date(2026, 9, 15), tiers: [[0, 8e6, 1.2], [8e6, 16e6, .9], [16e6, 30e6, .7]] },
      { s: new Date(2026, 9, 16), e: new Date(2026, 10, 15), tiers: [[0, 25e6, 1]] },
      { s: new Date(2026, 10, 16), e: new Date(2027, 0, 31), tiers: [[0, 10e6, 1.2], [10e6, 22e6, .9], [22e6, 45e6, .6]] },
      { s: new Date(2027, 1, 1), e: new Date(2027, 3, 30), tiers: [[0, 15e6, 1.1], [15e6, 40e6, .8], [40e6, 80e6, .5]] },
    ],
    posting: [[new Date(2026, 6, 1), TODAY, 14, 36000]],
    pillars: [['Best moments', .25], ['Player runs', .22], ['Fan edits', .18], ['Big bosses', .13], ['Throwback', .12], ['Hot takes', .1]],
    platforms: { tiktok: .62, youtube: .22, instagram: .16 },
    who: ['sample.one', 'sample.two', 'sample.three', 'sample.four'],
    captions: ['Sample clip, first try', 'Sample clip, best moment', 'Sample clip, full run', 'Sample clip, reaction'],
    hashtags: ['sample', 'gaming', 'clips'],
  },
};

function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

/* Price views placed after `from` counted views, tier by tier (spec 2.3, cases 7 and 8). */
function price(from, views, tiers) {
  let eur = 0;
  for (const [a, b, cpm] of tiers) {
    const n = Math.min(b, from + views) - Math.max(a, from);
    if (n > 0) eur += n / 1000 * cpm;
  }
  return eur;
}

const built = {};
function factory(key) {
  if (built[key]) return built[key];
  const F = FACTORIES[key], r = rng(F.seed * 997), days = dayDiff(F.start, TODAY) + 1;
  const pick = (list, p) => { let a = 0; for (const [n, w] of list) { a += w; if (p < a) return n; } return list[0][0]; };
  const total = F.pillars.reduce((a, p) => a + p[1], 0), pillars = F.pillars.map(([n, w]) => [n, w / total]);
  const plats = Object.entries(F.platforms);
  const curve = Array.from({ length: CLIP_LIFE }, (_, a) => .34 * Math.exp(-a / 2.6) + .012 * Math.exp(-a / 22));
  const weekday = [1.18, .92, .95, .98, 1, 1.08, 1.22];

  const clips = [];
  for (const [from, to, perDay, avg] of F.posting) {
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const isToday = dayDiff(d, TODAY) === 0;
      const n = Math.max(1, Math.round(perDay * weekday[d.getDay()] * (.72 + r() * .56) * (isToday ? .5 : 1)));
      for (let i = 0; i < n; i++) {
        const potential = avg * Math.exp((r() + r() + r() - 1.5) * 2.1) * .72;
        const id = clips.length, who = F.who[Math.floor(r() * F.who.length)], tags = [];
        const want = 1 + Math.floor(r() * 3);
        while (tags.length < want) { const t = pick(pillars, r()); if (!tags.includes(t)) tags.push(t); else if (r() < .3) break; }
        const p = r(); let platform = 'tiktok', acc = 0;
        for (const [k, w] of plats) { acc += w; if (p < acc) { platform = k; break; } }
        const at = dayDiff(F.start, d), life = Math.min(CLIP_LIFE, days - at), daily = [];
        const lr = .045 + r() * .04, cr = .0015 + r() * .002, sr = .003 + r() * .006;
        let views = 0, likes = 0, comments = 0, shares = 0;
        for (let a = 0; a < life; a++) {
          const partial = at + a === days - 1 ? .55 : 1; // today, up to the last scrape
          const v = Math.round(potential * curve[a] * weekday[(d.getDay() + a) % 7] * (.8 + r() * .4) * partial);
          const row = [v, Math.round(v * lr * (.9 + r() * .2)), Math.round(v * cr), Math.round(v * sr)];
          daily.push(row); views += row[0]; likes += row[1]; comments += row[2]; shares += row[3];
        }
        const vid = String(7400000000000 + F.seed * 1e9 + id * 7919) + String(100000 + (id * 31337) % 899999);
        clips.push({
          id, at, posted: d, who, platform, pillars: tags, daily, views, likes, comments, shares, image: (id * 7 + F.seed) % 10,
          caption: F.captions[Math.floor(r() * F.captions.length)], videoId: vid,
          hashtags: F.hashtags.filter(() => r() < .55),
          url: platform === 'tiktok' ? `https://www.tiktok.com/@${who}/video/${vid}` : platform === 'youtube' ? `https://www.youtube.com/shorts/${vid.slice(-11)}` : `https://www.instagram.com/reel/${vid.slice(-11)}`,
        });
      }
    }
  }

  /* Stand-in pictures: spread by views, so the top clips do not repeat. */
  [...clips].sort((a, b) => b.views - a.views).forEach((c, i) => { c.image = [0, 8, 1, 6, 2, 3, 5, 9, 7, 4][i % 10]; });

  /* One figure per factory per day: views, amount in cents, deal, deal counter (spec 2.4). */
  const views = new Array(days).fill(0);
  clips.forEach(c => c.daily.forEach((row, a) => { views[c.at + a] += row[0]; }));
  const deals = F.deals.map(d => {
    const cap = d.tiers[d.tiers.length - 1][1];
    return { ...d, cap, max: price(0, cap, d.tiers), all: [...d.tiers, [cap, Infinity, 0]], views: 0, cents: 0,
      state: TODAY < d.s ? 'upcoming' : TODAY > d.e ? 'ended' : 'ongoing' };
  });
  const cents = views.map((v, i) => {
    const day = addDays(F.start, i), deal = deals.find(d => day >= d.s && day <= d.e);
    if (!deal) return 0;
    /* Round the deal's running total and bill the difference. Rounding each day on its own
       can push a deal a few cents over its maximum spend, which spec 1.3 rules out. */
    const c = Math.round(price(0, deal.views + v, deal.tiers) * 100) - deal.cents;
    deal.views += v; deal.cents += c;
    return c;
  });
  return built[key] = { key, F, days, clips, deals, views, cents, pillarNames: F.pillars.map(p => p[0]), date: i => addDays(F.start, i) };
}
