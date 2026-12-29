(() => {
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = n => `<svg class="i" data-icon="${n}" viewBox="0 0 256 256" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`;

/* ── Formats ── */
const L = 'en-GB';
const int = v => Math.round(v).toLocaleString(L);
const eur = (cents, d = 0) => '€' + (cents / 100).toLocaleString(L, { minimumFractionDigits: d, maximumFractionDigits: d });
const euros = v => '€' + v.toLocaleString(L);
const cpm = v => '€' + v.toLocaleString(L, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = (v, least, most) => { const n = d => (v / d).toLocaleString(L, { minimumFractionDigits: least, maximumFractionDigits: most }); return v >= 999950 ? n(1e6) + 'M' : v >= 1e4 ? n(1e3) + 'K' : int(v); };
const short = v => compact(v, 1, 1); // measured figures: always one decimal, so they line up and compare
const exact = v => compact(v, 0, 2); // tier limits and chart scales, which are round numbers
const pct = v => (v * 100).toLocaleString(L, { minimumFractionDigits: v > 0 && v < 1 ? 1 : 0, maximumFractionDigits: 1 }) + '%';
const day = d => d.toLocaleDateString(L, { day: 'numeric', month: 'short' });
const full = d => d.toLocaleDateString(L, { day: 'numeric', month: 'short', year: 'numeric' });
const span = (a, b) => +a === +b ? full(a) : a.getFullYear() !== b.getFullYear() ? `${full(a)} – ${full(b)}` : a.getMonth() !== b.getMonth() ? `${day(a)} – ${full(b)}` : `${a.getDate()} – ${full(b)}`;
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); // "Équipe" is found by "equipe"
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
const PLAT = { tiktok: 'TikTok', youtube: 'YouTube', instagram: 'Instagram' };
const VIEWS = { dashboard: ['Dashboard', 'squares-four'], clips: ['Clips', 'play-circle'], reports: ['Reports', 'file-text'], billing: ['Billing', 'credit-card'] };
const MAX_ROWS = 1048575; // Excel rows per tab, minus the header

/* ── State ── */
const blank = () => ({ preset: '30', from: '', to: '', pillars: [], platform: 'all', find: '' });
const S = { factory: 'kestrel2', view: 'dashboard', ...blank(), sort: 'views', mode: 'day', tab: null, fullColumns:false, shown: 30, pop: false, q: '', weekly: true };
const filtered = () => S.pillars.length > 0 || S.platform !== 'all';

function range(D) {
  const last = D.days - 1;
  let a = 0, b = last;
  if (S.preset === 'custom' && S.from && S.to) {
    a = dayDiff(D.F.start, fromIso(S.from)); b = dayDiff(D.F.start, fromIso(S.to));
    if (a > b) [a, b] = [b, a];
    a = Math.min(last, Math.max(0, a)); b = Math.min(last, Math.max(0, b));
  } else if (S.preset !== 'all') a = Math.max(0, last - (S.preset === '7' ? 7 : 30) + 1);
  return { a, b, n: b - a + 1 };
}
/* Several pillars: a clip must carry all of them (AND). */
const matching = (D, pillars = S.pillars, platform = S.platform) => D.clips.filter(c => (platform === 'all' || c.platform === platform) && pillars.every(p => c.pillars.includes(p)));
/* Clips with views in the chosen dates if this pillar joins the others. */
const reach = (D, r, p) => matching(D, [...S.pillars, p]).filter(c => c.at <= r.b && c.at + c.daily.length > r.a).length;

/* Daily totals of a set of clips between two days. */
function totals(D, clips, a, b) {
  const days = Array.from({ length: b - a + 1 }, (_, i) => ({ i: a + i, views: 0, engagement: 0, clips: 0, cents: D.cents[a + i] || 0 }));
  const perClip = new Map();
  for (const c of clips) {
    if (c.at >= a && c.at <= b) days[c.at - a].clips++;
    let v = 0;
    for (let k = Math.max(0, a - c.at), end = Math.min(c.daily.length - 1, b - c.at); k <= end; k++) {
      const row = c.daily[k], d = days[c.at + k - a];
      d.views += row[0]; d.engagement += row[1] + row[2] + row[3]; v += row[0];
    }
    if (v) perClip.set(c, v);
  }
  return { days, perClip, views: sum(days, d => d.views), engagement: sum(days, d => d.engagement), clips: sum(days, d => d.clips), cents: sum(days, d => d.cents) };
}

/* ── Side panel ── */
const named = (f, share) => { const [game, phase] = f.name.split(' · '); return `<span class="game"><b>${esc(game)}</b>${phase || share ? `<small>${esc(phase || '')}${share ? `<i>${phase ? ' · ' : ''}${share}</i>` : ''}</small>` : ''}</span>`; };
/* Initials, and the phase number when two factories share a game. */
const mark = f => `<span class="mark" aria-hidden="true">${esc(f.mark)}${f.phase ? `<i>${f.phase}</i>` : ''}</span>`;
/* Next. Factory totals and deal rates always use the full unfiltered history. */
const layout='k';
function moneyPanel(D,mode) {
  const d=D.deals.find(d=>d.state==='ongoing'), spent=sum(D.cents,v=>v);
  const price=d?.all.find(([lo,hi])=>lo<=d.views && d.views<hi)?.[2];
  const pctSpent=spent/D.F.deposited;
  const funds=`<div class="funds" title="${eur(spent,2)} spent of ${euros(D.F.deposited)} deposited">
    <div class="fund-caption">Spent / deposited</div>
    <div class="fund-amount"><strong>${eur(spent)}</strong><span> / ${euros(D.F.deposited)}</span></div>
    <div class="fund-meter"><div style="width:${Math.min(100,pctSpent)}%"></div></div></div>`;
  const rates=d?`<div class="rates" title="Current CPM is the price of the next 1,000 views at this tier. Effective CPM averages all views in this deal.">
    <div><span>Current CPM</span><strong>${price===0?'Free':cpm(price)}</strong></div>
    <div><span>Deal avg. CPM</span><strong>${d.views?cpm(d.cents*10/d.views):'—'}</strong></div></div>`:
    '<div class="free-deal">No active deal<br>Views are not charged.</div>';
  const wrap=(where,body)=>`<a class="balance ${where}" href="#billing" aria-label="View billing. ${eur(spent,2)} spent of ${euros(D.F.deposited)} deposited. ${d?'Current CPM '+cpm(price)+', effective deal CPM '+(d.views?cpm(d.cents*10/d.views):'unavailable'):'No active deal, views are not charged.'}">${body}</a>`;
  if(mode==='a') return [wrap('inline-funds',funds+rates),''];
  if(mode==='c') return [wrap('top-funds',funds),wrap('lower-rates',rates)];
  return ['',wrap('pocket',funds+rates)];
}
function metricGroup(D,key,selector){
  const spent=sum(D.cents,v=>v),total=D.F.deposited*100;
  const deal=D.deals.find(x=>x.state==='ongoing');
  const current=deal?.all.find(([lo,hi])=>lo<=deal.views && deal.views<hi)?.[2];
  const rate=deal?cpm(current):'',avg=deal?.views?cpm(deal.cents*10/deal.views):'—';
  const fields=[
    ['Spent',eur(spent),'wallet','Factory spend to date · '+eur(spent,2)],
    ['Deposited',eur(total),'credit-card','Total deposited into this factory'],
    ['Current CPM',rate,'eye','Current tier price per 1,000 views'],
    ['Deal avg. CPM',avg,'clock','Effective CPM across the active deal']
  ];
  const rows=(from,to)=>fields.slice(from,to).map(([label,value,glyph,tip])=>`<span class="figure" title="${tip}"><span>${key==='h'?icon(glyph):''}${label}</span><b>${value}</b></span>`).join('');
  const none='<span class="metric-none">No active deal. Views are not charged.</span>';
  const breakdown=deal?rows(2,4):none;
  let info=`<a href="#billing" class="figures" aria-label="View billing. ${eur(spent,2)} spent of ${eur(total)} deposited. ${deal?'Current CPM '+rate+', deal average CPM '+avg:'No active deal. Views are not charged.'}">${rows(0,2)}${breakdown}</a>`;
  if('ijk'.includes(key)){
    const share=total?Math.round(spent/total*100)+'% spent':'No deposits';
    const money=`<span class="fig-amount"><b>${eur(spent)}</b> ${key==='j'?'of':'/'} ${eur(total)}</span>`;
    const hint=deal?'CPM details':'No active deal';
    let line=`<span class="fig-head">Spent / deposited ${icon('caret-down')}</span>
      <span class="fig-amount"><b>${eur(spent)}</b> / ${eur(total)}</span>
      <span class="reveal-label">${deal?'CPM details':'No active deal'}</span>`;
    if(key==='j')line=`<span class="money-heading"><span>${share}</span><span class="rate-hint">${hint} ${icon('caret-down')}</span></span>${money}`;
    if(key==='k')line=`<span class="dock-wallet">${icon('wallet')}</span><span class="money-heading">${money}${icon('caret-down')}</span>${deal?'':'<span class="no-current">No active deal</span>'}`;
    const label=key==='i'?'':` aria-label="${key==='j'?share+', ':''}${eur(spent,2)} of ${eur(total)} deposited. ${hint} and balance"`;
    info=`<button class="reveal-cost" type="button" aria-expanded="false"${label}>
      ${line}
      <span class="fold"><span>${key==='k'?`<span class="dock-money">Spent / deposited ${money}</span>`:''}<span class="figures">${deal||key==="i"?breakdown:'<span class="metric-none">Views are not charged.</span>'}<span class="figure" title="Unspent portion of factory deposits"><span>Balance</span><b>${eur(total-spent,2)}</b></span></span></span></span>
    </button>`;
  }
  return `<div class="factory-group variant-${key}" role="group" aria-label="Factory and budget">${selector}${info}</div>`;
}
let ratePinned=false;
function bindRates(){
  const control=$('.rail .reveal-cost');
  if(!control)return;
  let over=false,focus=false,closed=false;
  control.dismiss=()=>{ratePinned=false;closed=true;sync()};
  const sync=()=>control.setAttribute('aria-expanded',String(ratePinned||!closed&&(over||focus)));
  control.onpointerenter=e=>{if(e.pointerType==='mouse'){over=true;closed=false;sync()}};
  control.onpointerleave=()=>{over=false;closed=false;sync()};
  control.onfocus=()=>{focus=control.matches(':focus-visible');sync()};
  control.onblur=()=>{focus=false;closed=false;sync()};
  control.onclick=()=>{ratePinned=!ratePinned;closed=!ratePinned;sync()};
  control.onkeydown=e=>{if(e.key==='Escape'){ratePinned=false;closed=true;sync()}};
  sync();
}


document.addEventListener('pointerdown',e=>{
  if(innerWidth<=640&&!e.target.closest('.reveal-cost'))$('.rail .variant-k .reveal-cost')?.dismiss?.();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&innerWidth<=640)$('.rail .variant-k .reveal-cost')?.dismiss?.();
});
function family(k){return 'jk'.includes(k)?'refined':'ghi'.includes(k)?'metrics':'def'.includes(k)?'joined':'old'}
function joined(key){return family(key)!=='old'}
function composeGroup(D,key,selector){
  if('ghijk'.includes(key)) return metricGroup(D,key,selector);
  const summary=moneyPanel(D,'b')[1].replace('balance pocket','balance attached');
  return `<div class="factory-group" role="group" aria-label="Factory and budget">${selector}${summary}</div>`;
}
function placeBudget(D) {
  const rail=$('.dock .rail'), selector=$('#factory'), nav=$('#nav');
  const previous=$('.factory-group',rail);
  if(previous){previous.before(selector);previous.remove()}
  $$('.balance',rail).forEach(n=>n.remove());
  rail.dataset.layout=layout;
  if(data!=='ready')return;
  if(joined(layout)){
    selector.insertAdjacentHTML('beforebegin',composeGroup(D,layout,''));
    $('.factory-group',rail).prepend(selector);
    bindRates();
  }else{
    const [above,below]=moneyPanel(D,layout);
    selector.insertAdjacentHTML('afterend',above);
    nav.insertAdjacentHTML('afterend',below);
  }
}
/* Daily sparklines use separate scales, leave gaps on undefined rates and dash the partial day. */
/* Same daily measurements and monotone interpolation as the large chart.
   Keep the marker in CSS pixels even when the SVG is stretched. */
function trendBackdrop(values,key,partial,description){
  const n=values.length, valid=values.filter(v=>v!=null);
  const low=Math.min(...valid), high=Math.max(...valid);
  const x=i=>100*i/(n-1),y=v=>low===high?57:87-66*(v-low)/(high-low);
  const stop=partial?n-2:n-1;
  let stroke='',shade='',run=[],guides='';
  const stride=Math.max(2,Math.round((n-1)/5));
  for(let i=0;i<=stop;i++){
    if(values[i]==null)continue;
    const px=x(i),py=y(values[i]);
    run.push([px,py]);
    if(i>0 && (stop-i)%stride===0)guides+=`<path d="M${px} ${py} V101"/>`;
    if(i===stop||values[i+1]==null){
      const segment=curve(run);
      stroke+=segment;
      shade+=segment+` L${px} 102 L${run[0][0]} 102 Z`;
      run=[];
    }
  }
  const last=values.findLastIndex((v,i)=>i<=stop&&v!==null);
  const lead=partial?`<path class="unfinished" d="M${x(stop)} ${y(values[stop])} L100 ${y(values[n-1])}"/>`:'';
  const mark=last>0?`<i style="left:${x(last)}%;top:${y(values[last])}%"></i>`:'';
  return `<span class="backdrop-trend" style="--trend-stroke:url(#mini-${key})" role="img" aria-label="${description}" title="${description}">
   <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
     <defs>
      <linearGradient id="mini-${key}" gradientUnits="userSpaceOnUse" x1="0" x2="100" y1="0" y2="0"><stop stop-color="var(--color-data-start)"/><stop offset=".5" stop-color="var(--color-data-mid)"/><stop offset="1" stop-color="var(--color-data-end)"/></linearGradient>
      <linearGradient id="tint-${key}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="10" y2="104">
       <stop stop-color="currentColor" stop-opacity=".46"/><stop offset="1" stop-color="currentColor" stop-opacity=".02"/>
      </linearGradient>
      <linearGradient id="ray-${key}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="18" y2="100">
       <stop stop-color="var(--color-data-point)" stop-opacity=".46"/><stop offset="1" stop-color="var(--color-data-point)" stop-opacity="0"/>
      </linearGradient>
     </defs>
     <path d="${shade}" fill="url(#tint-${key})"/>
     <g stroke="url(#ray-${key})">${guides}</g>
     <path class="trace" d="${stroke}"/>${lead}
   </svg>${mark}
  </span>`;
}


function miniChart(days,key,isToday){
  const values=days.map(d=>key==='heart'?(d.views?d.engagement/d.views:null):key==='wallet'?d.cents:key==='play-circle'?d.clips:d.views);
  const real=values.filter(v=>v!==null);
  if(!real.length || values.length<2)return '';
  const low=Math.min(...real),high=Math.max(...real),n=values.length;
  const x=i=>n===1?90:2+176*i/(n-1),y=v=>high===low?16:27-22*(v-low)/(high-low);
  const point=i=>x(i).toFixed(2)+','+y(values[i]).toFixed(2);
  const part=isToday && n>1 && values.at(-1)!=null && values.at(-2)!=null;
  let stroke='',fill='',start=-1;
  for(let i=0;i<n-(part?1:0);i++){
    if(values[i]==null)continue;
    if(i===0 || values[i-1]==null){start=i;stroke+='M'+point(i);fill+='M'+point(i);}
    else{stroke+='L'+point(i);fill+='L'+point(i);}
    if(values[i+1]==null || i===n-(part?2:1))fill+='L'+x(i)+',32 L'+x(start)+',32Z';
  }
  const last=values.findLastIndex(v=>v!==null);
  const caption={heart:'Engagement rate',wallet:'Factory spend','play-circle':'Clips posted',eye:'Views'}[key];
  const fmt=v=>key==='heart'?pct(v):key==='wallet'?eur(v,2):int(v);
  const desc=caption+' by day, '+(low===high?fmt(low):fmt(low)+' to '+fmt(high))+(part?'. Dashed segment includes today so far.':'');
  return trendBackdrop(values,key,part,desc)+`<svg class="trend" role="img" aria-label="${desc}" viewBox="0 0 180 32" preserveAspectRatio="none"><title>${desc}</title>
   <defs><linearGradient id="wash-${key}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
   <path d="${fill}" fill="url(#wash-${key})"/><path d="${stroke}" />${part?`<path stroke-dasharray="2 3" d="M${point(n-2)} L${point(n-1)}"/>`:''}
   <circle class="tip-dot" cx="${x(last)}" cy="${y(values[last])}" r="1.85" fill="currentColor"/></svg>`;
}

/* Export history in prototype time. Keep manual previews scoped to each factory. */
const historyKey='klippin-next-exports-v1';
let manual={};
try {manual=JSON.parse(localStorage.getItem(historyKey))||{}} catch {}
function historyList(D){
  const back=(TODAY.getDay()+6)%7, list=[];
  for(let k=0;k<D.days;k+=7){
    const made=addDays(TODAY,-back-k),a=dayDiff(D.F.start,addDays(made,-7)),b=a+6;
    if(a<0)break;
    if(D.clips.some(c=>c.at<=b && c.at+c.daily.length>a))list.push({a,b,made:iso(made),time:'09:00',type:'Weekly',...blank()});
  }
  const end=D.days-4;
  if(end>=6){
    const p=D.pillarNames[0];
    const c=D.clips.find(c=>c.at<=end && c.pillars.includes(p) && c.at>=end-13);
    if(c)list.push({...blank(),a:Math.max(0,end-13),b:end,made:iso(D.date(end+1)),time:'14:12',type:'Manual',pillars:[p]});
    const two=D.clips.find(c=>c.platform==='tiktok' && c.pillars.length>1 && c.at<=end-9 && c.at>=end-22);
    if(two)list.push({...blank(),a:Math.max(0,end-22),b:end-9,made:iso(D.date(end-8)),time:'17:40',type:'Manual',platform:'tiktok',pillars:two.pillars.slice(0,2)});
  }
  list.push(...(manual[D.key]||[]));
  return list.sort((a,b)=>(b.made+b.time).localeCompare(a.made+a.time));
}
function exportHistory(D){
  const items=historyList(D), clipsIn=({a,b,platform,pillars})=>matching(D,pillars,platform).filter(c=>c.at>=a && c.at<=b).length;
  return `<section class="panel history" id="exportLog"><div class="panel-head"><h2>Previous exports</h2></div>
   ${items.length?`<div class="history-frame"><table aria-label="Previous exports"><thead><tr>${[['file','Dates'],['type','Type'],['where','Platforms'],['pillars','Pillars'],['count','Clips posted'],['made','Created']].map(([k,n])=>`<th class="log-${k}" scope="col">${n}</th>`).join('')}<th class="log-act" scope="col"><span class="sr">Actions</span></th></tr></thead><tbody tabindex="0" aria-label="Export records">
    ${items.map((item,index)=>{
      const {a,b,type,made,time,platform,pillars}=item, name=fileName(D,a,b,item);
      const which=`${type.toLowerCase()} export ${span(D.date(a),D.date(b))}, created ${made} ${time}`;
      const on=platform==='all'?Object.keys(PLAT):[platform], places=on.map(p=>PLAT[p]).join(', ');
      return `<tr data-peek-export="${index}"><td class="log-file">${span(D.date(a),D.date(b))}</td><td class="log-type"><span class="log-kind ${type==='Manual'?'manual':''}">${type}</span></td>
       <td class="log-where"><span role="img" aria-label="${places}" title="${places}">${on.map(p=>icon(p+'-logo-fill')).join('')}</span></td>
       <td class="log-pillars">${pillars.length?tags(pillars):'<span class="muted">All pillars</span>'}</td><td class="log-count">${int(clipsIn(item))}<span class="log-unit"> clips</span></td>
       <td class="log-made" title="${full(fromIso(made))}, ${time} Paris time">${day(fromIso(made))} <span class="muted">${time}</span></td>
       <td class="log-act"><button title="View" data-peek-export="${index}" aria-haspopup="dialog" aria-label="View ${which}">${icon('eye')}</button><button title="Download Excel" data-old="${esc(name)}" aria-label="Download ${which}">${icon('download-simple')}</button></td></tr>`;
    }).join('')}</tbody></table></div>`:'<p class="muted small">No exports yet.</p>'}</section>`;
}
function previewExport(){
  const D=factory(S.factory),{a,b}=range(D);
  const time=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Paris',hour:'2-digit',minute:'2-digit'}).format(new Date());
  (manual[D.key]??=[]).unshift({a,b,platform:S.platform,pillars:[...S.pillars],type:'Manual',made:iso(TODAY),time});
  try {localStorage.setItem(historyKey,JSON.stringify(manual));} catch {}
  $('#exportLog').outerHTML=exportHistory(D);
  fitTags();
  edges();
  toast('Prototype only · Manual export added to history. No file downloaded.');
}


function rail(D) {
  placeBudget(D);
  const spent = sum(D.cents, c => c), p = spent / 100 / D.F.deposited, round = 2 * Math.PI * 19;
  const only = Object.keys(FACTORIES).length === 1; // nothing to choose from: no arrow, not a button
  const ring = (text, id) => `<svg class="ring" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="1" x2="1" y2="0"><stop stop-color="var(--color-data-start)"/><stop offset="1" stop-color="var(--color-data-mid)"/></linearGradient></defs>
      <circle cx="22" cy="22" r="19"/><circle class="done" stroke="url(#${id})" cx="22" cy="22" r="19" stroke-dasharray="${Math.min(1, p) * round} ${round}" transform="rotate(-90 22 22)"/><text x="22" y="26" text-anchor="middle">${text}</text></svg>`;
  const share = `${Math.round(p * 100)}%`, amounts = `${eur(spent)} / ${euros(D.F.deposited)}`;
  $('#factory').innerHTML = ring(esc(D.F.mark) + (D.F.phase ? `<tspan class="no" dx="2">${D.F.phase}</tspan>` : ''), 'ring-factory') + named(D.F, share + ' spent') + (only ? '' : icon('caret-up-down'));
  $('#factory').disabled = only;
  $('#factory').setAttribute('aria-label', `Factory: ${D.F.name}, ${share} of the deposits spent`);
  $('#factory').dataset.tip = `${D.F.name} · ${amounts} spent / deposited`;
  $('#factory').dataset.more = `${amounts} spent / deposited`;
  $('#nav').innerHTML = Object.entries(VIEWS).map(([k, [n, i]]) => `<a href="#${k}" data-tip="${n}" ${k === S.view ? 'aria-current="page"' : ''}>${icon(k === S.view ? i + '-fill' : i)}<span>${n}</span></a>`).join('');
}

/* ── Filters ── */
/* The period the changes on the dashboard are measured against. None for "Since launch" or when it starts before the factory. */
const before = r => S.preset !== 'all' && r.a - r.n >= 0 ? { a: r.a - r.n, b: r.a - 1 } : null;
function filters(D) {
  const r = range(D), q = S.q.trim().toLowerCase();
  const list = D.pillarNames.filter(p => p.toLowerCase().includes(q));
  return `<div class="seg" role="group" aria-label="Date range">${[['7', '7 days'], ['30', '30 days'], ['all', 'Since launch'], ['custom', 'Custom']].map(([k, n]) => `<button data-preset="${k}" ${S.preset === k && k !== '30' ? 'class="on"' : ''} aria-pressed="${S.preset === k}">${n}</button>`).join('')}</div>
    ${S.preset === 'custom' ? `<div class="dates">${dateField('from', D.date(r.a))}<span>to</span>${dateField('to', D.date(r.b))}</div>` : ''}
    <div class="pop-box"><button class="control ${S.pillars.length ? 'on' : ''}" id="pillarBtn" aria-expanded="${S.pop}">${icon('tag')}${S.pillars.length ? 'Pillars' : 'All pillars'}${S.pillars.length ? ` · ${S.pillars.length}` : ''}${icon('caret-down')}</button>
      ${S.pop ? `<div class="pop" role="dialog" aria-label="Filter by pillar"><div class="search">${icon('magnifying-glass')}<input id="pillarQ" placeholder="Search pillars" aria-label="Search pillars" value="${esc(S.q)}" autocomplete="off"></div>
        <ul>${list.map(p => { const n = reach(D, r, p), on = S.pillars.includes(p); return `<li><label><input type="checkbox" data-pillar="${esc(p)}" ${on ? 'checked' : n ? '' : 'disabled'}><span>${esc(p)}</span><span>${int(n)}</span></label></li>`; }).join('') || '<li class="rule">No pillar matches.</li>'}</ul>
        <p class="rule">Shows clips that have every pillar you pick. The numbers are clips with views in these dates.</p></div>` : ''}</div>
    ${picker('platform', S.platform === 'all' ? 'All platforms' : PLAT[S.platform], S.platform === 'all' ? 'stack-simple' : S.platform + '-logo-fill', 'Platform', S.platform !== 'all')}
    ${S.pillars.slice(0, 2).map(p => `<button class="chip" data-remove="${esc(p)}" aria-label="Remove ${esc(p)}">${esc(p)}${icon('x')}</button>`).join('')}${S.pillars.length > 2 ? `<button class="chip" id="pillarMore" aria-label="${S.pillars.length - 2} more: ${esc(S.pillars.slice(2).join(', '))}. Open the list">+${S.pillars.length - 2}</button>` : ''}
    ${filtered() || S.preset !== '30' ? '<button class="link" id="reset">Reset filters</button>' : ''}`;
}

/* ── Calendar ── one month for both date fields. Picking the first day moves on to the last one. */
const dateField = (id, d) => `<button class="control date" id="${id}" data-date aria-haspopup="dialog" aria-expanded="${cal ? cal.field === id : false}" aria-label="${id === 'from' ? 'From' : 'To'}: ${full(d)}"><span>${full(d)}</span>${icon('calendar-blank')}</button>`;
let cal = null; // { field, day }: the field being set and the day the keyboard is on
const limits = () => [factory(S.factory).F.start, TODAY];
const within = d => { const [a, b] = limits(); return d < a ? a : d > b ? b : d; };
const chosen = field => { const D = factory(S.factory), r = range(D); return D.date(field === 'from' ? r.a : r.b); };
function drawCal(focus) {
  const [min, max] = limits(), a = chosen('from'), b = chosen('to'), y = cal.day.getFullYear(), m = cal.day.getMonth();
  const first = new Date(y, m, 1), start = addDays(first, -((first.getDay() + 6) % 7)), weeks = Math.ceil((dayDiff(start, new Date(y, m + 1, 0)) + 1) / 7);
  const step = (n, label, off) => `<button class="step" data-step="${n}" aria-label="${label}" ${off ? 'disabled' : ''}>${icon('caret-right')}</button>`;
  const cell = d => {
    if (d.getMonth() !== m) return '<td></td>';
    const on = +d === +a || +d === +b, cls = [d >= a && d <= b ? 'in' : '', +d === +a ? 'a' : '', +d === +b ? 'b' : ''].join(' ');
    return `<td class="${cls}"><button data-day="${iso(d)}" tabindex="${+d === +cal.day ? 0 : -1}" aria-label="${full(d)}" ${on ? 'aria-pressed="true"' : ''} ${+d === +TODAY ? 'aria-current="date"' : ''} ${d < min || d > max ? 'disabled' : ''}>${d.getDate()}</button></td>`;
  };
  $('#cal').innerHTML = `<div class="cal-head">${step(-1, 'Previous month', first <= min)}<b aria-live="polite">${first.toLocaleDateString(L, { month: 'long', year: 'numeric' })}</b>${step(1, 'Next month', new Date(y, m + 1, 1) > max)}</div>
    <table role="presentation"><thead><tr>${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(w => `<th>${w}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: weeks }, (_, w) => `<tr>${Array.from({ length: 7 }, (_, i) => cell(addDays(start, w * 7 + i))).join('')}</tr>`).join('')}</tbody></table>
    <p class="cal-note">${cal.field === 'from' ? 'Choose the first day' : 'Choose the last day'}</p>`;
  if (focus) $('#cal [tabindex="0"]').focus({ preventScroll: true });
}
function placeCal() {
  const c = $('#cal'), b = $('#' + cal.field).getBoundingClientRect(), h = c.offsetHeight, below = innerHeight - b.bottom - 8 >= h || b.top < h + 8;
  c.style.left = Math.max(8, Math.min(document.documentElement.clientWidth - c.offsetWidth - 8, b.left)) + 'px';
  c.style.top = (below ? b.bottom + 6 : b.top - h - 6) + 'px';
}
function openCal(field) {
  cal = { field, day: chosen(field) };
  $$('[data-date]').forEach(f => f.setAttribute('aria-expanded', f.id === field));
  $('#cal').setAttribute('aria-label', field === 'from' ? 'First day' : 'Last day');
  $('#cal').showPopover(); drawCal(true); placeCal();
}
function closeCal(back) {
  if (!cal) return;
  const f = $('#' + cal.field); cal = null; $('#cal').hidePopover();
  if (f) { f.setAttribute('aria-expanded', 'false'); if (back) f.focus({ preventScroll: true }); }
}
function pickDay(d) {
  const { field } = cal, a = field === 'from' ? d : chosen('from'), b = field === 'to' ? d : chosen('to');
  /* A last day before the first one starts a new range there. */
  if (field === 'to' && d < a) { set({ from: iso(d), to: iso(d) }); return openCal('to'); }
  set({ from: iso(a), to: iso(b < a ? a : b) });
  field === 'from' ? openCal('to') : closeCal(true);
}
$('#cal').addEventListener('click', e => {
  const s = e.target.closest('[data-step]'), d = e.target.closest('[data-day]');
  if (s) { cal.day = within(new Date(cal.day.getFullYear(), cal.day.getMonth() + +s.dataset.step, 1)); drawCal(); placeCal(); const again = $(`#cal [data-step="${s.dataset.step}"]`); (again.disabled ? $('#cal [tabindex="0"]') : again).focus({ preventScroll: true }); }
  if (d) pickDay(fromIso(d.dataset.day));
});
$('#cal').addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); return closeCal(true); }
  if (!e.target.closest('[data-day]')) return;
  const d = cal.day, week = (d.getDay() + 6) % 7, month = n => new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate()));
  const to = { ArrowLeft: () => addDays(d, -1), ArrowRight: () => addDays(d, 1), ArrowUp: () => addDays(d, -7), ArrowDown: () => addDays(d, 7), Home: () => addDays(d, -week), End: () => addDays(d, 6 - week), PageUp: () => month(-1), PageDown: () => month(1) }[e.key];
  if (to) { e.preventDefault(); cal.day = within(to()); drawCal(true); placeCal(); }
});
$('#cal').addEventListener('focusout', e => { if (cal && e.relatedTarget && !e.relatedTarget.closest('#cal, [data-date]')) closeCal(); });
document.addEventListener('pointerdown', e => { if (cal && !e.target.closest('#cal, [data-date]')) closeCal(); });

/* ── Dropdowns ── one floating list, filled for the button that opens it */
const picker = (id, text, lead, label, on) => `<button class="control ${on ? 'on' : ''}" id="${id}" data-menu="${id}" aria-haspopup="listbox" aria-expanded="false" aria-label="${label}: ${text}">${lead ? icon(lead) : ''}<span>${text}</span>${icon('caret-down')}</button>`;
const SORTS = { views: 'Most viewed', eng: 'Best engagement', recent: 'Most recent' };
const MENUS = {
  account: { label: 'Account', items: () => [['Settings', icon('gear-six') + 'Settings'], ['Log out', icon('sign-out') + 'Log out', 'danger']], pick: k => { toast(`${k} is not part of this prototype`); } },
  factory: { label: 'Factory', now: () => S.factory, items: () => Object.entries(FACTORIES).map(([k, f]) => [k, mark(f) + named(f)]), pick: k => ({ factory: k, pillars: [], find: '', pop: false, preset: S.preset === 'custom' ? '30' : S.preset }) },
  platform: { label: 'Platform', now: () => S.platform, items: () => [['all', icon('stack-simple') + '<span>All platforms</span>'], ...Object.entries(PLAT).map(([k, n]) => [k, icon(k + '-logo-fill') + `<span>${n}</span>`])], pick: k => ({ platform: k }) },
  sort: { label: 'Sort clips', now: () => S.sort, items: () => Object.entries(SORTS).map(([k, n]) => [k, `<span>${n}</span>`]), pick: k => ({ sort: k }) },
};
let opener = null;
function placeMenu() {
  const m = $('#menu'), b = opener.getBoundingClientRect();
  m.style.minWidth = Math.max(b.width, 184) + 'px';
  const w = m.offsetWidth, h = m.offsetHeight, below = innerHeight - b.bottom - 8 >= h || b.top < h + 8;
  m.style.left = Math.max(8, Math.min(innerWidth - w - 8, b.left)) + 'px';
  m.style.top = (below ? b.bottom + 6 : b.top - h - 6) + 'px';
}
function openMenu(b) {
  const M = MENUS[b.dataset.menu], m = $('#menu');
  closeMenu(); opener = b;
  m.setAttribute('aria-label', M.label);
  m.setAttribute('role', M.now ? 'listbox' : 'menu'); // without a current value it is a list of actions
  m.innerHTML = M.items().map(([k, html, cls = '']) => M.now ? `<li role="option" tabindex="-1" data-pick="${k}" aria-selected="${k === M.now()}">${html}${icon('check')}</li>` : `<li role="menuitem" tabindex="-1" class="${cls}" data-pick="${k}">${html}</li>`).join('');
  b.setAttribute('aria-expanded', 'true'); m.showPopover(); placeMenu();
  ($('[aria-selected="true"]', m) || $('li', m)).focus({ preventScroll: true });
}
function closeMenu(back) {
  if (!opener) return;
  const b = opener; opener = null;
  if (!over()) unhint(); // its pill stayed for the menu
  b.setAttribute('aria-expanded', 'false'); $('#menu').hidePopover();
  if (back) b.focus({ preventScroll: true });
}
function pickItem(li) { const id = opener.id, patch = MENUS[opener.dataset.menu].pick(li.dataset.pick); closeMenu(); if (patch) { unhint(); set(patch); } $('#' + id).focus({ preventScroll: true }); }

/* ── Small parts ── */
/* A clip's pillars on one line: as many as fit, then "+2" with the rest in a hint. The filtered pillar comes first. */
function tags(list) {
  const all = [...list].sort((a, b) => S.pillars.includes(b) - S.pillars.includes(a));
  return `<div class="tags" data-fit>${all.map(p => `<span class="tag">${esc(p)}</span>`).join('')}<button class="tag more" data-tags="" hidden></button></div>`;
}
function fitTags() {
  const lines = $$('[data-fit]', $('#view')).map(box => ({ box, pills: $$('span.tag', box), more: box.lastElementChild }));
  lines.forEach(l => { l.pills.forEach(t => t.hidden = false); l.more.hidden = true; });
  lines.forEach(l => { l.room = l.box.clientWidth; l.wide = l.pills.map(t => t.scrollWidth + 4); });
  for (const { box, pills, more, room, wide } of lines) {
    if (!room) continue;
    let fits = pills.length;
    while (fits > 1 && sum(wide.slice(0, fits), w => w) - 4 + (fits < pills.length ? 38 : 0) > room) fits--;
    const rest = pills.slice(fits).map(t => { t.hidden = true; return t.textContent; });
    if (!rest.length) continue;
    more.hidden = false; more.textContent = '+' + rest.length; more.dataset.tags = rest.join('|');
    more.setAttribute('aria-label', `${rest.length} more: ${rest.join(', ')}`);
  }
}
const why = (term, text) => `<button class="why" data-note="${text}" aria-label="What is ${term}?">${icon('info')}</button>`;
const CPM_NOTE = 'Spent / views x 1,000, for these dates and the whole factory. Views that are not charged bring it down.';
/* A way out of an empty screen: drop the filters or, with none set, look at all dates. */
const wayOut = () => filtered() || !['30', 'all'].includes(S.preset) ? '<button class="btn secondary" data-reset>Reset filters</button>' : S.preset === '30' ? '<button class="btn secondary" data-preset="all">Show since launch</button>' : '';
const empty = (title, text, i = 'film-slate') => `<div class="empty">${icon(i)}<b>${title}</b><span>${text}</span>${wayOut()}</div>`;
function delta(now, before, neutral) {
  if (!before) return '';
  const v = (now - before) / before, flat = Math.abs(v) < .005;
  return `<span class="delta ${neutral || flat ? '' : v > 0 ? 'up' : 'down'}" title="Compared with the period before">${neutral || flat ? '' : icon('arrow-down')}${v > 0 ? '+' : ''}${(v * 100).toLocaleString(L, { maximumFractionDigits: Math.abs(v) >= 1 ? 0 : 1 })}%</span>`;
}
/* A rate changes in points: 7.4% to 7.3% is -0.1 pts. Up to 0.1 is noise, so it stays grey. */
function points(now, before) {
  const v = Math.round((now - before) * 1000) / 10 || 0; // never "-0"
  return `<span class="delta ${Math.abs(v) <= .1 ? '' : v > 0 ? 'up' : 'down'}" title="Compared with the period before">${Math.abs(v) <= .1 ? '' : icon('arrow-down')}${v > 0 ? '+' : ''}${v.toLocaleString(L)} pts</span>`;
}
const stat = (i, label, value, change, note, days, today) => {
  const hint=note.replace(/<button.*?<\/button>/g,'')+(i==='heart'?'. Likes, comments and shares divided by views.':i==='wallet'&&note.includes('CPM')?'. '+CPM_NOTE:'');
  return `<div class="stat"><span class="stat-label">${icon(i)}${label}</span><button type="button" class="quiet-label" data-note="${esc(hint)}" aria-label="${esc(label)} details">${icon(i)}${label}</button><div class="stat-value"><b>${value}</b>${change}</div><span class="stat-note">${note}</span>${miniChart(days,i,today)}</div>`;
};
const engRate=c=>c.views?engagement(c)/c.views:0;

/* Reconstruct a sample for a historical scope without applying it to today's filters. */
function viewExport(index){
  const D=factory(S.factory),item=historyList(D)[index];
  if(!item||$('.export-peek'))return;
  closeNote();closeMenu();
  const {a,b,type,made,time,pillars,platform}=item;
  const clips=matching(D,pillars,platform);
  const scope=totals(D,clips,a,b);
  const up=clips.filter(c=>c.at>=a&&c.at<=b);
  const daily=[];
  for(let d=a;d<=b&&daily.length<5;d++){
    const active=clips.filter(c=>c.daily[d-c.at]?.[0]).sort((x,y)=>y.daily[d-y.at][0]-x.daily[d-x.at][0]);
    for(const c of active.slice(0,5-daily.length))daily.push([c,D.date(d),c.daily[d-c.at][0]]);
  }
  const dialog=document.createElement('dialog');
  dialog.className='cv-drawer export-peek';dialog.setAttribute('aria-labelledby','peekTitle');
  dialog.innerHTML=`<header><h2 id="peekTitle">Export preview</h2><div class="cv-tools"><button aria-label="Close preview" data-close-export autofocus>${icon('x')}</button></div></header>
   <div class="cv-body"><span class="cv-source">${icon('file-text')}${type} · ${full(fromIso(made))} · ${time} Paris time</span>
   <h2>${span(D.date(a),D.date(b))}</h2><p>${esc(D.F.name)}</p><p>${platform==='all'?'All platforms':PLAT[platform]} · ${pillars.length?esc(pillars.join(' + ')):'All pillars'}</p>
   <div class="cv-numbers">${[['eye','Period views',short(scope.views)],['play-circle','Clips posted',int(up.length)]].map(([i,k,v])=>`<div><span>${icon(i)}${k}</span><b>${v}</b></div>`).join('')}</div>
   <div class="seg" role="group" aria-label="Sample sheet"><button data-peek-tab="view">By view date</button><button data-peek-tab="upload">By upload date</button></div>
   <div class="peek-sample" aria-live="polite"></div>
   <p class="peek-file">${esc(fileName(D,a,b,item))}</p>
   <button class="btn primary" data-download-old>${icon('download-simple')}Download Excel</button>
   <p class="cv-hint" role="status">Recreated from sample data. Downloads are simulated.</p></div>`;
  function show(key){
    const upload=key==='upload',rows=upload?up.slice(0,5).map(c=>[c,c.posted,c.views]):daily;
    $$('[data-peek-tab]',dialog).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.peekTab===key)));
    $('.peek-sample',dialog).innerHTML=rows.length?`<p>First ${rows.length} ${rows.length===1?'row':'rows'} · ${upload?'Lifetime views to date':'Views on each day'}</p>
     <table><thead><tr><th scope="col">${upload?'Posted':'View date'}</th><th scope="col">Clip</th><th scope="col" class="r">Views</th></tr></thead>
     <tbody>${rows.map(([c,d,v])=>`<tr><td>${day(d)}</td><td><b title="${esc(c.caption)}">${esc(c.caption)}</b><small>@${esc(c.who)}</small></td><td class="r">${int(v)}</td></tr>`).join('')}</tbody></table>`:'<p>No records on this sheet.</p>';
  }
  dialog.onclick=e=>{
    const button=e.target.closest('[data-peek-tab]');
    if(button)show(button.dataset.peekTab);
    if(e.target.closest('[data-close-export]')||(e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left))dialog.close();
    if(e.target.closest('[data-download-old]'))$('.cv-hint',dialog).textContent='Prototype only · No file was downloaded.';
  };
  document.body.append(dialog);show('view');
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}

let clipLayout='grid', clipResults=[];
try{if(localStorage.getItem('klippin-clip-view')==='list')clipLayout='list'}catch{}
const clipRate=c=>c.views?pct(engagement(c)/c.views):'—';
const clipPic=c=>`<img src="img/clip-${c.image}.jpg" alt="" loading="lazy">`;
/* A clip card holds what the client's own mockup had: place in the list, platform, views, engagement, caption, account and pillars, plus the date.
   Figures stand on the picture, words under it. Quick view has the exact counts and the link to the post. */
function clipEntry(c,i){
  const figure=(symbol,label,val,tag)=>`<${tag} title="${label}">${icon(symbol)}<span class="sr">${label} </span>${val}</${tag}>`;
  return `<article class="clip cv-card ${i<3&&S.sort!=='recent'?'cv-top':''}" data-row-clip="${i}">
    <button class="clip-link" data-quick="${i}" aria-haspopup="dialog" aria-label="Quick view · ${esc(c.caption)} by @${esc(c.who)} · ${PLAT[c.platform]} · ${full(c.posted)} · ${int(c.views)} lifetime views · ${clipRate(c)} engagement">
      <span class="clip-pic">${clipPic(c)}<span class="clip-rank" title="Position by ${SORTS[S.sort].toLowerCase()}">#${int(i+1)}</span>
      <span class="clip-on" title="${PLAT[c.platform]}">${icon(c.platform+'-logo-fill')}</span>
      <span class="clip-figures">${figure('eye','Lifetime views: '+int(c.views),short(c.views),'b')}${figure('heart','Engagement rate',clipRate(c),'span')}</span></span>
      <span class="clip-text"><span title="${esc(c.caption)}">${esc(c.caption)}</span><span class="by"><span>@${esc(c.who)}</span><time datetime="${iso(c.posted)}" title="Posted ${full(c.posted)}">${day(c.posted)}</time></span></span>
    </button>${tags(c.pillars)}
  </article>`;
}
function clipCollection(list){
  if(clipLayout==='grid')return `<div class="clips">${list.slice(0,S.shown).map(clipEntry).join('')}</div>`;
  return clipTable(list.slice(0,S.shown).map(c=>[c,c.views,engRate(c)]),`Clips by ${SORTS[S.sort].toLowerCase()}`,true);
}
/* One clip list for Clips and the dashboard's top 10, with everything the card shows. The top 10 leaves the pillars out: they have their own card beside it. */
function clipTable(rows,label,onClips){
  const column=(key,name)=>{
    const on=onClips&&key===S.sort;
    return `<th class="r cl-${key}" scope="col" ${on?'aria-sort="descending"':''}>${onClips?`<button data-clip-sort="${key}" title="${SORTS[key]}">${name}${on?icon('arrow-down'):''}</button>`:name}</th>`;
  };
  return `<table class="clip-list ${onClips?'has-pillars':''}" aria-label="${label}"><thead><tr><th class="cl-rank" scope="col"><span class="sr">Place</span></th><th class="cl-what" scope="col">Clip</th>${onClips?'<th class="cl-pillars" scope="col">Pillars</th>':''}${column('recent','Posted')}${column('eng','Engagement')}${column('views','Views')}</tr></thead><tbody>${rows.map(([c,views,eng],i)=>`<tr data-row-clip="${i}">
    <td class="cl-rank">${i+1}</td>
    <td class="cl-what"><button class="cl-clip" data-quick="${i}" aria-haspopup="dialog" aria-label="Quick view · ${esc(c.caption)} by @${esc(c.who)} · ${PLAT[c.platform]}">${clipPic(c)}<span><b title="${esc(c.caption)}">${esc(c.caption)}</b><small><span title="${PLAT[c.platform]}">${icon(c.platform+'-logo-fill')}</span><span class="cl-who">@${esc(c.who)}</span><time datetime="${iso(c.posted)}">${day(c.posted)}</time></small></span></button></td>
    ${onClips?`<td class="cl-pillars">${tags(c.pillars)}</td>`:''}
    <td class="r cl-recent">${day(c.posted)}</td><td class="r cl-eng">${icon('heart')}${views?pct(eng):'—'}</td>
    <td class="r cl-views" title="${int(views)} views"><b>${short(views)}</b></td></tr>`).join('')}</tbody></table>`;
}
const clipToggle=()=>`<div class="seg cv-toggle" role="group" aria-label="Clip layout">${['grid','list'].map(k=>`<button type="button" aria-pressed="${k===clipLayout}" data-layout-clips="${k}" id="clips-${k}" title="${k==='grid'?'Grid view':'List view'}" aria-label="${k==='grid'?'Grid view':'List view'}">${icon(k==='grid'?'squares-four':'list')}</button>`).join('')}</div>`;
function chooseClipLayout(mode){
  clipLayout=mode;
  try{localStorage.setItem('klippin-clip-view',mode)}catch{}
  $$('.cv-toggle button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.layoutClips===mode)));
  if(clipResults.length){$('#found').firstElementChild.outerHTML=clipCollection(clipResults);fitTags();}
}
function clipHistory(c){
  const values=c.daily.map(d=>d[0]),end=values.length-1,high=Math.max(1,...values);
  const points=values.map((v,i)=>[end?i*400/end:200,98-v/high*86]);
  const path=points.map(p=>p.join(',')).join(' ');
  return `<section class="cv-history"><div><h3>Daily views</h3><output id="cvRead" for="cvRange"></output></div>
    <div class="cv-plot">
      <svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="cvArea" x2="0" y2="1"><stop stop-color="var(--color-data-start)" stop-opacity=".48"/><stop offset="1" stop-color="var(--color-data-start)" stop-opacity=".03"/></linearGradient>
        <linearGradient id="cvStroke"><stop stop-color="var(--color-data-mid)"/><stop offset="1" stop-color="var(--color-data-end)"/></linearGradient></defs>
        <path d="M0 12H400 M0 55H400 M0 98H400" stroke="var(--color-border-default)" stroke-dasharray="4 4"/>
        ${end?`<polygon points="0,98 ${path} 400,98" fill="url(#cvArea)"/><polyline points="${path}" stroke="url(#cvStroke)" fill="none" stroke-width="2.3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`:`<rect x="179" y="${points[0][1]}" width="42" height="${98-points[0][1]}" rx="4" fill="var(--color-data-mid)"/>`}
      </svg><i aria-hidden="true"></i>
      <input id="cvRange" type="range" min="0" max="${end}" value="${end}" aria-label="Inspect daily views" ${end?'':'disabled'}>
    </div>
    <div class="cv-axis"><span>${day(c.posted)}</span><span>${end?day(addDays(c.posted,end)):''}</span></div></section>`;
}
function quickClip(start){
  if(!clipResults[start]||$('.cv-drawer'))return;
  closeNote();closeMenu();
  const dialog=document.createElement('dialog');
  dialog.className='cv-drawer';dialog.setAttribute('aria-labelledby','cvCaption');
  dialog.innerHTML=`<header><div><h2>Quick view</h2><span class="cv-step"></span></div><div class="cv-tools">
    <button aria-label="Previous clip" data-step="-1">${icon('caret-left')}</button>
    <button aria-label="Next clip" data-step="1">${icon('caret-right')}</button>
    <button aria-label="Close quick view" data-close autofocus>${icon('x')}</button></div></header>
    <div class="cv-body"></div>`;
  document.body.append(dialog);
  const body=$('.cv-body',dialog);
  let index=start;
  function show(i){
    const c=clipResults[i];if(!c)return;
    index=i;
    $('.cv-step',dialog).textContent=int(i+1)+' of '+int(clipResults.length);
    $$('[data-step]',dialog).forEach(b=>{b.disabled=!clipResults[i+Number(b.dataset.step)]});
    const metric=(symbol,label,val)=>`<div><span>${icon(symbol)}${label}</span><b>${val}</b></div>`;
    body.innerHTML=`<div class="cv-post">${clipPic(c)}<div>
      <span class="cv-source">${icon(c.platform+'-logo-fill')}${PLAT[c.platform]}</span>
      <h2 id="cvCaption">${esc(c.caption)}</h2>
      <p>@${esc(c.who)} · ${full(c.posted)}</p>
      <div class="tags">${c.pillars.map(p=>`<span class="tag">${esc(p)}</span>`).join('')}</div></div></div>
      <div class="cv-numbers">${metric('eye','Lifetime views',int(c.views))}${metric('heart','Engagement',clipRate(c))}</div>
      <div class="cv-counts">${metric('thumbs-up','Likes',int(c.likes))}${metric('chat-circle','Comments',int(c.comments))}${metric('share-fat','Shares',int(c.shares))}</div>
      ${clipHistory(c)}
      <button class="btn primary" data-source>Open on ${PLAT[c.platform]} ${icon('arrow-square-out')}</button>
      <p class="cv-hint" role="status">Sample image · Platform link simulated</p>`;
    const input=$('#cvRange',dialog), days=c.daily, max=Math.max(1,...days.map(r=>r[0]));
    input.oninput=()=>{
      const k=+input.value,v=days[k][0],date=addDays(c.posted,k);
      const label=day(date)+(+date===+TODAY?' so far':'')+' · '+int(v);
      $('#cvRead',dialog).textContent=label;input.setAttribute('aria-valuetext',label+' views');
      const pin=$('.cv-plot i',dialog);
      pin.style.left=(days.length>1?k/(days.length-1)*100:50)+'%';
      pin.style.top=(98-v/max*86)+'%';
    };
    input.onpointermove=e=>{
      if(e.pointerType!=='mouse'||e.buttons||input.disabled)return;
      const bounds=input.getBoundingClientRect();
      input.value=Math.round((e.clientX-bounds.left)/bounds.width*(days.length-1));
      input.oninput();
    };
    input.oninput();body.scrollTop=0;
  }
  dialog.addEventListener('click',e=>{
    if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientY<b.top||e.clientX>b.right||e.clientY>b.bottom)dialog.close();return;}
    const next=e.target.closest('[data-step]');
    if(next)show(index+Number(next.dataset.step));
    if(e.target.closest('[data-close]'))dialog.close();
    if(e.target.closest('[data-source]'))$('.cv-hint',body).textContent='Prototype · The original post would open on '+PLAT[clipResults[index].platform]+'.';
  });
  dialog.addEventListener('keydown',e=>{
    if(e.target.id==='cvRange')return;
    if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();show(index+(e.key==='ArrowRight'?1:-1));}
  });
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  show(start);dialog.showModal();
}

/* ── Dashboard ── */
let chartData = null;
function dashboard(D) {
  const r = range(D), clips = matching(D), T = totals(D, clips, r.a, r.b);
  const prev = before(r), P = prev && totals(D, clips, prev.a, prev.b);
  if (!T.views && !T.clips) { chartData = null; return `<section class="panel">${empty('No clips match these filters', 'Try a longer date range or fewer pillars.')}</section>`; }
  const all = filtered() ? totals(D, D.clips, r.a, r.b) : T;
  const eng = T.views ? T.engagement / T.views : 0, engP = P && P.views ? P.engagement / P.views : 0;
  const byPlat = Object.fromEntries(Object.keys(PLAT).map(p => [p, 0])), byPillar = {};
  // Compare platforms for the same dates and pillars, even when one is selected.
  const across = S.platform==='all' ? clips : matching(D, S.pillars, 'all');
  const scope = across===clips ? T : S.pillars.length ? totals(D, across, r.a, r.b) : all;
  const postedBy = Object.fromEntries(Object.keys(PLAT).map(p=>[p,0]));
  for (const c of across) if(c.at>=r.a && c.at<=r.b) postedBy[c.platform]++;
  scope.perClip.forEach((v,c)=>byPlat[c.platform]+=v);
  T.perClip.forEach((v, c) => c.pillars.forEach(p => byPillar[p] = (byPillar[p] || 0) + v));
  const pillars = Object.entries(byPillar).sort((x, y) => y[1] - x[1]);
  const top = [...T.perClip].sort((x, y) => y[1] - x[1]).slice(0, 10);
  const engOf = c => { let e = 0; for (let k = Math.max(0, r.a - c.at); k <= Math.min(c.daily.length - 1, r.b - c.at); k++) e += c.daily[k][1] + c.daily[k][2] + c.daily[k][3]; return e; };
  chartData = { D, days: T.days };
  /* Spend belongs to the factory and the day, never to a clip, so pillar and platform filters leave it alone. */
  const effective = all.views ? all.cents / 100 / all.views * 1000 : 0;
  /* Spending stops when a deal ends with none after it. Say so where people see it stop, not only on Billing. */
  const lastDeal = D.deals.filter(d => d.state === 'ended').pop(), stopped = r.b === D.days - 1 && lastDeal && !D.deals.some(d => d.state === 'ongoing') ? `o active deal since ${day(addDays(lastDeal.e, 1))}` : '';
  const spentNote = filtered() ? 'Whole factory, not split by filter' : all.cents ? `CPM ${cpm(effective)}${why('effective CPM', CPM_NOTE)}${stopped && ` · N${stopped}`}` : stopped ? `N${stopped}, not charged` : D.deals.some(d => d.s <= D.date(r.b) && d.e >= D.date(r.a)) ? 'Past the last paid tier, not charged' : 'No active deal, not charged';
  const platformRows = Object.entries(byPlat).map(([p,v])=>{
    const selected = S.platform===p, share=scope.views?v/scope.views:0;
    const label=selected?'Show all platforms':'Show only '+PLAT[p];
    const more=`${int(postedBy[p])} ${postedBy[p]===1?'clip':'clips'} posted · ${scope.views?pct(share):'0%'} of views`;
    return `<button type="button" class="plat" data-plat="${p}" aria-pressed="${selected}" title="${more}&#10;${label}" aria-label="${PLAT[p]}, ${short(v)} views, ${more}">
      ${icon(p+'-logo-fill')}<span>${PLAT[p]}</span><span class="track"><span style="width:${share*100}%"></span></span><b>${short(v)}</b>
    </button>`;
  }).join('');
  const stats = `<section class="stats" aria-label="Totals for the period">
      ${stat('eye', 'Views', short(T.views), delta(T.views, P && P.views), `${short(T.views / r.n)} per day`, T.days, r.b === D.days-1)}
      ${stat('wallet', S.preset==='all'?'Total spend':`${r.n}-day spend`, eur(all.cents), delta(all.cents, P && P.cents, true), spentNote, all.days, r.b === D.days-1)}
      ${stat('play-circle', 'Clips posted', int(T.clips), delta(T.clips, P && P.clips), `${int(T.clips / r.n)} per day`, T.days, r.b === D.days-1)}
      ${stat('heart', 'Engagement', pct(eng), P && P.views ? points(eng, engP) : '', `Interactions / views${why('engagement','Likes, comments and shares divided by views for the selected dates.')}`, T.days, r.b === D.days-1)}
    </section>`;
  const chart = `<div class="panel-head chart-heading"><h2>Views and clips</h2>
      <div class="series-legend" role="group" aria-label="Focus on a series">
        <button data-series="views" type="button" aria-label="Views, left axis" aria-controls="chart">
          <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true"><path d="M1 8H21" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="11" cy="8" r="3.5" fill="currentColor"/></svg>
          <span>Views</span>
        </button>
        <button data-series="clips" type="button" aria-label="Clips posted, right axis" aria-controls="chart">
          <svg class="bar-key" width="18" height="16" viewBox="0 0 18 16" fill="currentColor" aria-hidden="true"><rect y="7" width="4" height="8" rx="1"/><rect x="7" y="1" width="4" height="14" rx="1"/><rect x="14" y="4" width="4" height="11" rx="1"/></svg>
          <svg class="line-key" width="22" height="16" viewBox="0 0 22 16" aria-hidden="true"><path d="M1 8H21" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="11" cy="8" r="3.5" fill="currentColor"/></svg>
          <span>Clips posted</span>
        </button>
      </div>
        <div class="seg" role="group" aria-label="Chart mode">${[['day', 'Per day'], ['total', 'Cumulative']].map(([k, n]) => `<button data-mode="${k}" aria-pressed="${S.mode === k}">${n}</button>`).join('')}</div></div>
        <div class="chart" id="chart" tabindex="0" role="img" aria-label="Views and clips posted per day, ${esc(span(D.date(r.a), D.date(r.b)))}. ${short(T.views)} views and ${int(T.clips)} clips in total. Use the left and right arrow keys to read each day."></div>`;
  /* The side column takes the height of its neighbour, and the pillar list scrolls inside it. */
  const side = `<div class="side-box"><div class="side">
        <section class="panel platform-breakdown"><div class="panel-head"><h2>Platforms</h2><span class="small muted">Views${why('platform share','The bar is the platform’s share of all views in these dates. Select a platform to filter the dashboard. Select it again to clear.')}</span></div><div class="plats">${platformRows}</div></section>
        <section class="panel grow"><div class="panel-head"><h2>Pillars <span class="count">${pillars.length}</span></h2><span class="small muted">Views${why('pillar views','A clip can be in several pillars, so these add up to more than the total. Select a pillar to filter the dashboard.')}</span></div><div class="pillars" role="group" aria-label="Views by pillar">${pillars.map(([p, v]) => `<button class="pillar" data-row="${esc(p)}" aria-pressed="${S.pillars.includes(p)}" title="${S.pillars.includes(p) ? `Stop filtering by ${esc(p)}` : `Show only clips with ${esc(p)}`}"><span>${esc(p)}</span><span class="track"><span style="width:${v / pillars[0][1] * 100}%"></span></span><b>${short(v)}</b></button>`).join('')}</div></section>
      </div></div>`;
  clipResults = top.map(([c]) => c); // quick view steps through these
  const head = `<div class="panel-head"><h2>Top 10 clips ${why('the top 10','Most views in this period, whenever the clips were posted.')}</h2></div>`;
  const allClips = T.clips ? `<a class="see-all" href="#clips">See all ${int(T.clips)} clips posted in this period${icon('arrow-right')}</a>` : '';
  const table = `<section class="panel top">${head}${clipTable(top.map(([c, v]) => [c, v, v ? engOf(c) / v : 0]), 'Top 10 clips by views')}${allClips}</section>`;
  heard = `${short(T.views)} views and ${int(T.clips)} clips posted, ${span(D.date(r.a), D.date(r.b))}`;
  return `<section class="panel hero">${stats}<div class="plot-panel">${chart}</div></section><div class="split">${side}${table}</div>`;
}

/* Two plots on one time axis: views, then clips posted. Each keeps its own scale. */
const nice = v => { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)), n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 3 ? 3 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 6 ? 6 : n <= 8 ? 8 : 10) * p; };
/* Smooth line that never rises above or dips below its points (monotone cubic). */
function curve(q) {
  const n = q.length; if (n < 3) return q.map((a, i) => (i ? 'L' : 'M') + a.map(v => v.toFixed(1)).join(' ')).join('');
  const s = q.slice(1).map((a, i) => (a[1] - q[i][1]) / (a[0] - q[i][0]));
  const m = q.map((_, i) => i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : 2 / (1 / s[i - 1] + 1 / s[i]));
  return q.slice(1).reduce((d, a, i) => { const b = q[i], h = (a[0] - b[0]) / 3; return d + `C${(b[0] + h).toFixed(1)} ${(b[1] + m[i] * h).toFixed(1)} ${(a[0] - h).toFixed(1)} ${(a[1] - m[i + 1] * h).toFixed(1)} ${a[0].toFixed(1)} ${a[1].toFixed(1)}`; }, `M${q[0][0].toFixed(1)} ${q[0][1].toFixed(1)}`);
}
/* The glowing point of the landing's budget chart. */
const dot = (x, y) => `<g class="dot" transform="translate(${x} ${y})"><circle r="26" fill="url(#dot-glow)"/><circle class="core" r="5"/></g>`;
let hover = -1;
/* A short legend doubles as the heading. Keep both scales fixed when isolating a series. */
let soloKey='';
function seriesLegend(box,kind){
  const host=box.previousElementSibling, dual=kind==='bars'||kind==='lines';
  const legend=host.querySelector('.series-legend');
  host.classList.toggle('has-keys',dual);
  if(!dual){delete box.dataset.solo;return;}
  box.dataset.solo=soloKey;
  for(const button of legend.querySelectorAll('button')){
    const name=button.dataset.series,visible=!soloKey||soloKey===name;
    const hint=soloKey===name?'Show both series':'Show only '+name;
    button.setAttribute('aria-pressed',String(soloKey===name));
    button.dataset.visible=String(visible);
    button.setAttribute('title',hint);
    button.onclick=()=>{
      soloKey=soloKey===name?'':name;
      drawChart();
      say(soloKey?'Showing only '+soloKey:'Showing views and clips',0);
    };
  }
}
/* Select a round interval independently for counts on each side.
   Small filtered sets always have whole-number tick labels. */
function countInterval(peak,steps,margin){
  const target=Math.max(1,peak*margin/steps);
  const base=10**Math.floor(Math.log10(target));
  const scale=[1,1.25,1.5,2,2.5,3,4,5,6,7.5,8,10].map(v=>v*base);
  return scale.find(v=>Number.isInteger(v)&&v>=target-1e-8);
}
function seriesTick(value){
  if(value>=1e6)return (value/1e6).toLocaleString(L,{maximumFractionDigits:3})+'M';
  if(value>=1e4)return (value/1e3).toLocaleString(L,{maximumFractionDigits:2})+'K';
  return int(value);
}
function dateTicks(pts,D,x,W,H,liveDay,fresh){
  const last=pts.length-1, labels=[];
  const bottom=H-7;
  const item=i=>{
    const today=liveDay&&i===last;
    const text=today?(fresh?'Today so far':'Today to '+UPDATED):day(D.date(pts[i].i));
    const half=text.length*3.65+3,cx=Math.min(W-half,Math.max(half,x(i)));
    return {i,cx,half,text,today};
  };
  if(!last)labels.push(item(0));
  else{
    const start=item(0),end=item(last),pixels=x(1)-x(0);
    const stride=[1,2,3,4,5,7,10,14,21,28,35,42,56,84].find(d=>d*pixels>=(W<475?70:96))||Math.ceil(96/pixels);
    labels.push(start);
    for(let i=stride;i<last;i+=stride){
      const next=item(i),prev=labels.at(-1);
      if(end.cx-next.cx<Math.max(stride*pixels*.65,end.half+next.half+10))break;
      if(next.cx-prev.cx>prev.half+next.half+10)labels.push(next);
    }
    labels.push(end);
  }
  return labels.map(({i,cx,half,text,today})=>`<text data-date="${i}" data-half="${half}" x="${cx}" y="${bottom}" text-anchor="middle" class="date-tick ${today?'today':''}">${text}</text>`).join('');
}
function axisReadouts(box,W,top,bottom){
  const svg=$('svg',box);
  const tag=(className)=>{
    const node=document.createElement('span');
    node.className='reading '+className;node.hidden=true;node.setAttribute('aria-hidden','true');
    box.append(node);
    return node;
  };
  const views=tag('read-views'),clips=tag('read-clips'),date=tag('read-date');
  const ticks=Array.from(svg.querySelectorAll('.date-tick,.view-scale,.clip-scale'));
  const timeTicks=ticks.filter(t=>t.classList.contains('date-tick'));
  const sides=['view-scale','clip-scale'].map(c=>ticks.filter(t=>t.classList.contains(c)));
  const place=(node,text,cy,index,cx)=>{
    node.textContent=text;node.hidden=false;
    const edge=index?W-cx:cx;
    const baseline=cy-(edge<node.offsetWidth+6?19:0);
    node.style.top=baseline+'px';
    for(const t of sides[index])t.classList.toggle('obscured',Math.abs(Number(t.getAttribute('y'))-4-baseline)<20);
  };
  const update=(cx,cyA,cyB,p,when,total)=>{
    if(soloKey!=='clips')place(views,int(p.views),cyA,0,cx);
    if(soloKey!=='views')place(clips,int(p.clips),cyB,1,cx);
    date.textContent=(total?'Through ':'')+when;date.hidden=false;
    const half=date.offsetWidth/2,at=Math.max(half,Math.min(W-half,cx));
    date.style.left=at+'px';
    for(const t of timeTicks)t.classList.toggle('obscured',Math.abs(Number(t.getAttribute('x'))-at)<half+Number(t.dataset.half)+6);
  };
  const hide=()=>{views.hidden=clips.hidden=date.hidden=true;for(const t of ticks)t.classList.remove('obscured');};
  return {update,hide};
}


/* One date axis. Counts use separate labelled scales, pace uses one percent scale. */
function drawPair(box,D,pts,kind){
  const n=pts.length, W=box.clientWidth,H=box.clientHeight;
  const pace=kind==='pace',lines=kind==='lines',total=S.mode==='total';
  const narrow=W<475, left=narrow?41:64,right=pace?12:(narrow?37:49);
  const w=W-left-right,slot=w/n,top=pace?(narrow?57:55):35,bottom=H-35,h=bottom-top;
  if(w<30||h<50)return;
  const liveDay=pts[n-1].i===D.days-1,cut=liveDay&&n>1;
  const x=i=>left+slot*(i+.5);
  const raw=k=>pts.map(p=>p[k]),maxOf=vs=>Math.max(0,...vs);
  const views=raw('views'),clips=raw('clips');
  const factor=v=>total?v[n-1]:sum(v,d=>d)/n;
  const scaled=v=>{
    if(!pace)return v;
    const base=factor(v);
    return v.map(d=>base?(d/base-(total?0:1))*100:null);
  };
  const a=scaled(views),b=scaled(clips);
  const steps=4;
  const axisTop=(v,headroom=1)=>steps*countInterval(maxOf(v),steps,headroom);
  const extent=Math.max(10,nice(Math.max(...a.map(Math.abs),...b.map(Math.abs))/2)*2);
  const lo=pace&&!total?-extent:0;
  const aTop=pace?(total?100:extent):axisTop(a);
  const bTop=pace?aTop:axisTop(b,lines||total?1:1.35);
  const y=(v,m)=>bottom-h*(v-lo)/(m-lo),baseY=y(0,aTop);
  const xa=a.map((v,i)=>[x(i),y(v,aTop)]),xb=b.map((v,i)=>[x(i),y(v,bTop)]);
  const tick=v=>pace?(v>=.5&&!total?'+':'')+int(Math.round(v)||0)+'%':seriesTick(v);
  const clipColor='var(--color-series-clips)';
  const leftName=pace?(total?'Share of period total':'vs daily average'):'Views';
  const rightName='Clips posted';
  const tag=(tx,cy,label,anchor='start',cls='')=>`<text x="${tx}" y="${cy}" text-anchor="${anchor}" class="${cls}">${label}</text>`;
  const key=(pos,isLine,color,label)=>`<g transform="translate(${pos} 10)">
    ${isLine?`<path d="M1 0H18" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/><circle cx="9.5" r="3" fill="${color}"/>`:`<rect x="1" y="-1" width="4" height="7" rx="1" fill="${color}"/><rect x="7" y="-6" width="4" height="12" rx="1" fill="${color}"/><rect x="13" y="-3" width="4" height="9" rx="1" fill="${color}"/>`}
    ${tag(25,4,label,'start','joint-key')}</g>`;
  const header=!pace?'':key(0,true,'var(--color-series-views)','Views')+key(W-(narrow?96:105),lines,clipColor,rightName)
    +(pace?tag(W/2,narrow?37:14,leftName,'middle','relative-caption'):'');
  const grids=Array.from({length:steps+1},(_,i)=>{
    const f=i/steps,Y=bottom-h*f,va=lo+f*(aTop-lo),vb=f*bTop;
    return `<line x1="${left}" y1="${Y}" x2="${left+w}" y2="${Y}" class="${va===0?'baseline':'grid'}"/>`+
      tag(left-9,Y+4,tick(va),'end',pace?'':'view-scale')+(pace?'':tag(left+w+9,Y+4,tick(vb),'start','clip-scale'));
  }).join('');
  const dateLabels=()=>dateTicks(pts,D,x,W,H,liveDay,fresh);
  const trace=(arr,cls,fill)=>{
    const solid=cut?arr.slice(0,-1):arr, d=curve(solid),end=arr.at(-1);
    return (fill&&solid.length>1?`<path d="${d} L${solid.at(-1)[0]} ${baseY} L${solid[0][0]} ${baseY}Z" fill="url(#area)"/>`:'')+
      `<path class="${cls}" d="${d}"/>${cut?`<path class="${cls} unfinished-line" d="M${arr[n-2].join(' ')} L${end.join(' ')}"/>`:''}
      <circle class="${cls}-end ${liveDay?'open':''}" cx="${end[0]}" cy="${end[1]}" r="3.6"/>`;
  };
  const maxClip=maxOf(clips);
  const bw=Math.max(.6,Math.min(35,slot*(slot<8?.72:.58)));
  const bars=xb.map(([cx,Y],i)=>{
    if(!b[i])return '';
    const ht=Math.max(1,Math.abs(Y-baseY)),yy=Y<baseY?baseY-ht:baseY;
    return `<rect data-column="${i}" class="clip-column ${!total&&!pace&&clips[i]===maxClip?'high':''} ${liveDay&&i===n-1?'partial':''}" x="${cx-bw/2}" y="${yy}" width="${bw}" height="${ht}" rx="${Math.min(bw/2,ht/2,4)}"/>`;
  }).join('');
  const peak=vs=>vs.indexOf(maxOf(vs));
  const mark=(vs,coords,cls,fmt)=>{
    const i=peak(vs),[px,py]=coords[i],text=fmt(vs[i])+(cls==='view-mark'?' views':' clips'),width=text.length*6.9+16;
    const mx=Math.max(left+width/2,Math.min(left+w-width/2,px));
    return `<g class="peak ${cls}"><circle cx="${px}" cy="${py}" r="3.6"/>
      <rect x="${mx-width/2}" y="${py-31}" width="${width}" height="20" rx="10"/>${tag(mx,py-17,text,'middle')}</g>`;
  };
  const vi=peak(views),ci=peak(clips),labelViews=!pace&&!total&&n>1&&views[vi]>0&&!(liveDay&&vi===n-1);
  const labelClips=(!pace&&soloKey==='clips'&&!total&&n>1&&clips[ci]>0&&!(liveDay&&ci===n-1))||labelViews&&clips[ci]>0&&!(liveDay&&ci===n-1)&&Math.abs(x(ci)-x(vi))>100&&
    xa.every(([X,Y])=>Math.abs(X-x(ci))>42||Math.abs(Y-(xb[ci][1]-19))>19);
  const grad=`<defs>
    <linearGradient id="line" gradientUnits="userSpaceOnUse" x1="${left}" x2="${left+w}" y1="0" y2="0"><stop stop-color="var(--color-data-start)"/><stop offset=".5" stop-color="var(--color-data-mid)"/><stop offset="1" stop-color="var(--color-data-end)"/></linearGradient>
    <linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop stop-color="var(--color-data-start)" stop-opacity=".37"/><stop offset="1" stop-color="var(--color-data-start)" stop-opacity="0"/></linearGradient>
  </defs>`;
  const hasA=a[0]!=null,hasB=b[0]!=null;
  if(!pace&&soloKey){
    const summary=soloKey==='views'?short(sum(chartData.days,d=>d.views))+' views':int(sum(chartData.days,d=>d.clips))+' clips posted';
    box.setAttribute('aria-label',`${total?'Cumulative':'Daily'} ${soloKey}, ${span(D.date(pts[0].i),D.date(pts.at(-1).i))}. ${summary} in total. Use the left and right arrow keys to read each day.`);
  }
  box.innerHTML=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    ${grad}${header}${grids}${dateLabels()}
    <g class="clips-series">${hasB?(lines?trace(xb,'clip-line',false):bars):''}</g>
    <g class="views-series">${hasA?trace(xa,'line',!pace):''}</g>
    ${labelViews?mark(views,xa,'view-mark',short):''}${labelClips?mark(clips,xb,'clip-mark',int):''}
    <g id="cursor" visibility="hidden"><line y1="${top-8}" y2="${bottom}"/>
    ${hasB?'<circle class="pin-clips" r="4"/>':''}${hasA?'<circle class="pin-views" r="4"/>':''}</g>
    </svg><div class="tip" hidden></div>`;
  const tip=$('.tip',box),cursor=$('#cursor',box),svg=$('svg',box);
  const readings=pace?null:axisReadouts(box,W,top,bottom);
  const hide=()=>{readings?.hide();hover=-1;tip.hidden=true;cursor.setAttribute('visibility','hidden');svg.classList.remove('pick');$('.lit',box)?.classList.remove('lit')};
  const show=i=>{
    hover=Math.max(0,Math.min(n-1,i));
    const p=pts[hover],cx=x(hover),today=liveDay&&hover===n-1;
    cursor.setAttribute('visibility','visible');cursor.setAttribute('transform',`translate(${cx},0)`);
    $('.pin-views',cursor)?.setAttribute('cy',xa[hover][1]);
    $('.pin-clips',cursor)?.setAttribute('cy',xb[hover][1]);
    svg.classList.add('pick');$('.lit',box)?.classList.remove('lit');$(`[data-column="${hover}"]`,box)?.classList.add('lit');
    const extra=vs=>pace&&vs[hover]!=null?' · '+tick(vs[hover]):'';
    tip.innerHTML=`<span>${full(D.date(p.i))}${today?' · to '+UPDATED:''}</span><span><b>${int(p.views)}</b> views${extra(a)}</span><span><b>${int(p.clips)}</b> clips posted${extra(b)}</span>`;
    if(total)tip.firstElementChild.textContent='Through '+tip.firstElementChild.textContent;
    if(readings){
      if(soloKey)tip.children[soloKey==='views'?2:1].remove();
      const when=day(D.date(p.i))+(today?' · '+UPDATED:'');
      readings.update(cx,xa[hover][1],xb[hover][1],p,when,total);
      return;
    }
    tip.hidden=false;
    tip.style.left=Math.max(0,Math.min(W-tip.offsetWidth,cx>W/2?cx-tip.offsetWidth-14:cx+14))+'px';
  };
  box.onpointermove=box.onpointerdown=e=>{
    const bounds=box.getBoundingClientRect(),at=e.clientY-bounds.top;
    if(at<top-22||at>bottom+14)return hide();
    show(Math.floor((e.clientX-bounds.left-left)/slot));
  };
  box.onpointerleave=e=>{if(e.pointerType!=='touch')hide()};
  box.onblur=hide;
  box.onkeydown=e=>{
    if(e.key==='Escape')return hide();
    const move={ArrowLeft:-1,ArrowRight:1}[e.key];
    if(!move&&e.key!=='Home'&&e.key!=='End')return;
    e.preventDefault();show(e.key==='Home'?0:e.key==='End'||hover<0?n-1:hover+move);
    say($$('span',tip).map(s=>s.textContent).join(', '),150);
  };
  hide();
}


function drawChart() {
  const box = $('#chart');
  if (!box || !chartData || data !== 'ready') return;
  const { D, days } = chartData, W = box.clientWidth, H = box.clientHeight, left = 44, w = W - left;
  if (w < 50) return;
  let v = 0, c = 0;
  const pts = days.map(d => S.mode === 'total' ? { ...d, views: v += d.views, clips: c += d.clips } : d);
  const layout=document.documentElement.dataset.plot||'bars';
  seriesLegend(box,layout);
  const unit=S.mode==='total'?'Cumulative':'Daily';
  const hint=layout==='pace'?(S.mode==='total'?'Share of each period total.':'Percentage above or below each metric’s daily average.'):(layout==='stacked'?'':'Views on the left axis. Clips on the right axis.');
  box.setAttribute('aria-label',`${unit} views and clips posted, ${span(D.date(days[0].i),D.date(days.at(-1).i))}. ${short(sum(days,d=>d.views))} views and ${int(sum(days,d=>d.clips))} clips in total. ${hint} Use the left and right arrow keys to read each day.`);
  if(layout!=='stacked')return drawPair(box,D,pts,layout);
  const n = pts.length, slot = w / n, x = i => left + slot * (i + .5);
  const B = { h: Math.round(H * .2), max: nice(Math.max(...pts.map(p => p.clips), 1)) }; B.y = H - 28 - B.h;
  const A = { y: 44, h: B.y - 58 - 44, max: nice(Math.max(...pts.map(p => p.views), 1)) };
  const y = (P, val) => P.y + P.h - val / P.max * P.h;
  const grid = (P, steps) => Array.from({ length: steps + 1 }, (_, i) => { const g = P.max * i / steps; return `<line class="grid" x1="${left}" x2="${W}" y1="${y(P, g)}" y2="${y(P, g)}"/><text x="${left - 10}" y="${y(P, g) + 4}" text-anchor="end">${exact(g)}</text>`; }).join('');
  const partial = pts[n - 1].i === D.days - 1; // today is still counting
  const xy = pts.map((p, i) => [x(i), y(A, p.views)]), cut = partial && n > 1, solid = cut ? xy.slice(0, -1) : xy, last = xy[n - 1];
  const bar = Math.max(1, Math.min(39, slot - Math.min(8, slot * .28))), line = slot > 9 ? 1.5 : 0;
  const every = Math.ceil(n / Math.max(2, Math.floor(w / 84)));
  const peak = k => pts.reduce((a, p, i) => p[k] > pts[a][k] ? i : a, 0), pv = peak('views'), pc = peak('clips');
  const label = (i, top, text) => { const lw = text.length * 7.6 + 16, cx = Math.max(left + lw / 2, Math.min(W - lw / 2, x(i))); return `<g class="peak"><rect x="${cx - lw / 2}" y="${top - 28}" width="${lw}" height="20" rx="10"/><text x="${cx}" y="${top - 14}" text-anchor="middle">${text}</text></g>`; };
  const barPath = (i, val) => { const h = Math.max(val ? 2 : 0, val / B.max * B.h), rr = Math.min(8, bar / 2, h), l = x(i) - bar / 2; return h ? `M${l.toFixed(1)} ${B.y + B.h}v${-(h - rr)}q0 ${-rr} ${rr} ${-rr}h${bar - 2 * rr}q${rr} 0 ${rr} ${rr}v${h - rr}` : ''; };
  box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <defs><radialGradient id="dot-glow"><stop offset=".2" stop-color="var(--color-data-end)" stop-opacity=".75"/><stop offset=".45" stop-color="var(--color-data-end)" stop-opacity=".26"/><stop offset=".72" stop-color="var(--color-data-end)" stop-opacity=".07"/><stop offset="1" stop-color="var(--color-data-end)" stop-opacity="0"/></radialGradient>
      <linearGradient id="dot-core" x1="0" x2="0" y1="0" y2="1"><stop stop-color="var(--color-data-point)"/><stop offset="1" stop-color="var(--color-data-point)"/></linearGradient>
      <linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop stop-color="var(--color-data-start)" stop-opacity=".42"/><stop offset="1" stop-color="var(--color-data-start)" stop-opacity="0"/></linearGradient>
      <linearGradient id="line" gradientUnits="userSpaceOnUse" x1="${left}" x2="${W}" y1="0" y2="0"><stop stop-color="var(--color-data-start)"/><stop offset=".5" stop-color="var(--color-data-mid)"/><stop offset="1" stop-color="var(--color-data-end)"/></linearGradient></defs>
    <text class="name" x="0" y="12">Views</text>${grid(A, 4)}
    <path d="${curve(solid)}L${solid[solid.length - 1][0].toFixed(1)} ${A.y + A.h}L${xy[0][0].toFixed(1)} ${A.y + A.h}Z" fill="url(#area)"/>
    <path d="${curve(solid)}" class="line"/>${cut ? `<path d="M${xy[n - 2].join(' ')}L${last.join(' ')}" class="line soft"/>` : ''}
    <circle cx="${last[0]}" cy="${last[1]}" r="4" class="end-dot ${partial ? 'open' : ''}"/>
    <text class="name" x="0" y="${B.y - 24}">Clips posted</text>${grid(B, 1)}
    ${pts.map((p, i) => `<path data-i="${i}" class="bar ${cut && i === n - 1 ? 'now' : ''} ${S.mode === 'day' && i === pc ? 'top' : ''}" stroke-width="${line}" ${line ? '' : 'style="fill-opacity:1"'} d="${barPath(i, p.clips)}"/>`).join('')}
    ${pts.map((p, i) => i % every === 0 && !(cut && x(i) > W - 116) ? `<text x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 && slot < 40 ? 'start' : 'middle'}">${day(D.date(p.i))}</text>` : '').join('')}${cut ? `<text class="today" x="${W}" y="${H - 6}" text-anchor="end">${fresh ? 'Today so far' : `Today to ${UPDATED}`}</text>` : ''}
    ${S.mode === 'day' && pts[pv].views ? `<g class="peak">${dot(x(pv), xy[pv][1])}</g>${label(pv, xy[pv][1] - 6, short(pts[pv].views))}` : ''}${S.mode === 'day' && pts[pc].clips ? label(pc, y(B, pts[pc].clips) + 2, int(pts[pc].clips)) : ''}
    <g id="cursor" visibility="hidden"><line y1="${A.y - 12}" y2="${B.y + B.h}"/>${dot(0, 0)}</g></svg><div class="tip" hidden></div>`;
  const tip = $('.tip', box), cursor = $('#cursor', box);
  const show = i => {
    hover = Math.max(0, Math.min(n - 1, i));
    const p = pts[hover], cx = x(hover), today = partial && hover === n - 1;
    cursor.setAttribute('visibility', 'visible'); $('svg', box).classList.add('pick');
    $$('.bar.on', box).forEach(b => b.classList.remove('on')); $(`[data-i="${hover}"]`, box).classList.add('on');
    $('line', cursor).setAttribute('x1', cx); $('line', cursor).setAttribute('x2', cx);
    $('.dot', cursor).setAttribute('transform', `translate(${cx} ${y(A, p.views)})`);
    tip.innerHTML = `<span>${D.date(p.i).toLocaleDateString(L, { weekday: 'short' })} ${full(D.date(p.i))}${today ? ` · so far, ${UPDATED}` : ''}</span><span><b>${int(p.views)}</b> views${S.mode === 'total' ? ' in total' : ''}</span><span><b>${int(p.clips)}</b> clips posted${S.mode === 'total' ? ' in total' : ''}</span>`;
    tip.hidden = false;
    tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, cx > W / 2 ? cx - tip.offsetWidth - 14 : cx + 14)) + 'px';
  };
  const hide = () => { hover = -1; tip.hidden = true; cursor.setAttribute('visibility', 'hidden'); $('svg', box).classList.remove('pick'); $$('.bar.on', box).forEach(b => b.classList.remove('on')); };
  box.onpointermove = box.onpointerdown = e => show(Math.floor((e.clientX - box.getBoundingClientRect().left - left) / slot));
  box.onpointerleave = box.onblur = hide;
  box.onkeydown = e => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s) { e.preventDefault(); show(hover < 0 ? n - 1 : hover + s); say($$('span', tip).map(x => x.textContent).join(', '), 150); } };
}

/* ── Clips ── */
const engagement = c => c.likes + c.comments + c.shares;
function posted(D) { const r = range(D); return matching(D).filter(c => c.at >= r.a && c.at <= r.b); }
/* While someone types in the search field, only the figures and the clips below it are drawn again. */
function clipsView(D, typing) {
  const by = { views: (a, b) => b.views - a.views, eng: (a, b) => engagement(b) / (b.views || 1) - engagement(a) / (a.views || 1), recent: (a, b) => b.at - a.at || b.id - a.id };
  const all = posted(D), words = plain(S.find).replaceAll('@', '').split(/\s+/).filter(Boolean);
  const list = all.filter(c => { const text = plain(`${c.caption} ${c.who}`); return words.every(w => text.includes(w)); }).sort(by[S.sort]), views = sum(list, c => c.views);
  clipResults=list;
  heard = `${int(list.length)} ${words.length ? 'clips found' : 'clips posted'}`;
  if (!all.length) return `<section class="panel">${empty('No clips posted in this period', 'Try a longer date range or fewer filters.')}</section>`;
  const sums = `<div><span>${words.length ? 'Clips found' : 'Clips posted'}</span><b>${int(list.length)}</b></div><div><span>Lifetime views ${why('lifetime views','Dates filter when clips were posted. This counts all their views to date. Dashboard counts views earned during the selected period across all clips.')}</span><b>${short(views)}</b></div><div><span>Engagement</span><b>${views ? pct(sum(list, engagement) / views) : '—'}</b></div>`;
  const found = list.length ? `${clipCollection(list)}
    <div class="more-row"><span class="small muted">${int(Math.min(S.shown, list.length))} of ${int(list.length)} clips</span>${list.length > S.shown ? '<button class="btn secondary" id="more">Show more</button>' : ''}</div>` : `<div class="empty">${icon('magnifying-glass')}<b>No clip matches “${esc(S.find.trim())}”</b><span>Search looks at captions and accounts, within the dates and filters above.</span><button class="btn secondary" data-unfind>Clear search</button></div>`;
  if (typing) { $('#sums').innerHTML = sums; $('#found').innerHTML = found; $('.search [data-unfind]').hidden = !S.find; fitTags(); return; }
  return `<section class="panel clip-browser"><div class="sums"><div class="sums-in" id="sums">${sums}</div>
      <div class="search">${icon('magnifying-glass')}<input id="find" type="text" enterkeyhint="search" placeholder="Search caption or account" aria-label="Search clips by caption or account" value="${esc(S.find)}" autocomplete="off" spellcheck="false"><button data-unfind aria-label="Clear search" ${S.find ? '' : 'hidden'}>${icon('x')}</button></div>
      ${picker('sort', SORTS[S.sort], 'sort-descending', 'Sort clips')}${clipToggle()}</div><div id="found">${found}</div></section>`;
}

/* ── Reports ── columns and order fixed by the spec, section 4 */
const COMMON = ['views', 'likes', 'comments', 'shares', 'total_engagement', 'engagement_rate_%', 'share_rate_%', 'upload_date', 'url', 'video_id', 'latest_data_update', 'hashtags', 'platform', 'pillars'];
const COLUMNS = { view: ['views_date', 'factory', 'username', 'description', ...COMMON], upload: ['factory', 'username', 'description', ...COMMON] };
const rate = (a, v) => v ? +(a / v * 100).toFixed(2) : '';
function reportRow(D, c, [v, l, m, s], at) {
  const scraped = addDays(c.posted, c.daily.length - 1);
  const row = [D.F.name, c.who, c.caption, v, l, m, s, l + m + s, rate(l + m + s, v), rate(s, v), iso(c.posted), c.url, c.videoId, `${iso(scraped)} ${UPDATED}`, c.hashtags.map(h => '#' + h).join(','), PLAT[c.platform], c.pillars.join(',')];
  return at === undefined ? row : [iso(D.date(at)), ...row];
}
const fileName = (D, a, b, f = S) => [slug(D.F.short), iso(D.date(a)), iso(D.date(b)), ...f.pillars.map(slug), ...(f.platform === 'all' ? [] : [f.platform])].join('_') + '.xlsx';
/* The dashboard's chart, one series per sheet: views are the line, clips the columns, today is dashed and the highest day is labelled.
   Pointing at a day moves the label there. Drawn in percent, so it stretches with its card. */
let sheetDays=null;
const seriesKey={view:'<svg class="key" width="22" height="16" viewBox="0 0 22 16" aria-hidden="true"><path d="M1 8H21" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="11" cy="8" r="3.5" fill="currentColor"/></svg>',
  upload:'<svg class="key" width="18" height="16" viewBox="0 0 18 16" fill="currentColor" aria-hidden="true"><rect y="7" width="4" height="8" rx="1"/><rect x="7" y="1" width="4" height="14" rx="1"/><rect x="14" y="4" width="4" height="11" rx="1"/></svg>'};
const plotSpot=(key,i)=>{const list=sheetDays[key];return [(i+.5)/list.length*100,100-74*list[i]/Math.max(1,...list)]};
const plotText=(key,v)=>key==='view'?`${short(v)} view${v===1?'':'s'}`:`${int(v)} clip${v===1?'':'s'}`;
const tagSpot=(x,y,text)=>`--x:${x.toFixed(2)}%;--half:${Math.round(text.length*3.3+11)}px;top:${y.toFixed(2)}%`; // the label stays inside the plot
function plotPeak(key){
  const list=sheetDays[key],i=list.indexOf(Math.max(...list));
  return !list[i]||list.length<2||sheetDays.live&&i===list.length-1?-1:i;
}
function dayPlot(key){
  const list=sheetDays[key],{dates,live}=sheetDays,n=list.length,last=n-1,cut=live&&n>1,spots=list.map((_,i)=>plotSpot(key,i)),peak=plotPeak(key);
  const at=i=>`left:${spots[i][0].toFixed(2)}%;top:${spots[i][1].toFixed(2)}%`,ten=spots.map(([x,y])=>[x*10,y*10]);
  let marks;
  if(key==='view'){
    const line=curve(cut?ten.slice(0,-1):ten),end=cut?last-1:last;
    marks=`<svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><defs>
        <linearGradient id="sheetLine" gradientUnits="userSpaceOnUse" x2="1000"><stop stop-color="var(--color-data-start)"/><stop offset=".5" stop-color="var(--color-data-mid)"/><stop offset="1" stop-color="var(--color-data-end)"/></linearGradient>
        <linearGradient id="sheetArea" x2="0" y2="1"><stop stop-color="var(--color-data-start)" stop-opacity=".37"/><stop offset="1" stop-color="var(--color-data-start)" stop-opacity="0"/></linearGradient></defs>
        ${end?`<path d="${line} L${ten[end][0]} 1000 L${ten[0][0]} 1000Z" fill="url(#sheetArea)"/><path class="day-line" d="${line}"/>`:''}
        ${cut?`<path class="day-line so-far" d="M${ten[end].join(' ')} L${ten[last].join(' ')}"/>`:''}</svg>
      <i class="day-dot ${live?'open':''}" style="${at(last)}"></i>`;
  } else marks=list.map((v,i)=>v?`<i class="day-bar ${i===peak?'high':''} ${live&&i===last?'so-far':''}" data-day="${i}" style="left:${spots[i][0].toFixed(2)}%;height:${(100-spots[i][1]).toFixed(2)}%;width:${(100/n*(n>60?.72:.58)).toFixed(2)}%"></i>`:'').join('');
  const middle=Math.floor(last/2);
  return `<div class="day-plot" data-plot-days="${key}" role="img" aria-label="${key==='view'?'Views':'Clips posted'} per day${peak<0?'':`, highest on ${day(dates[peak])} with ${plotText(key,list[peak])}`}">
      <span class="day-grid"></span>${marks}<span class="day-pick" ${peak<0?'hidden':''} style="${peak<0?'':at(peak)}"></span><b class="day-tag" ${peak<0?'hidden':`style="${tagSpot(...spots[peak],plotText(key,list[peak]))}"`}>${peak<0?'':plotText(key,list[peak])}</b></div>
    <div class="day-axis" aria-hidden="true"><span>${day(dates[0])}</span>${n>9?`<span>${day(dates[middle])}</span>`:''}${n>1?`<span ${live?'class="today"':''}>${live?'Today so far':day(dates[last])}</span>`:''}</div>`;
}
function pointDay(plot,i){
  const key=plot.dataset.plotDays,at=i<0?plotPeak(key):i,pick=$('.day-pick',plot),label=$('.day-tag',plot);
  $('.lit',plot)?.classList.remove('lit');plot.classList.toggle('pick',i>=0);
  pick.hidden=label.hidden=at<0;if(at<0)return;
  const [x,y]=plotSpot(key,at);
  pick.style.left=x+'%';pick.style.top=y+'%';
  label.textContent=(i<0?'':(sheetDays.live&&i===sheetDays.dates.length-1?'Today so far':day(sheetDays.dates[i]))+' · ')+plotText(key,sheetDays[key][at]);
  label.style.cssText=tagSpot(x,y,label.textContent);
  if(i>=0)$(`[data-day="${i}"]`,plot)?.classList.add('lit');
}
let pointed=null;
document.addEventListener('pointermove',e=>{
  const plot=e.target.closest?.('.day-plot');
  if(pointed&&pointed!==plot){if(pointed.isConnected)pointDay(pointed,-1);pointed=null;}
  if(!plot)return;
  pointed=plot;const b=plot.getBoundingClientRect(),n=sheetDays.dates.length;
  pointDay(plot,Math.max(0,Math.min(n-1,Math.floor((e.clientX-b.left)/b.width*n))));
});
function reports(D) {
  const r = range(D), clips = matching(D), up = posted(D);
  let rows = 0; const sample = [];
  for (let at = r.a; at <= r.b && sample.length < 5; at++) sample.push(...clips.filter(c => c.daily[at - c.at] && c.daily[at - c.at][0]).sort((x, y) => y.daily[at - y.at][0] - x.daily[at - x.at][0]).slice(0, 5 - sample.length).map(c => reportRow(D, c, c.daily[at - c.at], at)));
  for (const c of clips) for (let k = Math.max(0, r.a - c.at); k <= Math.min(c.daily.length - 1, r.b - c.at); k++) if (c.daily[k][0]) rows++;
  const none = !rows && !up.length, tooLong = rows > MAX_ROWS;
  const T = totals(D, clips, r.a, r.b), upload = S.tab === 'upload';
  const data = upload ? up.slice(0, 5).map(c => reportRow(D, c, [c.views, c.likes, c.comments, c.shares])) : sample;
  const sheets=[
    {key:'view',label:'By view date',count:rows,
     title:'views',value:short(T.views),day:d=>d.views,rule:'One row per clip, per day',
     help:'Views made in these dates, also on clips posted earlier. This sheet matches what is billed.'},
    {key:'upload',label:'By upload date',count:up.length,
     title:up.length===1?'clip':'clips',value:int(up.length),day:d=>d.clips,rule:'One row per clip',
     help:'Clips posted in these dates, with their lifetime views and engagement through today.'}
  ];
  sheetDays={dates:T.days.map((_,i)=>D.date(r.a+i)),live:r.b===D.days-1,...Object.fromEntries(sheets.map(s=>[s.key,T.days.map(s.day)]))};
  const active=sheets.find(sheet=>sheet.key===S.tab);
  const status=none?'No clips or views match these filters.':tooLong?'This report exceeds Excel’s row limit. Try a shorter date range.':'';
  heard = none ? status : sheets.map(s=>s.label+' · '+int(s.count)+' rows').join(', ');
  const info=s=>`<div class="report-tile ${s===active?'is-open':''}" data-sheet="${s.key}">
    <div class="report-top"><div class="report-key">${seriesKey[s.key]}${s.label}${why('the sheet by '+s.key+' date',s.help)}</div><div class="report-amount"><strong>${s.value}</strong> ${s.title}</div></div>
    ${dayPlot(s.key)}
    <div class="report-actions"><small title="${int(s.count)} ${s.count===1?'row':'rows'}, ${COLUMNS[s.key].length} columns"><span class="rule">${s.rule} · </span>${int(s.count)} ${s.count===1?'row':'rows'}</small>
    ${s.count?`<button type="button" class="report-link" id="peek-${s.key}" data-tab="${s.key}" aria-controls="reportSample" aria-expanded="${s===active}" aria-label="${s===active?'Hide preview':'Preview'} · ${s.label}">${s===active?'Hide preview':'Preview'}${icon('caret-down')}</button>`:'<small>Empty sheet</small>'}</div>
    </div>`;
  function sampleTable(){
    if(!active)return '';
    if(!data.length)return `<p class="muted small">${upload?'No clips were posted':'No views were recorded'} in this period. The sheet will contain column headings only.</p>`;
    const cols=COLUMNS[active.key];
    const numericField=key=>COMMON.slice(0,7).includes(key)?'r':'';
    const compactRow=row=>{
      const val=key=>row[cols.indexOf(key)];
      const date=val(upload?'upload_date':'views_date');
      const platform=val('platform');
      return `<tr><td class="sample-date">${day(fromIso(date))}</td>
        <td class="sample-caption"><div>${icon(platform.toLowerCase()+'-logo-fill')}<div><b title="${esc(val('description'))}">${esc(val('description'))}</b><small>${esc(platform)} · @${esc(val('username'))}</small></div></div></td>
        ${['views','likes','comments','shares'].map(k=>`<td class="r">${int(val(k))}</td>`).join('')}</tr>`;
    };
    return `<div class="sample-head"><div><h3>${active.label} <span>· First ${data.length} ${data.length===1?'row':'rows'}</span></h3>
      <p>${upload?`${short(sum(up,c=>c.views))} lifetime views on clips posted in this period.`:`${short(T.views)} views in this period, including views on earlier uploads.`}</p></div>
      <div class="seg report-columns" role="group" aria-label="Preview columns">
        <button type="button" id="keyColumns" data-columns="key" aria-pressed="${!S.fullColumns}">Key columns</button>
        <button type="button" id="allColumns" data-columns="all" aria-pressed="${!!S.fullColumns}">All ${cols.length} columns</button>
      </div></div>
      <div class="scroll preview" ${S.fullColumns?'':'hidden'} tabindex="0" aria-label="All columns in ${active.label}"><table><thead><tr>${cols.map(c=>`<th scope="col" class="${numericField(c)}">${c}</th>`).join('')}</tr></thead><tbody>${data.map(row=>`<tr>${row.map((v,i)=>`<td class="${numericField(cols[i])}" title="${esc(v)}" >${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <table class="sample-summary" ${S.fullColumns?'hidden':''}><thead><tr><th scope="col">${upload?'Posted':'View date'}</th><th scope="col">Clip</th><th scope="col" class="r">Views</th><th scope="col" class="r">Likes</th><th scope="col" class="r">Comments</th><th scope="col" class="r">Shares</th></tr></thead><tbody>${data.map(compactRow).join('')}</tbody></table>`;
  }
  return `<section class="panel report-main">
    <div class="export"><div class="export-file">${icon('file-arrow-down')}<div><h2>Excel report</h2>${status?`<span>${status}</span>`:''}</div></div>
      <div class="weekly-inline">
        <button class="weekly-info" type="button" data-note="Every Monday at 09:00 Paris time, covering the previous week.&#10;&#10;Recipients&#10;reports@example.com&#10;brand.team@example.com" aria-label="Weekly email schedule and recipients">Weekly email ${icon('info')}</button>
        <button class="switch" id="weekly" role="switch" aria-checked="${S.weekly}" aria-label="Weekly export by email"></button>
      </div>
      <button class="btn primary" id="download" title="${esc(fileName(D,r.a,r.b))}" ${none||tooLong?'disabled':''}>${icon('download-simple')}Download Excel</button></div>
    ${none?`<div class="way-out">${wayOut()}</div>`:`<div class="sheet-pair">${sheets.map(info).join('')}</div>
    <div id="reportSample" role="region" aria-label="Sheet preview" ${active?'':'hidden'}>${sampleTable()}</div>`}
    </section>
    ${exportHistory(D)}`;
}


/* ── Billing ── */
const rangeText = ([a, b]) => b === Infinity ? `Above ${exact(a)} views` : a ? `${exact(a)} to ${exact(b)} views` : `First ${exact(b)} views`;
/* The same tier in few words, under its price. */
const tierText = ([a, b]) => b === Infinity ? `Over ${exact(a)} views` : `${a ? exact(a) : 0}–${exact(b)} views`;
const priceText = c => c ? `${cpm(c)} per 1,000 views` : 'Not charged';
function dealCard(d) {
  const now = d.state === 'ongoing' ? d.all.findIndex(t => d.views >= t[0] && d.views < t[1]) : -1;
  const left = dayDiff(TODAY, d.e) + 1;
  /* A tier's colour is its place in the deal, first to third: the price steps down as the blue gets lighter. Full colour is what
     has been counted, faint is still to come. The €0 tier is striped grey, because it isn't a price. Four tiers at most (spec 1.1). */
  /* Paid tiers are drawn to scale. The open-ended €0 tier has no end, so it gets a fixed share. */
  const tiers = d.all.map((t, i) => {
    const open = t[1] === Infinity, inTier = Math.max(0, Math.min(d.views, t[1]) - t[0]);
    const at = Math.min(1, inTier / (open ? d.cap * .5 : t[1] - t[0])) * 100;
    const got = d.state === 'upcoming' ? '' : inTier ? `<span>${short(inTier)} views · ${euros(Math.round(inTier / 1000 * t[2]))}</span>` : '<span>Not reached yet</span>';
    return `<div class="tier ${open ? 'free' : ''} ${i === now ? 'now' : ''}" style="${open ? '' : `--c:var(--color-tier-${i + 1});`}--w:${open ? 20 : (t[1] - t[0]) / d.cap * 80};--at:${at}%"><div class="tier-bar"><span style="width:${at}%"></span></div><div class="tier-text"><b>${priceText(t[2])}${i === now ? ' <i class="here">Now</i>' : ''}</b><span>${rangeText(t)}</span>${got}</div></div>`;
  }).join('');
  return `<div class="deal"><div class="deal-head"><b>${span(d.s, d.e)}</b><span class="status ${d.state}">${d.state}</span><span class="muted">${d.state === 'upcoming' ? `Starts in ${dayDiff(TODAY, d.s)} days` : left === 1 ? 'Last day' : `${left} days left`}</span></div>
    ${d.state === 'upcoming' ? `<div class="facts"><div><span>Maximum spend</span><b>${euros(d.max)}</b></div><div><span>Reached at</span><b>${exact(d.cap)} views</b></div></div>` : `<div class="facts"><div><span>Views in this deal</span><b>${short(d.views)}</b></div><div><span>Spent</span><b>${eur(d.cents)}</b></div><div><span>Maximum spend</span><b>${euros(d.max)}</b></div><div><span>Effective CPM${why('effective CPM', 'Spent / views x 1,000 in this deal. Views that are not charged bring it down.')}</span><b>${cpm(d.views ? d.cents / 100 / d.views * 1000 : 0)}</b></div></div>`}
    <div class="tiers">${tiers}</div></div>`;
}
/* A deal that hasn't started: the same bar as the active one, still empty. */
function planned(d) {
  return `<div class="plan"><div class="b-head"><div class="b-heading"><b>${span(d.s, d.e)}</b><span class="b-dates">up to ${euros(d.max)}</span></div><span class="b-dates">Starts in ${dayDiff(TODAY, d.s)} days</span></div>
    <div class="b-bands" data-count="${d.all.length}">${d.all.map(([lo, hi, rate], i) => { const open = hi === Infinity; return `<div class="b-level ${open ? 'is-free' : ''}" style="--level:var(--color-tier-${open ? 'free' : i + 1});--extent:${open ? 16 : 84 * (hi - lo) / d.cap}"><div class="b-track" aria-hidden="true"></div><div class="b-caption"><b>${rate ? cpm(rate) + ' CPM' : 'Not charged'}</b><span>${tierText([lo, hi])}</span></div></div>`; }).join('')}</div></div>`;
}
/* Billing. Every figure comes from the same cent totals and tier boundaries. */
function billSummary(D,d,spent) {
  const deposit=Math.round(D.F.deposited*100),balance=deposit-spent,prior=spent-(d?.cents||0);
  const fraction=deposit?spent/deposit:0,used=Math.min(100,Math.max(0,100*fraction));
  const usage=Math.round(fraction*100)+'%';
  const unit=(name,value,note='')=>`<div class="b-unit"><span>${name}${note}</span><b>${value}</b></div>`;
  const line=(name,value)=>`<div class="b-line"><span>${name}</span><b>${value}</b></div>`;
  const heading=(name,ico)=>`<h2 class="b-label">${icon(ico)}${name}</h2>`;
  const meter=`<div class="meter" role="img" aria-label="${usage} of deposits spent"><span style="width:${used}%"></span></div>`;
  const money=(cents)=>`<span title="${eur(cents,2)}">${eur(cents)}</span>`;
  const amt=`<strong class="b-big">${money(balance)}</strong>`;
  const funds=heading('Factory balance','wallet');
  const current=d?d.all.findIndex(([a,b])=>d.views>=a&&d.views<b):-1;
  const levels=d?d.all.map(([lo,hi,rate],i)=>{
    const count=Math.max(0,Math.min(hi,d.views)-lo);
    const open=hi===Infinity;
    const pos=open?0:100*count/(hi-lo);
    const cents=Math.round(price(0,Math.min(d.views,hi),d.tiers)*100)-Math.round(price(0,Math.min(d.views,lo),d.tiers)*100);
    const color=open?'var(--color-tier-free)':`var(--color-tier-${i+1})`;
    const state=i===current?'is-now':i<current?'is-complete':'is-future';
    const mark=i===current?'<span class="b-now">Now</span>':'';
    const width=open?16:84*(hi-lo)/d.cap;
    /* The marker says how many views the deal has counted, right where it stands on the scale. */
    const here=i===current?`<span class="b-here">${short(d.views)} views</span>`:'';
    const rail=`<div class="b-track" aria-hidden="true"><i style="width:${pos}%"></i></div>`;
    const range=open?`Over ${exact(lo)}`:`${lo?exact(lo):'0'}–${exact(hi)}`;
    const label=rate?cpm(rate):'Not charged';
    return {lo,hi,rate,count,cents,range,mark,label,rail,open,here,
      attr:`class="b-level ${state} ${open?'is-free':''}" style="--level:${color};--extent:${width};--level-pos:${pos}%"`};
  }):[];
  const now=levels[current],next=levels[current+1];
  const idle=`<div class="b-idle">${icon('info')}<div><h2>No active deal, views are not charged.</h2><p>New views still count on the dashboard and in reports.</p></div></div>`;
  const days=d?dayDiff(TODAY,d.e)+1:0;
  const avg=d?.views?cpm(d.cents*10/d.views):'—';
  const averageHelp=()=>why('effective CPM','Total deal spend divided by all deal views, times 1,000. Includes views at no charge.');
  const rateHelp=()=>why('current CPM','The price for 1,000 additional views at this tier.');
  const activeHead=d?`<div class="b-head"><div class="b-heading"><h2>Active deal</h2><span class="b-dates">${span(d.s,d.e)}</span></div><span class="b-status" style="--gone:${Math.round((1-days/(dayDiff(d.s,d.e)+1))*100)}%" title="Day ${dayDiff(d.s,TODAY)+1} of ${dayDiff(d.s,d.e)+1}">${days===1?'Last day':days+' days left'}</span></div>`:'';
  const change=d?`<div class="b-next">${icon(next?'arrow-right':'check')}<span>${next?`<b>${short(now.hi-d.views)} more views</b> until ${next.rate?cpm(next.rate)+' CPM':'views are free'}`:'Paid tiers complete. Additional views are free.'}</span></div>`:'';
  const pricePair=()=>unit('Current CPM',cpm(now.rate),rateHelp())+unit('Effective CPM',avg,averageHelp());
  const dealSpend=()=>unit('Deal spend',`${money(d.cents)} <small> / ${euros(d.max)}</small>`,why('deal spend','Spend on this deal so far, shown against its maximum charge.'));
  const stats=()=>`<div class="b-stats">${dealSpend()}${pricePair()}</div>`;
  /* Each part of the bar carries its price and the views it is for. Views and amounts per tier are in the breakdown below, and on hover. */
  const dealTiers=()=>`<div class="b-bands" data-count="${levels.length}">${levels.map(t=>`<div ${t.attr} title="${t.range} views&#10;${t.count?`${short(t.count)} views · ${eur(t.cents)}`:t.open?'No upper limit':'Not reached yet'}">${t.here}${t.rail}<div class="b-caption"><b>${t.label}${!t.open?' CPM':''}</b><span>${tierText([t.lo,t.hi])}</span></div></div>`).join('')}</div>`;
  const flat=`<section class="panel b-funds"><div>${funds}${amt}<span class="b-dim"> remaining</span></div>
    <div class="b-usage"><div class="b-line"><span><b>${money(spent)}</b> spent of ${euros(D.F.deposited)} deposited</span><b>${usage}</b></div>${meter}</div></section>`;
  const breakdown=()=>`<div class="charge-foot">
    ${change}
    <button id="chargeDisclosure" type="button" aria-expanded="false" aria-controls="chargeDetail">Charge breakdown ${icon('caret-down')}</button>
  </div>
  <div id="chargeDetail" hidden>
    <table class="charge-table" aria-label="Active deal charges by price tier">
      <thead><tr><th scope="col">View tier</th><th scope="col" class="r">CPM</th><th scope="col" class="r">Views</th><th scope="col" class="r">Charged</th></tr></thead>
      <tbody>${levels.map(t=>`<tr ${t.attr}><th scope="row"><span class="b-caption"><i></i>${t.range}${t.mark}</span></th><td class="r">${cpm(t.rate)}</td><td class="r">${int(t.count)}</td><td class="r">${eur(t.cents,2)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row" colspan="2">Active deal total</th><td class="r">${int(d.views)}</td><td class="r">${eur(d.cents,2)}</td></tr></tfoot>
    </table>
    ${prior?`<div class="charge-recap">${line('Previous deals',eur(prior,2))}${line('Active deal',eur(d.cents,2))}${line('Total factory spend',eur(spent,2))}</div>`:''}
  </div>`;
  return `<div class="b-summary b-balance">${flat}<section class="panel b-deal">${d?activeHead+stats()+dealTiers()+breakdown():idle}</section></div>`;
}

/* One invoice a month, sent on the 1st for the month before. The running month has none yet, and a month without charges never gets one. */
function invoices(D,months,spent) {
  const running=TODAY.getFullYear()*12+TODAY.getMonth(), views=sum(D.views,v=>v);
  const row=m=>{
    const month=m.d.toLocaleDateString(L,{month:'long',year:'numeric'}), now=m.k===running, next=new Date(m.d.getFullYear(),m.d.getMonth()+1,1);
    const [state,label]=now?['is-now','Current month']:m.c?['','Invoiced']:['is-free','No charge'];
    const act=now?`<span class="muted">${m.c?`Invoiced on 1 ${next.toLocaleDateString(L,{month:'short'})}`:'No charge so far'}</span>`
      :m.c?`<button class="btn secondary" data-invoice="${esc(`Klippin invoice · ${D.F.name} · ${month}.pdf`)}" aria-label="Download the ${month} invoice, PDF">${icon('download-simple')}<span>Invoice PDF</span></button>`:'';
    return `<tr class="${state}"><th scope="row" class="inv-month">${month}</th><td class="inv-views r" title="${int(m.v)} views">${short(m.v)}<span class="inv-unit"> views</span></td><td class="inv-sum r">${eur(m.c,2)}</td><td class="inv-state"><span class="inv-pill">${label}</span></td><td class="inv-act r">${act}</td></tr>`;
  };
  return `<section class="panel invoices"><div class="panel-head"><div><h2>Monthly invoices ${why('the monthly invoices','Each month adds up its days, whichever deals they fall in. Amounts exclude VAT.')}</h2><p class="muted small">You are invoiced on the 1st of each month for the views of the month before.</p></div></div>
    <div class="scroll"><table class="months"><thead><tr><th scope="col">Month</th><th scope="col" class="r">Views</th><th scope="col" class="r">Amount, excl. VAT</th><th scope="col" class="inv-state">Status</th><th scope="col"><span class="sr">Invoice</span></th></tr></thead>
    <tbody>${months.map(row).join('')}</tbody>
    <tfoot><tr><th scope="row" class="inv-month">Total</th><td class="inv-views r" title="${int(views)} views">${short(views)}<span class="inv-unit"> views</span></td><td class="inv-sum r">${eur(spent,2)}</td><td class="inv-state"></td><td class="inv-act"></td></tr></tfoot></table></div></section>`;
}
function billing(D) {
  const spent = sum(D.cents, c => c), ongoing = D.deals.find(d => d.state === 'ongoing');
  const open = D.deals.filter(d => d.state !== 'ended'), past = D.deals.filter(d => d.state === 'ended').reverse();
  const months = [];
  D.views.forEach((v, i) => { const d = D.date(i), k = d.getFullYear() * 12 + d.getMonth(); let m = months[months.length - 1]; if (!m || m.k !== k) months.push(m = { k, d, v: 0, c: 0 }); m.v += v; m.c += D.cents[i]; });
  months.reverse();
  const previous=`${past.length ? `<details ${ongoing ? '' : 'open'}><summary>Previous deals (${past.length})${icon('caret-down')}</summary><div class="scroll"><table class="past"><thead><tr><th scope="col">Period</th><th scope="col">Prices</th><th scope="col" class="r">Views</th><th scope="col" class="r">Spent</th><th scope="col" class="r">Maximum spend</th></tr></thead><tbody>${past.map(d => `<tr><td>${span(d.s, d.e)}</td><td data-l="Prices">${d.all.map((t, i) => `<span class="price ${t[2] ? '' : 'free'}" ${t[2] ? `style="--c:var(--color-tier-${i + 1})"` : ''}><b>${t[2] ? cpm(t[2]) : 'Free'}</b><small>${tierText(t)}</small></span>`).join('')}</td><td class="r" data-l="Views">${short(d.views)}</td><td class="r" data-l="Spent">${eur(d.cents)}</td><td class="r" data-l="Maximum spend">${euros(d.max)}</td></tr>`).join('')}</tbody></table></div></details>` : ''}`;
  const queued=open.filter(d=>d.state==='upcoming');
  const more=queued.length||past.length?`<section class="panel b-more">
      ${queued.length?`<div class="panel-head"><h2>Upcoming deals</h2></div>${queued.map(planned).join('')}`:''}
      ${previous}</section>`:'';
  return billSummary(D,ongoing,spent)+more+invoices(D,months,spent);
}

/* ── Loading and failed ── one design for every screen: the shapes of what is coming, then either the figures or a way to try again */
let data = 'ready'; // or 'loading', 'failed'
const bone = (w, h, cls = '') => `<span class="bone ${cls}" style="width:${w};height:${h}px"></span>`;
const bones = (n, html) => Array(n).fill(html).join('');
const LOADING = {
  dashboard: () => `<section class="panel hero"><div class="stats" aria-busy="true">${bones(4, `<div class="stat">${bone('80px', 14)}${bone('130px', 28)}${bone('70%', 13)}</div>`)}</div><div class="plot-panel"><div class="panel-head">${bone('130px', 18)}${bone('180px', 40, 'pill')}</div>${bone('100%', 400, 'big')}</div></section>
    <div class="split"><div class="side-box"><div class="side"><section class="panel">${bones(3, `<div class="bone-row">${bone('36px', 36, 'round')}${bone('60%', 14)}</div>`)}</section><section class="panel grow">${bones(6, `<div class="bone-row">${bone('100%', 14)}</div>`)}</section></div></div><section class="panel">${bones(8, `<div class="bone-row tall">${bone('44px', 56, 'big')}${bone('45%', 14)}${bone('20%', 14)}</div>`)}</section></div>`,
  clips: () => `<section class="panel"><div class="sums">${bones(3, `<div>${bone('90px', 14)}${bone('70px', 28)}</div>`)}</div><div class="clips">${bones(12, `<div class="clip"><span class="clip-pic bone"></span>${bone('50%', 16)}${bone('90%', 14)}</div>`)}</div></section>`,
  reports: () => `<section class="panel"><div class="bone-row">${bone('44px', 44, 'round')}${bone('45%', 16)}</div>${bone('100%', 210, 'big')}</section><section class="panel">${bone('220px', 18)}</section><section class="panel">${bones(3, `<div class="bone-row">${bone('100%', 16)}</div>`)}</section>`,
  billing: () => `<section class="panel">${bone('240px', 30)}<div class="bone-row">${bone('100%', 6)}</div></section><section class="panel">${bone('200px', 20)}<div class="facts bone-row">${bones(4, bone('80%', 34))}</div>${bone('100%', 12)}</section><section class="panel">${bones(4, `<div class="bone-row">${bone('100%', 16)}</div>`)}</section>`,
};
const failed = () => `<section class="panel"><div class="empty">${icon('cloud-slash')}<b>The figures didn’t load</b><span>Check your connection and try again. Your dates and filters are kept.</span><button class="btn secondary" data-retry>${icon('arrow-clockwise')}Try again</button></div></section>`;

/* Tells a screen reader what changed, once the changes stop. */
let heard = '', sayTimer;
function say(text, wait = 600) { clearTimeout(sayTimer); sayTimer = setTimeout(() => $('#say').textContent = text, wait); }

/* ── Render ── */
const SCREENS = { dashboard, clips: clipsView, reports, billing };
/* Drawing a screen replaces its buttons, so put the keyboard back where it was. */
function place() {
  const e = document.activeElement;
  if (!e || e === document.body) return null;
  if (e.id) return '#' + e.id;
  if (e.closest('#nav')) return `#nav a[href="${e.getAttribute('href')}"]`;
  const k = ['preset', 'mode', 'tab', 'pillar', 'remove', 'plat', 'row'].find(k => k in e.dataset);
  return k ? `[data-${k}="${CSS.escape(e.dataset[k])}"]` : null;
}
function restore(at) {
  if (!at) return;
  const e = $(at) || (at.startsWith('[data-remove') ? $('#pillarBtn') : at === '#reset' ? $('[data-preset][aria-pressed="true"]') : at === '#pillarMore' ? $('#pillarBtn') : at === '#more' ? $$('.clip-link').pop() : null);
  if (e) e.focus({ preventScroll: true });
}
function render(keepFilters) {
  const at = keepFilters ? null : place();
  const D = factory(S.factory), r = range(D), bill = S.view === 'billing';
  rail(D);
  $('#title').textContent = VIEWS[S.view][0];
  const prev = S.view === 'dashboard' && before(r);
  /* The factory's name is only repeated here while the side panel shows no more than its initials. */
  $('#subtitle').innerHTML = bill ? esc(D.F.name) : `<span class="where">${esc(D.F.name)} · </span>${span(D.date(r.a), D.date(r.b))}${prev ? `<span class="versus" title="The changes on the figures compare with this period"> vs ${span(D.date(prev.a), D.date(prev.b))}</span>` : ''}`;
  $('#filters').hidden = bill;
  document.title = `${VIEWS[S.view][0]} · Klippin`;
  if (!bill && keepFilters !== true) $('#filters').innerHTML = filters(D);
  closeNote();
  shape = ''; settle();
  $('#view').innerHTML = data === 'ready' ? SCREENS[S.view](D) : data === 'failed' ? failed() : LOADING[S.view]();
  $('#view').setAttribute('aria-busy', data === 'loading'); $('#filters').inert = data !== 'ready';
  if (S.view === 'dashboard') drawChart();
  fitTags(); edges(); restore(at);
  saveAddress();
}
/* Live while updates arrive on time. When one is overdue, the time of the last one takes its place. */
let fresh = LIVE;
function status(live) {
  fresh = live;
  $('#updated').hidden = data !== 'ready'; // nothing on screen to date
  $('#updated').classList.toggle('live', live);
  $('#updated').innerHTML = live ? `<i class="pulse"></i><span class="live-label">Live</span><span class="timestamp">Updated ${UPDATED} · Paris</span>` : `${icon('clock')}Updated today at ${UPDATED}, Paris time`;
  $('#updated-tip').textContent = live ? `Last update at ${UPDATED}, Paris time. Each day runs from midnight to midnight in Paris.` : 'Not live right now. These are the last figures we received.';
  if (S.view === 'dashboard') drawChart(); // the last day says how far it goes
}
/* { state: 'ready' | 'loading' | 'failed', live } */
addEventListener('klippin:data', e => {
  const { state = 'ready', live = LIVE } = e.detail, was = data; data = state;
  if (state !== was) { render(); say({ ready: heard, loading: 'Loading the figures', failed: 'The figures didn’t load' }[state], 0); }
  status(live);
});
const signal = detail => dispatchEvent(new CustomEvent('klippin:data', { detail }));
let toastTimer;
/* With something to undo it stays longer, and as long as the pointer or the keyboard is on it. */
function toast(text, undo) {
  const t = $('#toast'), hide = () => { if (t.matches(':hover, :focus-within')) return toastTimer = setTimeout(hide, 1000); t.hidden = true; };
  t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button>Undo</button>' : ''}`; t.hidden = false;
  if (undo) $('button', t).onclick = () => { t.hidden = true; undo(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(hide, undo ? 7000 : 2800);
}
function weekly(on) { S.weekly = on; const b = $('#weekly'); if (b) { b.setAttribute('aria-checked', on); b.focus({ preventScroll: true }); } }

/* ── Small notes ── the pillars behind "+2" and what a term means. Hovering shows one; a click, tap or key keeps it open. */
let noted = null, kept = false;
function openNote(b, keep) {
  const n = $('#note');
  if (noted !== b) { closeNote(); n.classList.toggle('weekly-note',b.matches('.weekly-info')); n.innerHTML = b.dataset.tags ? b.dataset.tags.split('|').map(t => `<span>${esc(t)}</span>`).join('') : esc(b.dataset.note); n.showPopover(); }
  noted = b; kept = keep;
  const r = b.getBoundingClientRect(), up = innerHeight - r.bottom < n.offsetHeight + 16;
  n.style.left = Math.max(8, Math.min(document.documentElement.clientWidth - n.offsetWidth - 8, r.left + r.width / 2 - n.offsetWidth / 2)) + 'px';
  n.style.top = (up ? r.top - n.offsetHeight - 8 : r.bottom + 8) + 'px';
  if (keep) say(b.dataset.note || b.dataset.tags.replaceAll('|', ', '), 0);
}
function closeNote() { if (noted) { noted = null; kept = false; $('#note').hidePopover(); } }
const NOTE = '[data-tags], [data-note]';
document.addEventListener('mouseover', e => { const b = e.target.closest(NOTE); if (b && !kept) openNote(b, false); else if (noted && !kept && !b) closeNote(); });
document.addEventListener('pointerdown', e => { if (noted && !e.target.closest('#note') && e.target.closest(NOTE) !== noted) closeNote(); });
document.addEventListener('focusout', e => { if (e.target === noted) closeNote(); });
addEventListener('scroll', closeNote, { passive: true, capture: true });

/* A table wider than its card fades on the right until its last column is in view. */
const historyResize = new ResizeObserver(()=>edges());
let lastHistory=null;
/* Pillars are fitted again whenever the page itself gets wider or narrower. */
let fitted=0;
new ResizeObserver(([e])=>{const w=Math.round(e.contentRect.width);if(w!==fitted){fitted=w;fitTags();}}).observe($('#view'));
function edges(){
  const history=$('#exportLog tbody');
  if(history!==lastHistory){
    historyResize.disconnect();
    if(history){historyResize.observe(history);historyResize.observe(history.closest('table'));}
    lastHistory=history;
  }
  $$('.scroll').forEach(s=>s.classList.toggle('wide',s.scrollWidth-s.clientWidth-s.scrollLeft>4));
  if(!history)return;
  const left=history.scrollHeight-history.clientHeight-history.scrollTop;
  const frame=history.closest('.history-frame');
  frame.style.setProperty('--fade',Math.min(1,Math.max(0,(left-1)/48)).toFixed(2));
  frame.style.setProperty('--gutter',(history.offsetWidth-history.clientWidth)+'px');
}
addEventListener('scroll', edges, { passive: true, capture: true }); addEventListener('resize', edges);
const set = patch => {
  Object.assign(S, { shown: 30 }, patch); render();
  if (!Object.keys(patch).every(k => k === 'pop' || k === 'q') && S.view !== 'billing') say(heard);
  /* New results on Clips start from their first row, with the filters still where the pointer is. */
  if (S.view === 'clips' && !Object.keys(patch).every(k => k === 'pop' || k === 'q')) { const gap = $('#view').getBoundingClientRect().top - $('#filters').getBoundingClientRect().bottom; if (gap < 0) scrollBy(0, gap); }
};

/* The factory, dates and filters are kept in the address, so a reload, Back or a link sent to a colleague shows the same figures. */
const PRESETS = ['7', '30', 'all', 'custom'];
const address = () => S.view + '?' + new URLSearchParams({ factory: S.factory, dates: S.preset === 'custom' ? `${S.from}_${S.to}` : S.preset, ...(S.pillars.length && { pillars: S.pillars.join('|') }), ...(S.platform !== 'all' && { platform: S.platform }), ...(S.sort !== 'views' && { sort: S.sort }), ...(S.find && { find: S.find }) });
function readAddress(text) {
  const [view, query] = text.split('?');
  S.view = Object.hasOwn(VIEWS, view) ? view : 'dashboard';
  if (!query) return; // a menu link: only the screen changes
  const q = new URLSearchParams(query), dates = q.get('dates') || '', custom = /^(\d{4}-\d\d-\d\d)_(\d{4}-\d\d-\d\d)$/.exec(dates);
  if (Object.hasOwn(FACTORIES, q.get('factory'))) S.factory = q.get('factory');
  Object.assign(S, blank(), custom ? { preset: 'custom', from: custom[1], to: custom[2] } : PRESETS.includes(dates) && dates !== 'custom' ? { preset: dates } : {});
  S.pillars = (q.get('pillars') || '').split('|').filter(p => FACTORIES[S.factory].pillars.some(x => x[0] === p));
  if (Object.hasOwn(PLAT, q.get('platform'))) S.platform = q.get('platform');
  S.find = q.get('find') || '';
  S.sort = Object.hasOwn(SORTS, q.get('sort')) ? q.get('sort') : 'views';
}
function saveAddress() { try { history.replaceState(null, '', '#' + address()); sessionStorage.setItem('klippin-place', address()); } catch { /* not remembered */ } }

document.addEventListener('click', e => {
  const t = e.target, on = s => t.closest(s);
  let el;
  if(el=on('#chargeDisclosure')){
    const detail=$('#chargeDetail');
    detail.hidden=!detail.hidden;
    el.setAttribute('aria-expanded',String(!detail.hidden));
    return;
  }
  if(el=on('[data-invoice]'))return toast('Simulated download · '+el.dataset.invoice);
  if (el = on(NOTE)) { e.preventDefault(); return noted === el && kept ? closeNote() : openNote(el, true); }
  if (on('[data-retry]')) { signal({ state: 'loading' }); setTimeout(() => signal({ state: 'ready' }), 1400); return; }
  if (on('.skip')) { e.preventDefault(); return $('#view').focus(); }
  if (on('[data-unfind]')) { set({ find: '' }); return $('#find').focus({ preventScroll: true }); }
  if (el = on('[data-plat]')) return set({ platform: S.platform === el.dataset.plat ? 'all' : el.dataset.plat });
  if (el = on('[data-row]')) { const p = el.dataset.row; return set({ pillars: S.pillars.includes(p) ? S.pillars.filter(x => x !== p) : [...S.pillars, p] }); }
  if (el = on('[data-clip]')) { e.preventDefault(); return toast(`Prototype: the post would open on ${el.dataset.clip} in a new tab`); }
  if(el=on('[data-old]')) return toast('Simulated download · '+el.dataset.old);
  if(el=on('[data-peek-export]'))return viewExport(+el.dataset.peekExport);
  if(el=on('[data-layout-clips]'))return chooseClipLayout(el.dataset.layoutClips);
  if(el=on('[data-clip-sort]')){const key=el.dataset.clipSort;set({sort:key});$('[data-clip-sort="'+key+'"]')?.focus({preventScroll:true});return;}
  if(el=on('[data-quick], [data-row-clip]'))return quickClip(Number(el.dataset.quick??el.dataset.rowClip));
  if (el = on('[data-preset]')) { const D = factory(S.factory), r = range(D); return set({ preset: el.dataset.preset, from: iso(D.date(r.a)), to: iso(D.date(r.b)) }); }
  if (el = on('[data-menu]')) return opener === el ? closeMenu() : openMenu(el);
  if (el = on('[data-date]')) return cal && cal.field === el.id ? closeCal(true) : openCal(el.id);
  if (el = on('[data-pick]')) return pickItem(el);
  if (on('#collapse')) { if (!pulled) slim(!$('#app').classList.contains('slim'), true); pulled = false; return; }
  if (on('#pillarBtn, #pillarMore')) { set({ pop: !S.pop, q: '' }); return ($('#pillarQ') || $('#pillarBtn')).focus(); }
  if (el = on('[data-remove]')) return set({ pillars: S.pillars.filter(p => p !== el.dataset.remove) });
  if (on('#reset, [data-reset]')) return set({ ...blank(), pop: false });
  if (el = on('[data-mode]')) { S.mode = el.dataset.mode; $$('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b === el)); return drawChart(); }
  if (el = on('[data-tab]')) {
    S.tab = S.tab===el.dataset.tab ? null : el.dataset.tab;
    if(!S.tab)S.fullColumns=false;
    render();
    if(S.tab && innerWidth<=700)$('#reportSample')?.scrollIntoView({block:'nearest'});
    return;
  }
  if(el=on('[data-columns]')){
    const full=el.dataset.columns==='all';
    if(full===S.fullColumns)return;
    S.fullColumns=full;
    $$('#reportSample [data-columns]').forEach(button=>button.setAttribute('aria-pressed',button===el));
    $('#reportSample .sample-summary').hidden=full;
    $('#reportSample .preview').hidden=!full;
    edges();
    return;
  }
  if (on('#more')) { S.shown += 30; return render(); }
  if (on('#weekly')) { const was = S.weekly; weekly(!was); return toast(was ? 'Weekly email turned off' : 'Weekly email turned on', () => weekly(was)); }
  if(on('#download')) return previewExport();
  if (S.pop && !on('.pop-box')) set({ pop: false, q: '' });
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.pillar) { const p = t.dataset.pillar, at = $('.pop ul').scrollTop; set({ pillars: t.checked ? [...S.pillars, p] : S.pillars.filter(x => x !== p) }); $('.pop').style.animation = 'none'; $('.pop ul').scrollTop = at; const again = $$('[data-pillar]').find(x => x.dataset.pillar === p); if (again) again.focus({ preventScroll: true }); }
});
document.addEventListener('input', e => { if (e.target.id !== 'find') return; S.find = e.target.value; S.shown = 30; clipsView(factory(S.factory), true); saveAddress(); say(heard); });
document.addEventListener('input', e => { if (e.target.id !== 'pillarQ') return; S.q = e.target.value; const at = e.target.selectionStart; $('#filters').innerHTML = filters(factory(S.factory)); const q = $('#pillarQ'); q.focus(); q.setSelectionRange(at, at); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && noted) closeNote(); else if (e.key === 'Escape' && e.target.id === 'find' && S.find) set({ find: '' }); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.pop) { set({ pop: false, q: '' }); $('#pillarBtn').focus(); } });

/* Dropdown keys and closing */
document.addEventListener('keydown', e => {
  if (!opener) { const b = e.target.closest('[data-menu]'); if (b && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); openMenu(b); } return; }
  const list = $$('#menu li'), at = list.indexOf(document.activeElement), go = i => { e.preventDefault(); list[(i + list.length) % list.length].focus(); };
  if (e.key === 'ArrowDown') go(at + 1); else if (e.key === 'ArrowUp') go(at - 1); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(list.length - 1);
  else if ((e.key === 'Enter' || e.key === ' ') && at >= 0) { e.preventDefault(); pickItem(list[at]); }
  else if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); } else if (e.key === 'Tab') closeMenu(true);
  else if (e.key.length === 1) { const hit = list.find(li => li.textContent.trim().toLowerCase().startsWith(e.key.toLowerCase())); if (hit) hit.focus(); }
});
document.addEventListener('pointerdown', e => { if (opener && !e.target.closest('#menu, [data-menu], #tip')) closeMenu(); });
document.addEventListener('mouseover', e => { const li = e.target.closest('#menu li'); if (li) li.focus({ preventScroll: true }); });

/* Side panel: open or icons only, always beside the page. When the window gets narrower, the panel gives way before the page does:
   it collapses at the width where the page would have to rearrange. The first such step is the four figures going two by two, at ROOM.
   Opened by hand on a narrower window, it stays until the next step (filters on a second line, a chart heading that stacks, ...).
   The choice made on a wide window is remembered. At PHONE and under, the menu is a bar at the bottom (dashboard.css). */
const PANEL = 272, ROOM = 960, PHONE = 640;
let wantOpen = true, band = '', shape = '', gaveWayAt = 0, lastWidth = innerWidth, settling;
const bandNow = () => innerWidth <= PHONE ? 'phone' : document.documentElement.clientWidth - PANEL > ROOM ? 'wide' : 'narrow';
/* How many lines each of these blocks takes. A change means the page has rearranged. */
const BLOCKS = '.filters, .stats, .chart-heading, .split, .side, .sums, .sheet-pair, .export, .b-funds, .b-stats, .b-bands, .charge-foot';
const pageShape = () => $$(BLOCKS, $('.sheet')).map(b => [...b.children].map(c => c.getBoundingClientRect()).filter(q => q.width).reduce((n, q, i, all) => n + (i && q.top >= all[i - 1].bottom ? 1 : 0), 1)).join();
const settle = () => { clearTimeout(settling); settling = setTimeout(() => shape = pageShape(), 420); };
function fitPanel() {
  const width = innerWidth, narrower = width < lastWidth, open = !$('#app').classList.contains('slim'), next = bandNow();
  lastWidth = width;
  if (next !== band) { band = next; gaveWayAt = 0; slim(band === 'narrow' || (band === 'wide' && !wantOpen)); return; }
  if (band === 'phone') return;
  if (open && narrower && shape && pageShape() !== shape) { gaveWayAt = width; slim(true); return; }
  if (gaveWayAt && band === 'wide' && wantOpen && width > gaveWayAt + 8) { gaveWayAt = 0; slim(false); return; }
  if (open) shape = pageShape();
}
function slim(on, remember) {
  $('#app').classList.toggle('slim', on);
  const b = $('#collapse'), text = on ? 'Open side panel' : 'Collapse side panel';
  b.setAttribute('aria-expanded', !on); b.setAttribute('aria-label', text); $('.grip b').textContent = on ? 'Open' : 'Close'; $('#tip').hidePopover(); shape = ''; settle();
  if (remember) gaveWayAt = 0;
  if (remember && band === 'wide') wantOpen = !on;
  if (remember && band === 'wide') try { localStorage.setItem('klippin-side-panel', on ? 'icons' : 'open'); } catch { /* not remembered */ }
}
/* The panel's outline. Corners are points with a radius; a radius shrinks when its sides get too short. */
const tab = $('#collapse'), still = matchMedia('(prefers-reduced-motion: reduce)'), n = v => v.toFixed(2);
function rounded(points) {
  const L = points.length, at = i => points[(i + L) % L], len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  return points.map((p, i) => {
    const a = at(i - 1), b = at(i + 1), la = len(p, a), lb = len(p, b);
    const r = Math.min(p[2], la * p[2] / (p[2] + a[2] || 1), lb * p[2] / (p[2] + b[2] || 1));
    const from = [p[0] + (a[0] - p[0]) * r / (la || 1), p[1] + (a[1] - p[1]) * r / (la || 1)], to = [p[0] + (b[0] - p[0]) * r / (lb || 1), p[1] + (b[1] - p[1]) * r / (lb || 1)];
    const turn = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]);
    return `${i ? 'L' : 'M'}${n(from[0])} ${n(from[1])}A${n(r)} ${n(r)} 0 0 ${turn > 0 ? 1 : 0} ${n(to[0])} ${n(to[1])}`;
  }).join('') + 'Z';
}
const R = 28, GAP = 8, mix = (a, b, k) => a + (b - a) * k;
/* Open, the round button sits in a corner cut out of the panel, concentric with it. Collapsed, that corner is one wide sweep and the
   button is a tab tucked behind it. `t` runs from 0 (icons only) to 1 (open) and follows the panel's real width, so the two melt into each other.
   `out` is how far the button has slid out to show its name, `pull` how far it is dragged. */
let out = { at: 0, speed: 0, aim: 0 }, pull = { at: 0, speed: 0, aim: 0 }, moving = false, pullFrom = null, pulled = false;
/* Follow the existing animated grid width. Keep the same spring and pointer
   handlers as the open panel, including the sliding label. */
const railKind='morph';
const dockEl=$('.dock'),skinBody=$('.skin .body'),skinTab=$('.skin .tab'),maskedTab=skinTab.parentNode;
const overTab=skinTab.cloneNode(false);
overTab.setAttribute('class','front-tab');
skinBody.after(overTab);
// The monogram's two contours, in the coordinates of img/monogram.svg.
// Preserve the tip of the play mark as the K opens out into a capsule.
const kShell = [
  [280.79,230.99],[512,-.5],[472,-.5,432,-.5,391.19,-.5],
  [378.69,-.5,366.39,2.56,355.34,8.42],[176.9,103.03],[176.9,37.87],
  [176.91,16.75,159.79,-.37,138.68,-.39],[38.3,-.47],
  [17.15,-.49,0,16.65,0,37.79],[0,428.04],[0,449.17,17.13,466.3,38.26,466.3],
  [138.64,466.3],[159.77,466.3,176.9,449.17,176.9,428.04],[176.9,368.67],
  [344.41,457.49],[355.45,463.34,367.76,466.41,380.26,466.41],
  [424,466.41,468,466.41,512,466.41],[280.43,234.84],[176.91,305.32],
  [122.13,342.62],[110.89,350.27,95.68,342.22,95.68,328.63],[95.68,137.26],
  [95.68,123.68,110.87,115.63,122.11,123.26],[176.91,160.46]
];
const kPlay = [[134.27,172.02],[130.68,169.83,126.08,172.42,126.08,176.62],
  [126.08,232.95],[126.08,289.29],[126.08,293.49,130.68,296.08,134.27,293.88],
  [180.08,265.87],[226.56,237.46],[230,235.36,229.99,230.37,226.56,228.27],[180.09,199.94]];
const caretShape = [[-2,-5.7],[-3.1,-6.8,-4.6,-5.3,-3.5,-4.2],[.7,0],[-3.5,4.2],
  [-4.6,5.3,-3.1,6.8,-2,5.7],[.45,3.25],[2.95,.75],[3.4,.3,3.4,-.3,2.95,-.75],[.45,-3.25]];
function morphPath(source,target,p){
  return source.map((point,i)=>{
    const coords=point.map((v,j)=>n(mix((v-(j%2?233:256))/16,target[i][j],p)));
    return (i===0?'M':point.length===6?'C':'L')+coords.join(' ');
  }).join('')+'Z';
}
const logoGroup=document.createElementNS('http://www.w3.org/2000/svg','g');
logoGroup.setAttribute('class','morph-logo');
logoGroup.innerHTML=`<defs><linearGradient id="kSilver" x2="0" y2="1"><stop stop-color="var(--color-logo-top)"/><stop offset="1" stop-color="var(--color-logo-bottom)"/></linearGradient></defs>
  <path class="k-button"/><path fill="url(#kSilver)"/><path fill="var(--color-logo-play)"/><use href="#i-caret-right" x="-8" y="-8" width="16" height="16" fill="currentColor"/>`;
overTab.after(logoGroup);
const [kBlue,kSilver,kInner]=logoGroup.querySelectorAll('path'),kArrow=logoGroup.querySelector('use');
function drawMonogram(cx,cy,r,extra,p){
  const end=extra+r, c=.552285*r;
  const capsule=[[end,0],[end,0],[end,-c,extra+c,-r,extra,-r],
    [extra,-r,extra,-r,extra,-r],[extra,-r],[extra,-r],[extra,-r,extra,-r,extra,-r],[0,-r],
    [-c,-r,-r,-c,-r,0],[-r,0],[-r,c,-c,r,0,r],[extra,r],
    [extra,r,extra,r,extra,r],[extra,r],[extra,r],[extra,r,extra,r,extra,r],
    [extra+c,r,end,c,end,0],[end,0],[end,0],[end,0],[end,0,end,0,end,0],[end,0],
    [end,0,end,0,end,0],[end,0]];
  logoGroup.setAttribute('transform',`translate(${cx} ${cy})`);
  const shell=morphPath(kShell,capsule,p), symbol=morphPath(kPlay,caretShape,p);
  for(const path of [kBlue,kSilver])path.setAttribute('d',shell);
  kInner.setAttribute('d',symbol);
  kInner.style.opacity=1-p;
  kSilver.style.opacity=1-p;
  kArrow.style.opacity=p;
}

dockEl.dataset.shape=railKind;
maskedTab.style.display='none';
function shapedRail(w,h,t){
  const inset=railKind==='inset',cap=railKind==='cap',morph=railKind==='morph';
  const smooth=v=>{v=Math.max(0,Math.min(v,1));return v*v*(3-2*v)};
  const open=smooth(t), notch=smooth((t-.18)/.82), offset=cap?64*(1-open):0;
  const progress=cap?open:notch;
  const radius=parseFloat(getComputedStyle(dockEl).getPropertyValue('--radius-sheet'));
  const rad=Math.max(0,Math.min(Number.isFinite(radius)?radius:18,(w-(2*R+GAP)*progress)/2,h/2));
  const inside=(R+GAP)*progress, outside=Math.min(R,rad)*progress;
  const shoulder=Math.max(0,R-rad)*progress;
  const cut=inside+outside+shoulder;
  const arc=(r,turn,dx,dy)=>`a${r} ${r} 0 0 ${turn} ${dx} ${dy}`;
  const body=`M0 ${offset+rad}${arc(rad,1,rad,-rad)}H${w-cut-rad}${arc(rad,1,rad,rad)}`+
    (cut>0?`v${shoulder}`+arc(inside,0,inside,inside)+`h${shoulder}`+arc(outside,1,outside,outside):'')+
    `V${h-rad}${arc(rad,1,-rad,rad)}H${rad}${arc(rad,1,-rad,-rad)}Z`;
  skinBody.setAttribute('d',body);
  const reveal=Math.max(0,Math.min(1,out.at));
  const r=mix(morph?22:cap?28:inset?15:16,R,open);
  const cx=mix(morph?37.5-9*reveal:inset||cap?37.5:75,w-R,open)+pull.at-(cap?out.at*6*(1-open):0);
  const cy=mix(morph?38:inset?70:cap?28:36,R,open);
  const extension=out.at*($('.grip b').offsetWidth+mix(morph?1:cap?3:14,4,open));
  const inward=(!inset&&!cap&&!morph)?(1-smooth(t*3)):0;
  const l=cx-r-Math.max(0,pull.at)-inward*extension,right=cx+r+extension*(1-inward);
  overTab.setAttribute('d',rounded([[l,cy-r,r],[right,cy-r,r],[right,cy+r,r],[l,cy+r,r]]));
  if(morph){
    // Use the same spring as the name and follow the panel on click or drag.
    const phase=smooth(Math.max(reveal/.92,t*4,Math.abs(pull.at)/12));
    drawMonogram(cx,cy,r,Math.max(0,extension),phase);
    dockEl.style.setProperty('--wordmark-in',n(smooth((t-.52)/.48)));
  }
  const vars=dockEl.style;
  vars.setProperty('--tab-outline',n(!inset&&!cap&&!morph?4*(1-open):0)+'px');
  vars.setProperty('--cap-offset',n(offset)+'px');
  vars.setProperty('--toggle-x',n(cx+.5-inward*extension)+'px');
  vars.setProperty('--inward',n(inward));
  vars.setProperty('--logo-opacity',n(Math.max(0,1-Math.max(out.at,0)*inward*3)));
  vars.setProperty('--toggle-y',n(cy+.5)+'px');
  vars.setProperty('--toggle-size',n(morph?mix(52,r*2,open):Math.max(36,r*2))+'px');
  vars.setProperty('--toggle-more',n(Math.max(0,extension))+'px');
  $('.grip').style.transform=`translate(${n(cx+.5)}px,${n(cy+.5)}px)`;
  $('.grip b').style.opacity=morph?smooth((reveal-.63)/.37):Math.max(0,out.at*1.6-.6);
}


function drawPanel() {
  const box = $('.dock').getBoundingClientRect(); if (!box.width) return;
  const w = box.width - 1, h = box.height - 1, t = Math.max(0, Math.min(1, (w - 75) / 184)), cut = 2 * R + GAP, set = (q, v) => $(q).setAttribute('d', v);
  if(railKind!=='original')return shapedRail(w,h,t);
  const body = rounded(t > .5 ? [[0, 0, R], [w - cut, 0, R], [w - cut, cut, R + GAP], [w, cut, R], [w, h, R], [0, h, R]] : [[0, 0, R], [w, 0, mix(48, 72, t * 2)], [w, h, R], [0, h, R]]);
  set('.skin .body', body); set('.skin .gap', body); $('.skin .gap').setAttribute('stroke-width', 2 * mix(5, GAP, t));
  const tall = mix(28, 2 * R, t), left = mix(24, w - 2 * R, t) + Math.min(0, pull.at), right = mix(w + 13, w, t) + pull.at + out.at * ($('.grip b').offsetWidth + mix(15, 4, t)), r = tall / 2;
  set('.skin .tab', rounded([[left, 0, r], [right, 0, r], [right, tall, r], [left, tall, r]]));
  const x = mix(w + 1, w - R, t) + pull.at * (t > .5 ? 1 : .6);
  $('.grip').style.transform = `translate(${n(x + .5)}px, ${n(r + .5)}px)`; $('.grip b').style.opacity = Math.max(0, out.at * 1.6 - .6);
}
function spring() {
  moving = false;
  for (const s of [out, pull]) { const unit = s === out ? 40 : 1; s.speed = (s.speed + (s.aim - s.at) * .16) * .72; s.at += s.speed; if (Math.abs(s.speed) * unit > .02 || Math.abs(s.aim - s.at) * unit > .05) moving = true; else { s.at = s.aim; s.speed = 0; } }
  drawPanel(); if (moving) requestAnimationFrame(spring);
}
function slide(s, to) { s.aim = to; if (still.matches) { out.at = out.aim; pull.at = 0; drawPanel(); } else if (!moving) { moving = true; requestAnimationFrame(spring); } }
addEventListener('klippin:radius',drawPanel);
new ResizeObserver(drawPanel).observe($('.dock')); addEventListener('resize', drawPanel);
const showName = () => slide(out, tab.matches(':hover, :focus-visible') && pullFrom === null ? 1 : 0);
for (const type of ['pointerenter', 'pointerleave', 'focus', 'blur']) tab.addEventListener(type, showName);
/* Click the button, or drag it sideways past 40px. */
tab.addEventListener('pointerdown', e => { pullFrom = e.clientX; pulled = false; tab.setPointerCapture(e.pointerId); });
tab.addEventListener('pointermove', e => {
  if (pullFrom === null) return;
  const dx = e.clientX - pullFrom;
  if (Math.abs(dx) > 6) { pulled = true; unhint(); slide(out, 0); slide(pull, Math.max(-12, Math.min(16, dx * .35))); }
  if (Math.abs(dx) > 40 && (dx < 0) !== $('#app').classList.contains('slim')) { slim(dx < 0, true); pullFrom = e.clientX; slide(pull, 0); }
});
for (const type of ['pointerup', 'pointercancel']) tab.addEventListener(type, () => { pullFrom = null; slide(pull, 0); showName(); });
let saved = null; try { saved = localStorage.getItem('klippin-side-panel'); } catch { /* start from the width */ }
wantOpen = saved !== 'icons';
fitPanel(); addEventListener('resize', fitPanel);
/* Hints on the side panel. Collapsed, a round button grows into a pill with its name, drawn over the button so nothing is clipped;
   clicks go through to the button. With a menu, the whole pill is the button and stays while the menu is open. Open, only the factory has one, as a small label beside it. */
const tip = $('#tip'); let hinted = null, closing, mouse = [0, 0], changing = false; // changing: the page is fading to another screen, which looks like the mouse leaving
const unhint = () => {
  if (!hinted || (opener === hinted && tip.matches('.pill'))) return;
  hinted.classList.remove('grown'); hinted = null; clearTimeout(closing);
  if (!tip.matches('.pill') || still.matches) return tip.hidePopover();
  tip.style.width = tip.dataset.from; tip.classList.add('shut'); closing = setTimeout(() => tip.hidePopover(), 160);
};
const hint = t => {
  if (t === hinted || (opener && opener === hinted)) return;
  if (hinted) hinted.classList.remove('grown');
  clearTimeout(closing); hinted = t; tip.hidePopover(); tip.removeAttribute('style'); tip.className = 'tooltip';
  const b = t.getBoundingClientRect();
  if (!t.closest('.slim')) {
    tip.textContent = t.dataset.more || t.dataset.tip; tip.showPopover();
    tip.style.left = b.right + 12 + 'px'; tip.style.top = b.top + b.height / 2 - tip.offsetHeight / 2 + 'px'; return;
  }
  const pic = $('.avatar, svg', t), name = t.matches('.factory') ? $('.game', t).cloneNode(true) : Object.assign(document.createElement('span'), { textContent: t.dataset.tip });
  tip.replaceChildren(pic.cloneNode(true), name); tip.classList.add('pill');
  if (t.matches('[aria-haspopup]:not(:disabled)')) { tip.append($('.i:last-child', t).cloneNode(true)); tip.classList.add('opens'); } // the whole pill opens its menu
  tip.classList.toggle('on', t.matches('[aria-current]')); tip.classList.toggle('ringed', t.matches(':focus-visible'));
  Object.assign(tip.style, { left: b.left + 'px', top: b.top + 'px', height: b.height + 'px', paddingLeft: pic.getBoundingClientRect().left - b.left + 'px' });
  tip.showPopover(); t.classList.add('grown');
  const full = tip.dataset.full = tip.offsetWidth; // from the round button to its full width
  tip.style.width = tip.dataset.from = b.width + 'px'; tip.getBoundingClientRect(); tip.style.width = full + 'px';
};
const over = () => { if (!hinted) return false; const b = hinted.getBoundingClientRect(), [x, y] = mouse, right = tip.matches('.opens') ? b.left + +tip.dataset.full : b.right; return x >= b.left && x <= right && y >= b.top && y <= b.bottom; }; // a screen change can report a leave late, so check the real position
const hintable = e => innerWidth > 640 && e.target.closest('.slim .rail [data-tip]');
$('.dock').addEventListener('mouseover', e => { if (changing) return; const t = hintable(e); if (t && pullFrom === null) hint(t); else if (!over()) unhint(); });
for (const type of ['pointermove', 'pointerdown']) addEventListener(type, e => { mouse = [e.clientX, e.clientY]; if (hinted && tip.matches('.opens') && !hinted.matches(':focus-visible') && !over()) unhint(); }, { passive: true, capture: true });
tip.addEventListener('click', () => { if (hinted) hinted.click(); });
$('.dock').addEventListener('mouseleave', e => { mouse = [e.clientX, e.clientY]; if (!changing && !over()) unhint(); });
$('.dock').addEventListener('focusin', e => { const t = hintable(e); if (t && t.matches(':focus-visible')) hint(t); });
$('.dock').addEventListener('focusout', () => { if (!changing && !over()) unhint(); });
$('.rail').addEventListener('scroll', unhint, { passive: true });
$('.dock').addEventListener('click', e => { if (!e.target.closest('.nav a') && !(e.target.closest('[data-menu]') && tip.matches('.opens'))) unhint(); });
/* The menu is drawn again after a click: keep the pill, now as the selected one. */
new MutationObserver(() => {
  if (!hinted || hinted.isConnected) return;
  const t = $$('.slim .nav a').find(a => a.dataset.tip === hinted.dataset.tip); hinted = t || null;
  if (!t) return tip.hidePopover();
  t.classList.add('grown'); tip.classList.toggle('on', t.matches('[aria-current]')); $('svg', tip).replaceWith($('svg', t).cloneNode(true));
}).observe($('#nav'), { childList: true });

/* Filters stay on top while the page scrolls */
const stick = () => { $('#filters').classList.toggle('stuck', scrollY > 0 && $('#filters').getBoundingClientRect().top <= 0); if (opener) placeMenu(); if (cal) placeCal(); };
addEventListener('scroll', stick, { passive: true });
addEventListener('resize', () => { closeMenu(); closeCal(); stick(); });
new ResizeObserver(() => $('.sheet').style.setProperty('--bar', $('#filters').offsetHeight + 'px')).observe($('#filters')); // the dark fade at the top is as tall as the filters

/* Moving between screens is a short crossfade */
let started = false;
function route() {
  let h = location.hash.slice(1);
  if (!h && !started) try { h = sessionStorage.getItem('klippin-place') || ''; } catch { /* start fresh */ }
  const go = () => { readAddress(h); S.pop = false; S.shown = 30; closeMenu(); closeCal(); render(); scrollTo(0, 0); stick(); };
  if (started && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    changing = true;
    const fade = document.startViewTransition(go), done = () => setTimeout(() => { changing = false; if (hinted && !hinted.matches(':focus-visible') && !over()) unhint(); }, 60);
    fade.ready.catch(() => {}); fade.finished.then(done, done); // a resize skips the fade, which is fine
  } else go();
  started = true;
}
addEventListener('hashchange', route);
let width = 0;
new ResizeObserver(() => { const w = $('#view').clientWidth; if (w !== width) { width = w; if (S.view === 'dashboard') drawChart(); } }).observe($('#view'));
$('.account .avatar').style.setProperty('--dots', dotpress('A'));
status(LIVE);
route();
})();
