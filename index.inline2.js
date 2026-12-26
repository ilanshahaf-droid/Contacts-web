const LS = localStorage;
const $ = id => document.getElementById(id);
let cfg = JSON.parse(LS.getItem('cfg') || '{}');
// this site's own sign-in, kept only while the tab is open (sessionStorage), never in the storage that all
// the sites on this address share — and separate from סדר יום's, so signing out of one never signs out the other
const SS = sessionStorage;
let sess = JSON.parse(SS.getItem('ct_sess') || 'null');
try{ SS.removeItem('gtok_ct'); }catch(e){}        // the old Google token copy (now kept per tab too)
let contacts = [], calls = [], meta = {}, tasks = [], byNorm = new Map(), byLookup = new Map(), firstCount = new Map();
let tab = LS.getItem('ct_tab') || 'all', tagFilter = null, recentFilter = 'all', cur = null;   // cur = {lookup} or {number}
const SITE_REMINDERS = 'https://ilanshahaf-droid.github.io/Reminders-web/';

// ------------------------------------------------------------------ helpers
function el(tag, cls, html){ const e = document.createElement(tag); if(cls) e.className = cls; if(html !== undefined) e.innerHTML = html; return e; }
function esc(s){ return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function toast(m){ const t = el('div','toast',esc(m)); document.body.appendChild(t); setTimeout(() => t.remove(), 3000); }
function norm(n){ let d = String(n||'').replace(/\D/g,''); if(d.startsWith('972')) d = '0' + d.slice(3); return d.length < 3 ? '' : d.slice(-9); }
function fmtNum(raw){
  const t = String(raw||'').trim().replace(/[\s\-().]/g,'');
  let intl = t.startsWith('+') ? t.slice(1) : t.startsWith('00') ? t.slice(2) : null;
  if(!intl || !/^\d+$/.test(intl)) return String(raw||'').trim();
  const cc2 = ['20','27','30','31','32','33','34','36','39','40','41','43','44','45','46','47','48','49','51','52','53','54','55','56','57','58','60','61','62','63','64','65','66','81','82','84','86','90','91','92','93','94','95','98'];
  const cl = (intl[0]==='1'||intl[0]==='7') ? 1 : cc2.includes(intl.slice(0,2)) ? 2 : 3;
  return '(+' + intl.slice(0,cl) + ') ' + intl.slice(cl);
}
function intl972(n){ let d = String(n||'').replace(/\D/g,''); if(d.startsWith('0')) d = '972' + d.slice(1); return d; }
function jhash(s){ let h = 0; for(const ch of String(s)){ h = (Math.imul(31, h) + ch.charCodeAt(0)) | 0; } return h; }
const COLORS = ['#5C7CFA','#20B486','#EF6A5A','#9775FA','#F4A62A','#339AF0','#E64980','#5C940D'];
function initials(n){ const w = String(n||'').trim().split(/\s+/).filter(x => x && /\p{L}/u.test(x[0])); return (w.length === 0 ? '' : w.length === 1 ? w[0][0] : w[0][0] + w[1][0]).toUpperCase(); }
function avatar(name, key, size){
  const c = COLORS[(jhash(key) & 0x7fffffff) % COLORS.length];
  const ini = initials(name);
  return `<div class="av" style="width:${size}px;height:${size}px;background:${c}2e;color:${c};font-size:${Math.round(size*.38)}px">${ini ? esc(ini) : '👤'}</div>`;
}
const pad = n => String(n).padStart(2,'0');
function hm(t){ const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function dayLabel(t){
  const d = new Date(t), n = new Date(); const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()), b = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  const diff = Math.round((b - a) / 864e5);
  if(diff === 0) return 'היום'; if(diff === 1) return 'אתמול'; if(diff === -1) return 'מחר';
  return d.toLocaleDateString('he-IL', {weekday:'long', day:'numeric', month:'long', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric'});
}
function ago(t){ const m = Math.floor((Date.now() - t) / 60000); if(m < 1) return 'עכשיו'; if(m < 60) return `לפני ${m} דק'`; if(m < 120) return 'לפני שעה'; if(m < 1440) return `לפני ${Math.floor(m/60)} שעות`; if(m < 2880) return 'אתמול'; return `לפני ${Math.floor(m/1440)} ימים`; }
function dur(s){ if(!s) return ''; if(s < 60) return `${s} שנ'`; if(s < 3600) return `${Math.floor(s/60)} דק' ${s%60} שנ'`; return `${Math.floor(s/3600)} שע' ${Math.floor((s%3600)/60)} דק'`; }
const MISSED = [3,4,5];
function typeText(t){ return {1:'שיחה נכנסת',2:'שיחה יוצאת',3:'שיחה שלא נענתה',4:'תא קולי',5:'שיחה שנדחתה',6:'שיחה חסומה'}[t] || 'שיחה'; }
function typeIcon(t){ return MISSED.includes(t) ? '<span class="red">↙</span>' : t === 2 ? '<span class="green">↗</span>' : '<span style="color:var(--sub)">↙</span>'; }
function mentions(c, text){
  const name = (c.name||'').trim(); if(!name || !/\p{L}/u.test(name)) return false;
  const first = name.split(/\s+/)[0];
  const keys = [];
  if(name.length >= 3) keys.push(name);
  if((c.nickname||'').length >= 2) keys.push(c.nickname);
  if(first.length >= 3 && firstCount.get(first) === 1) keys.push(first);
  // "אמא של סהר" is someone else's mother: a family word followed by "של" (not "שלי") isn't this contact
  return keys.some(k => new RegExp('(^|[^\\p{L}])[והלבמש]?' + k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&') + (FAMILY_WORDS.has(k) ? '(?!\\s+של(?:$|[^\\p{L}]))' : '') + '($|[^\\p{L}])', 'u').test(text));
}
const FAMILY_WORDS = new Set(['אמא','אבא','סבא','סבתא','אמי','אבי','אח','אחות','אחי','אחותי','דוד','דודה','בן','בת','הבן','הבת','אשתי','בעלי','גיס','גיסה','חמי','חמותי','הורים','ההורים','סבים','נכד','נכדה','בן דוד','בת דודה']);
function bdayNext(s){
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s) || /^-{1,2}(\d{1,2})-(\d{1,2})/.exec(s); if(!m) return null;
  const y = m.length === 4 ? +m[1] : null, mo = +(m.length === 4 ? m[2] : m[1]), d = +(m.length === 4 ? m[3] : m[2]);
  const now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let nx = new Date(now.getFullYear(), mo-1, d); if(nx < t0) nx = new Date(now.getFullYear()+1, mo-1, d);
  return {days: Math.round((nx - t0)/864e5), age: y && y > 1900 ? nx.getFullYear() - y : null,
    text: d + ' ב' + ['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'][mo-1]};
}

// ------------------------------------------------------------------ Supabase (same sign-in as סדר יום web)
function view(name){ for(const v of ['setup','login','app']) $(v).classList.toggle('hide', v !== name); }
function saveCfg(){ const u = $('cfgUrl').value.trim().replace(/\/+$/,''), k = $('cfgKey').value.trim(); if(!u || !k) return; cfg = {url:u, key:k}; LS.setItem('cfg', JSON.stringify(cfg)); start(); }
function resetCfg(){ LS.removeItem('cfg'); SS.removeItem('ct_sess'); cfg = {}; sess = null; start(); }
async function tokenCall(grant, body){
  const r = await fetch(cfg.url + '/auth/v1/token?grant_type=' + grant, {method:'POST', headers:{apikey:cfg.key,'Content-Type':'application/json'}, body:JSON.stringify(body)});
  if(!r.ok) return null; sess = await r.json(); SS.setItem('ct_sess', JSON.stringify(sess)); return sess;
}
// sign-in opens in a small window (Google can't be shown inside the סדר יום page); it hands the session back here
function googleLogin(){
  const url = cfg.url + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(location.origin + location.pathname);
  const w = window.open(url, 'ctlogin', 'width=520,height=680');      // the window's name tells it, after Google, that it is the sign-in window
  if(!w) location.href = url;
}
window.addEventListener('message', e => {
  if(e.origin !== location.origin || !e.data || e.data.type !== 'ct_sess' || !e.data.sess) return;
  sess = e.data.sess; SS.setItem('ct_sess', JSON.stringify(sess)); start();
});
(function(){
  if(!location.hash.includes('access_token=')) return;
  const q = new URLSearchParams(location.hash.slice(1));
  if(q.get('access_token') && q.get('refresh_token')){
    sess = {access_token:q.get('access_token'), refresh_token:q.get('refresh_token')}; SS.setItem('ct_sess', JSON.stringify(sess));
    // the sign-in window: give the session to the page that opened it, then close
    if(window.opener && window.name === 'ctlogin'){ try{ window.opener.postMessage({type:'ct_sess', sess}, location.origin); window.close(); }catch(e){} }
  }
  history.replaceState(null, '', location.pathname);
})();
async function api(path, opt = {}, retry = true){
  const headers = Object.assign({apikey:cfg.key, Authorization:'Bearer ' + (sess ? sess.access_token : ''), 'Content-Type':'application/json'}, opt.headers || {});
  const r = await fetch(cfg.url + path, {method:opt.method || 'GET', headers, body:opt.body});
  if(r.status === 401 && retry && sess && sess.refresh_token){
    if(await tokenCall('refresh_token', {refresh_token:sess.refresh_token})) return api(path, opt, false);
    sess = null; SS.removeItem('ct_sess');
  }
  return r;
}
async function getJson(path){ const r = await api(path); if(r.status === 401){ start(); throw new Error('auth'); } if(!r.ok) throw new Error(r.status + ' ' + (await r.text()).slice(0,120)); return r.json(); }
function reindex(){
  byNorm = new Map(); byLookup = new Map(); firstCount = new Map();
  contacts.forEach(ct => { byLookup.set(ct.lookup, ct); (ct.phones||[]).forEach(p => { const n = norm(p.n); if(n && !byNorm.has(n)) byNorm.set(n, ct); });
    const f = (ct.name||'').trim().split(/\s+/)[0]; if(f) firstCount.set(f, (firstCount.get(f)||0) + 1); });
}
async function act(kind, payload){
  const r = await api('/rest/v1/ct_actions', {method:'POST', headers:{Prefer:'return=minimal'}, body:JSON.stringify([{kind, payload}])});
  if(!r.ok) toast('השמירה נכשלה');
}
async function patch(table, filter, obj){ await api(`/rest/v1/${table}?${filter}`, {method:'PATCH', headers:{Prefer:'return=minimal'}, body:JSON.stringify(obj)}); }

// ------------------------------------------------------------------ load
let loading = false;
async function load(force){
  if(loading) return; loading = true;
  try{
    const [c, k, m] = await Promise.all([getJson('/rest/v1/ct_contacts?select=*'), getJson('/rest/v1/ct_calls?select=*&order=at.desc&limit=3000'), getJson('/rest/v1/ct_meta?select=key,value')]);
    contacts = c.sort((a,b) => a.name.localeCompare(b.name, 'he')); calls = k; meta = {}; m.forEach(r => meta[r.key] = r.value);
    reindex();
    try{ tasks = await getJson('/rest/v1/rem_tasks?select=id,title,notes,trigger_at,done,deleted&done=eq.false&deleted=eq.false'); }catch(e){ tasks = []; }
    $('syncInfo').textContent = meta.synced ? 'עודכן מהטלפון ' + ago(meta.synced) : 'עוד לא הגיע מידע מהטלפון';
    if(force) toast('עודכן');
    render();
  }catch(e){
    if(e.message !== 'auth') $('list').innerHTML = `<div class="card empty">${String(e.message).includes('ct_') || String(e.message).startsWith('404') ? 'חסרות טבלאות — צריך להריץ את contacts.sql ב-Supabase' : 'הטעינה נכשלה: ' + esc(e.message)}</div>`;
  }finally{ loading = false; }
}

async function start(){
  if(!cfg.url || !cfg.key){ view('setup'); return; }
  if(!sess){ view('login'); return; }
  view('app'); renderTabs(); await load(); gInitSilent();
  clearInterval(window._t); window._t = setInterval(() => load(), 60000);
}

// ------------------------------------------------------------------ list side
/* "טופל" survives a refresh: kept until the phone has synced after it was pressed */
function hlLoad(){ try{ return JSON.parse(localStorage.getItem('ct_handled') || '{}') || {}; }catch(e){ return {}; } }
const handledLocal = { m: hlLoad(),
  has(n){ const t = this.m[n]; if(!t) return false; const synced = Date.parse(meta.synced || 0) || 0; if(synced > t + 5000 || Date.now() - t > 3 * 864e5){ delete this.m[n]; this.save(); return false; } return true; },
  add(n){ this.m[n] = Date.now(); this.save(); },
  save(){ try{ localStorage.setItem('ct_handled', JSON.stringify(this.m)); }catch(e){} } };
function pending(){ return (meta.pending || []).filter(p => !handledLocal.has(p.norm)); }
function renderTabs(){
  const t = $('tabs'); t.innerHTML = '';
  const n = pending().length;
  [['all','אנשי קשר'],['fav','מועדפים'],['recent','אחרונות'],['return','להחזיר' + (n ? `<span class="badge">${n}</span>` : '')]].forEach(([k,l]) => {
    const b = el('button','chip' + (tab === k ? ' on' : ''), l); b.onclick = () => { tab = k; LS.setItem('ct_tab', k); render(); }; t.appendChild(b);
  });
}
function nameOf(call){ const c = byNorm.get(norm(call.number)); return c ? c.name : (call.name || (call.number ? fmtNum(call.number) : 'מספר חסוי')); }
function render(){
  renderTabs();
  const L = $('list'); L.innerHTML = '';
  const q = $('q').value.trim();
  if(q){ L.appendChild(searchList(q)); renderDetail(); return; }
  if(tab === 'return') L.appendChild(returnList());
  else if(tab === 'recent') L.appendChild(recentList());
  else if(tab === 'fav') L.appendChild(favList());
  else L.appendChild(allList());
  renderDetail();
}
function contactRow(c, extra){
  const r = el('div','row' + (cur && cur.lookup === c.lookup ? ' sel' : ''));
  const ph = (c.phones||[])[0];
  r.innerHTML = avatar(c.name, c.lookup, 42) + `<div class="grow"><div class="nm">${esc(c.name || fmtNum(ph?.n))}${c.starred ? ' <span style="color:#F2B01E">★</span>' : ''}</div>
    <div class="mt">${extra || [(c.tags||[]).map(t => '🏷️ ' + esc(t)).join(' '), c.note ? '📝 ' + esc(c.note.split('\n')[0]) : ''].filter(Boolean).join('  ') || (ph ? '<span class="ltr">' + esc(fmtNum(ph.n)) + '</span>' : '')}</div></div>`;
  r.onclick = () => openContact(c.lookup);
  return r;
}
function returnList(){
  const w = el('div'); const list = pending();
  if(!list.length){ w.appendChild(el('div','card empty','אין שיחות שמחכות לך 🎉')); return w; }
  const card = el('div','card');
  list.forEach(p => {
    const c = byNorm.get(p.norm);
    const r = el('div','row' + (cur && ((c && cur.lookup === c.lookup) || cur.number === p.number) ? ' sel' : ''));
    r.innerHTML = avatar(c?.name || '', c?.lookup || p.norm, 42) + `<div class="grow"><div class="nm">${esc(c?.name || p.name || fmtNum(p.number))}</div>
      <div class="mt red">${p.count > 1 ? p.count + ' שיחות שלא נענו' : 'שיחה שלא נענתה'} · ${ago(p.at)}</div></div>`;
    const wa = el('button','btn wa sm','וואטסאפ'); wa.onclick = e => { e.stopPropagation(); openWA(p.number); };
    const done = el('button','btn sm','טופל'); done.onclick = e => { e.stopPropagation(); handledLocal.add(p.norm); act('handled', {number:p.number}); render(); };
    r.append(wa, done);
    r.onclick = () => c ? openContact(c.lookup) : openNumber(p.number);
    card.appendChild(r);
  });
  w.appendChild(card);
  w.appendChild(el('div','mt','<p style="text-align:center">"טופל" מסיר גם בטלפון (בסנכרון הבא שלו)</p>'));
  return w;
}
function recentList(){
  const w = el('div');
  const f = el('div','tabs'); f.style.padding = '0 0 8px';
  [['all','הכל'],['missed','שלא נענו'],['today','היום'],['notes','עם סיכום'],['rec','מוקלטות']].forEach(([k,l]) => {
    const b = el('button','chip sm' + (recentFilter === k ? ' on' : ''), l); b.onclick = () => { recentFilter = k; render(); }; f.appendChild(b); });
  w.appendChild(f);
  let list = calls;
  if(recentFilter === 'missed') list = list.filter(c => MISSED.includes(c.type));
  if(recentFilter === 'today') list = list.filter(c => dayLabel(c.at) === 'היום');
  if(recentFilter === 'notes') list = list.filter(c => c.note);
  if(recentFilter === 'rec') list = list.filter(c => c.rec);
  if(!list.length){ w.appendChild(el('div','card empty','אין שיחות')); return w; }
  let lastDay = null, card = null;
  list.slice(0, 400).forEach(k => {
    const d = dayLabel(k.at);
    if(d !== lastDay){ lastDay = d; w.appendChild(el('div','sec', esc(d))); card = el('div','card'); w.appendChild(card); }
    const c = byNorm.get(norm(k.number));
    const r = el('div','row' + (cur && ((c && cur.lookup === c.lookup) || (!c && cur.number === k.number)) ? ' sel' : ''));
    r.innerHTML = avatar(c?.name || '', c?.lookup || norm(k.number), 40) + `<div class="grow"><div class="nm ${MISSED.includes(k.type) ? 'red' : ''}">${esc(nameOf(k))}</div>
      <div class="mt">${typeIcon(k.type)} ${hm(k.at)}${k.label ? ' · ' + (/^וואטסאפ/.test(k.label) ? '<span style="color:#1FA463;font-weight:600">🟢 ' + esc(k.label) + '</span>' : esc(k.label)) : ''}${k.duration ? ' · ' + dur(k.duration) : ''}${k.rec ? ' · 🎙️' : ''}</div>
      ${k.note ? `<div class="mt">📝 ${esc(k.note.split('\n')[0])}</div>` : ''}</div>`;
    r.onclick = () => c ? openContact(c.lookup) : openNumber(k.number);
    card.appendChild(r);
  });
  return w;
}
function favList(){
  const w = el('div');
  const now = contacts.filter(c => c.birthday).map(c => ({c, b: bdayNext(c.birthday)})).filter(x => x.b && x.b.days <= 14).sort((a,b) => a.b.days - b.b.days);
  if(now.length){ w.appendChild(el('div','sec','🎂 ימי הולדת קרובים')); const card = el('div','card'); now.forEach(x => card.appendChild(contactRow(x.c,
    `<span class="${x.b.days === 0 ? 'red' : ''}">${x.b.days === 0 ? 'היום! 🎉' : x.b.days === 1 ? 'מחר' : 'בעוד ' + x.b.days + ' ימים'} · ${x.b.text}${x.b.age ? ' · ' + x.b.age : ''}</span>`))); w.appendChild(card); }
  const favs = contacts.filter(c => c.starred).sort((a,b) => a.fav_index - b.fav_index || a.name.localeCompare(b.name,'he'));
  w.appendChild(el('div','sec','מועדפים'));
  const card = el('div','card'); favs.forEach(c => card.appendChild(contactRow(c))); if(!favs.length) card.appendChild(el('div','empty','אין מועדפים'));
  w.appendChild(card); return w;
}
function allList(){
  const w = el('div');
  const f = el('div','tabs'); f.style.padding = '0 0 8px';
  const tags = meta.tags || [...new Set(contacts.flatMap(c => c.tags || []))];
  [null, ...tags].forEach(t => { const b = el('button','chip sm' + (tagFilter === t ? ' on' : ''), t === null ? 'הכל' : esc(t)); b.onclick = () => { tagFilter = t; render(); }; f.appendChild(b); });
  w.appendChild(f);
  const list = contacts.filter(c => /\p{L}/u.test(c.name || '') && (!tagFilter || (c.tags||[]).includes(tagFilter)));
  let last = null, card = null;
  list.forEach(c => {
    const ch = (c.name.trim()[0] || '#').toUpperCase(); const L = /[א-ת]/.test(ch) || /[A-Z]/.test(ch) ? ch : '#';
    if(L !== last){ last = L; w.appendChild(el('div','sec', L)); card = el('div','card'); w.appendChild(card); }
    card.appendChild(contactRow(c));
  });
  if(!list.length) w.appendChild(el('div','card empty','אין אנשי קשר'));
  return w;
}
function searchList(q){
  const w = el('div'); const d = q.replace(/\D/g,''); const ql = q.toLowerCase();
  const list = contacts.filter(c => (c.name||'').toLowerCase().includes(ql) || (c.nickname||'').toLowerCase().includes(ql) || (c.note||'').toLowerCase().includes(ql)
    || (c.tags||[]).some(t => t.includes(q)) || (c.emails||[]).some(e => e.a.toLowerCase().includes(ql))
    || (d.length >= 3 && (c.phones||[]).some(p => p.n.replace(/\D/g,'').includes(d) || ('0' + norm(p.n)).includes(d))));
  const card = el('div','card'); list.slice(0, 100).forEach(c => card.appendChild(contactRow(c)));
  if(d.length >= 3){ const seen = new Set(); calls.filter(k => !byNorm.get(norm(k.number)) && k.number.replace(/\D/g,'').includes(d)).forEach(k => {
    if(seen.has(norm(k.number))) return; seen.add(norm(k.number));
    const r = el('div','row', avatar('', norm(k.number), 42) + `<div class="grow"><div class="nm ltr" style="text-align:right">${esc(fmtNum(k.number))}</div><div class="mt">מיומן השיחות · ${dayLabel(k.at)}</div></div>`);
    r.onclick = () => openNumber(k.number); card.appendChild(r); }); }
  if(!card.children.length) card.appendChild(el('div','empty','לא נמצא כלום'));
  w.appendChild(card); return w;
}

// ------------------------------------------------------------------ detail side
function openContact(lookup){ cur = {lookup}; document.body.classList.add('detail-open'); render(); window.scrollTo({top:0}); }
function openNumber(number){ const c = byNorm.get(norm(number)); if(c) return openContact(c.lookup); cur = {number}; document.body.classList.add('detail-open'); render(); window.scrollTo({top:0}); }
function closeDetail(){ cur = null; document.body.classList.remove('detail-open'); render(); }

function openWA(number, text){
  const ph = intl972(number), q = text ? '&text=' + encodeURIComponent(text) : '';
  const touch = /iPad|iPhone|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // iPad / phone: the whatsapp:// scheme does nothing inside the embedded frame, so open the universal link in a new tab (opens the app, or WhatsApp Web)
  if (touch) {
    const url = 'https://wa.me/' + ph + (text ? '?text=' + encodeURIComponent(text) : '');
    toast('פותח וואטסאפ…');
    let w = null; try { w = (window.top || window).open(url, '_blank'); } catch (_) {}
    if (!w) { try { w = window.open(url, '_blank'); } catch (_) {} }
    if (!w) { try { (window.top || window).location.href = url; } catch (_) { location.href = url; } }
    return;
  }
  // the WhatsApp app installed on the computer
  location.href = 'whatsapp://send?phone=' + ph + q;
}
function mailTo(addr, subject){ window.open('https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(addr) + (subject ? '&su=' + encodeURIComponent(subject) : ''), '_blank'); }
function showMenu(anchor, items){
  document.querySelectorAll('.menu').forEach(m => m.remove());
  const m = el('div','menu'); const r = anchor.getBoundingClientRect();
  m.style.top = (r.bottom + window.scrollY + 6) + 'px'; m.style.left = Math.max(8, r.left + window.scrollX) + 'px';
  items.forEach(([label, fn]) => { const d = el('div', '', esc(label)); d.onclick = () => { m.remove(); fn(); }; m.appendChild(d); });
  document.body.appendChild(m);
  setTimeout(() => document.addEventListener('click', function h(e){ if(!m.contains(e.target)){ m.remove(); document.removeEventListener('click', h); } }), 0);
}


/* ---------- edit / delete a contact: shown here at once, written to the phone's contacts on its next sync ---------- */
function editContact(c){
  const m = el('div','modal'); const card = el('div','card'); m.appendChild(card);
  const labelsP = [...new Set(contacts.flatMap(x => (x.phones||[]).map(p => p.l)).filter(Boolean))];
  const labelsE = [...new Set(contacts.flatMap(x => (x.emails||[]).map(e => e.l)).filter(Boolean))];
  card.innerHTML = `<h3 style="margin:0 0 12px">עריכת איש קשר</h3>
    <datalist id="dlP">${labelsP.map(l => `<option value="${esc(l)}">`).join('')}</datalist>
    <datalist id="dlE">${labelsE.map(l => `<option value="${esc(l)}">`).join('')}</datalist>
    <label class="mt">שם</label><input id="eName" class="inp" value="${esc(c.name || '')}">
    <label class="mt">כינוי (למשל "אמא" — כדי שג'מיני יבין)</label><input id="eNick" class="inp" value="${esc(c.nickname || '')}">
    <label class="mt">טלפונים</label><div id="ePh"></div><button class="btn sm" id="ePhAdd">+ מספר</button>
    <label class="mt" style="display:block;margin-top:10px">מיילים</label><div id="eEm"></div><button class="btn sm" id="eEmAdd">+ מייל</button>
    <label class="mt" style="display:block;margin-top:10px">יום הולדת</label><input id="eBd" class="inp ltr" placeholder="1980-05-14" value="${esc(c.birthday || '')}">
    <div class="mt" style="margin-top:12px">השינוי יופיע כאן מיד, ויישמר באנשי הקשר בטלפון בסנכרון הבא שלו.</div>
    <div class="acts" style="margin-top:14px"><button class="btn pri" id="eSave">שמור</button><button class="btn" id="eCancel">ביטול</button></div>`;
  const line = (box, v, l, dl, ph) => { const r = el('div',''); r.style.cssText = 'display:flex;gap:6px;margin-bottom:6px';
    r.innerHTML = `<input class="inp ltr v" style="flex:2" placeholder="${ph}" value="${esc(v)}"><input class="inp l" style="flex:1" list="${dl}" placeholder="סוג" value="${esc(l)}"><button class="btn sm" title="הסר">✕</button>`;
    r.querySelector('button').onclick = () => r.remove(); box.appendChild(r); };
  const P = card.querySelector('#ePh'), E = card.querySelector('#eEm');
  (c.phones||[]).forEach(p => line(P, p.n, p.l||'', 'dlP', '050-0000000')); if(!(c.phones||[]).length) line(P, '', '', 'dlP', '050-0000000');
  (c.emails||[]).forEach(e => line(E, e.a, e.l||'', 'dlE', 'name@mail.com'));
  card.querySelector('#ePhAdd').onclick = () => line(P, '', labelsP[0] || '', 'dlP', '050-0000000');
  card.querySelector('#eEmAdd').onclick = () => line(E, '', '', 'dlE', 'name@mail.com');
  card.querySelector('#eCancel').onclick = () => m.remove();
  m.onclick = e => { if(e.target === m) m.remove(); };
  card.querySelector('#eSave').onclick = async () => {
    const rows = box => [...box.children].map(r => ({v: r.querySelector('.v').value.trim(), l: r.querySelector('.l').value.trim()})).filter(x => x.v);
    const name = card.querySelector('#eName').value.trim();
    if(!name){ alert('צריך שם'); return; }
    const payload = { lookup: c.lookup, name, nickname: card.querySelector('#eNick').value.trim(),
      phones: rows(P).map(x => ({n: x.v, l: x.l})), emails: rows(E).map(x => ({a: x.v, l: x.l})), birthday: card.querySelector('#eBd').value.trim() };
    const btn = card.querySelector('#eSave'); btn.disabled = true; btn.textContent = 'שומר...';
    try{
      await act('edit', payload);
      const row = {name: payload.name, nickname: payload.nickname, phones: payload.phones, emails: payload.emails, birthday: payload.birthday};
      await patch('ct_contacts', 'lookup=eq.' + encodeURIComponent(c.lookup), row);
      Object.assign(c, row); contacts.sort((a,b) => a.name.localeCompare(b.name, 'he')); reindex(); m.remove(); render();
    }catch(e){ btn.disabled = false; btn.textContent = 'שמור'; alert('השמירה נכשלה: ' + e.message); }
  };
  document.body.appendChild(m); card.querySelector('#eName').focus();
}
async function deleteContact(c){
  if(!confirm(`למחוק את "${c.name}"?\nבסנכרון הבא הטלפון ישאל אותך בהתראה אם למחוק — ורק אם תאשר שם הוא יימחק.`)) return;
  try{
    await act('delete', {lookup: c.lookup});
    await api('/rest/v1/ct_contacts?lookup=eq.' + encodeURIComponent(c.lookup), {method:'DELETE', headers:{Prefer:'return=minimal'}});
    contacts = contacts.filter(x => x !== c); reindex(); closeDetail(); render();
  }catch(e){ alert('המחיקה נכשלה: ' + e.message); }
}

function renderDetail(){
  const D = $('detail'); D.innerHTML = '';
  if(!cur){ D.appendChild(el('div','card empty','בחר איש קשר או שיחה כדי לראות את כל המידע')); return; }
  const back = el('button','btn backbtn','→ חזרה'); back.onclick = closeDetail; D.appendChild(back);
  const c = cur.lookup ? byLookup.get(cur.lookup) : null;
  const number = c ? (c.phones||[])[0]?.n || '' : cur.number;
  const nset = new Set(c ? (c.phones||[]).map(p => norm(p.n)).filter(Boolean) : [norm(number)]);
  const hist = calls.filter(k => nset.has(norm(k.number)));
  const name = c ? c.name : fmtNum(number);

  // header + actions
  const head = el('div','card');
  const b = c && c.birthday ? bdayNext(c.birthday) : null;
  head.innerHTML = `<div class="hdr"><div style="display:flex;justify-content:center">${avatar(c?.name || '', c?.lookup || norm(number), 96)}</div>
    <h2>${esc(name)}</h2>${c && number ? `<div class="mt ltr">${esc(fmtNum(number))}</div>` : ''}
    ${c && c.nickname ? `<div class="mt">כינוי: ${esc(c.nickname)}</div>` : ''}
    ${b ? `<div class="mt ${b.days === 0 ? 'red' : ''}">🎂 ${b.text}${b.age ? ' · ' + (b.days === 0 ? 'חוגג/ת היום ' : 'יחגוג/תחגוג ') + b.age : ''}${b.days <= 30 ? ' · ' + (b.days === 0 ? 'היום!' : b.days === 1 ? 'מחר' : 'בעוד ' + b.days + ' ימים') : ''}</div>` : ''}
    ${(meta.spam || []).includes(norm(number)) ? '<div class="red" style="font-weight:700;margin-top:6px">⚠️ המספר סומן כספאם</div>' : ''}</div>`;
  const acts = el('div','acts');
  if(number){
    const tel = el('a','btn tel','📞 התקשר'); tel.href = 'tel:' + number; tel.title = 'נפתח בטלפון דרך "קישור לטלפון" של Windows, אם מחובר'; acts.appendChild(tel);
    const wa = el('button','btn wa','וואטסאפ'); wa.onclick = () => openWA(number); acts.appendChild(wa);
    const tpl = el('button','btn wa','הודעה מוכנה ▾'); tpl.onclick = () => showMenu(tpl, (meta.templates || []).map(t => [t, () => openWA(number, t)])); acts.appendChild(tpl);
  }
  (c?.emails || []).slice(0,1).forEach(e => { const m = el('button','btn ml','✉️ מייל'); m.onclick = () => mailTo(e.a); acts.appendChild(m); });
  head.appendChild(acts);
  if(c){
    const ed = el('div','acts'); ed.style.marginTop = '8px';
    const eb = el('button','btn','✏️ עריכה'); eb.onclick = () => editContact(c);
    const db = el('button','btn','🗑 מחיקה'); db.style.color = 'var(--red,#E5483E)'; db.onclick = () => deleteContact(c);
    ed.append(eb, db); head.appendChild(ed);
  }
  D.appendChild(head);

  const sec = (title, node, extra) => { const s = el('div','dsec'); const h = el('h3', '', `<span>${esc(title)}</span>`); if(extra) h.appendChild(extra); s.appendChild(h); s.appendChild(node); D.appendChild(s); return s; };

  if(c){
    // phones + emails
    const pc = el('div','card');
    (c.phones||[]).forEach(p => { const r = el('div','row', `<div class="grow"><div class="ltr" style="text-align:right;font-size:17px">${esc(fmtNum(p.n))}</div><div class="mt">${esc(p.l||'')}</div></div>`);
      const w2 = el('button','btn wa sm','וואטסאפ'); w2.onclick = e => { e.stopPropagation(); openWA(p.n); }; const t2 = el('a','btn tel sm','חייג'); t2.href = 'tel:' + p.n; r.append(w2, t2); pc.appendChild(r); });
    (c.emails||[]).forEach(e => { const r = el('div','row', `<div class="grow"><div class="ltr" style="text-align:right">${esc(e.a)}</div><div class="mt">${esc(e.l||'')}</div></div>`);
      const m2 = el('button','btn ml sm','כתוב מייל'); m2.onclick = ev => { ev.stopPropagation(); mailTo(e.a); }; r.appendChild(m2); pc.appendChild(r); });
    if(pc.children.length) sec('פרטים', pc);

    // tags
    const tg = el('div','card'); const box = el('div','tags'); tg.appendChild(box);
    const all = [...new Set([...(meta.tags || []), ...(c.tags || [])])];
    all.forEach(t => { const on = (c.tags||[]).includes(t); const b2 = el('button','chip sm' + (on ? ' on' : ''), esc(t));
      b2.onclick = () => { c.tags = on ? c.tags.filter(x => x !== t) : [...(c.tags||[]), t]; saveTags(c); }; box.appendChild(b2); });
    const add = el('button','chip sm','+ חדשה'); add.onclick = () => { const t = prompt('שם התגית'); if(t && t.trim()){ c.tags = [...new Set([...(c.tags||[]), t.trim()])]; meta.tags = [...new Set([...(meta.tags||[]), t.trim()])]; saveTags(c); } };
    box.appendChild(add);
    sec('תגיות', tg);

    // note
    const nc = el('div','card'); const ta = el('textarea'); ta.value = c.note || ''; ta.placeholder = 'מאיפה אני מכיר, על מה עובדים יחד, פרטים שכדאי לזכור...';
    let tmr = 0; ta.oninput = () => { clearTimeout(tmr); tmr = setTimeout(() => { c.note = ta.value; act('note', {lookup:c.lookup, text:ta.value}); patch('ct_contacts', 'lookup=eq.' + encodeURIComponent(c.lookup), {note:ta.value}); }, 900); };
    nc.appendChild(ta); sec('מי זה / הערה אישית', nc);

    // meetings (Google Calendar)
    const mc = el('div','card'); mc.innerHTML = '<div class="empty">…</div>';
    sec('פגישות קרובות (14 יום)', mc);
    loadMeetings(c, mc);

    // tasks from סדר יום
    const tc = el('div','card');
    const mine = tasks.filter(t => mentions(c, (t.title||'') + '\n' + (t.notes||''))).sort((a,b) => (a.trigger_at||9e15) - (b.trigger_at||9e15));
    if(!mine.length) tc.appendChild(el('div','empty','אין משימות פתוחות שמזכירות את ' + esc(c.name)));
    mine.forEach(t => { const late = t.trigger_at && t.trigger_at < Date.now();
      const r = el('div','row', `<span>⏰</span><div class="grow"><div>${esc(t.title)}</div>${t.trigger_at ? `<div class="mt ${late ? 'red' : ''}">${dayLabel(t.trigger_at)} · ${hm(t.trigger_at)}</div>` : ''}</div>`);
      r.onclick = () => window.open(SITE_REMINDERS, '_blank'); tc.appendChild(r); });
    const nt = el('a','btn sm','פתח את סדר יום'); nt.href = SITE_REMINDERS; nt.target = '_blank';
    sec('משימות ב"סדר יום"', tc, nt);

    // Gmail
    const gm = el('div','card'); gm.innerHTML = '<div class="empty">…</div>';
    sec('מיילים אחרונים', gm);
    loadMails(c, gm);
  }

  // call history (with summaries, editable)
  const hc = el('div','card');
  if(!hist.length) hc.appendChild(el('div','empty','אין שיחות ב-60 הימים האחרונים'));
  let lastDay = null;
  hist.slice(0, 120).forEach(k => {
    const d = dayLabel(k.at);
    if(d !== lastDay){ lastDay = d; hc.appendChild(el('div','sec', esc(d))); }
    const r = el('div','row'); r.style.alignItems = 'flex-start';
    r.innerHTML = `<div class="grow"><div style="font-size:18px">${hm(k.at)}</div>
      <div class="mt" style="color:${MISSED.includes(k.type) ? 'var(--red)' : k.type === 2 ? 'var(--green)' : 'var(--sub)'}">${typeIcon(k.type)} ${typeText(k.type)}${k.label ? ' · ' + (/^וואטסאפ/.test(k.label) ? '<span style="color:#1FA463;font-weight:600">🟢 ' + esc(k.label) + '</span>' : esc(k.label)) : ''}${k.duration ? ' · ' + dur(k.duration) : ''}${k.rec ? ' · 🎙️ מוקלטת' : ''}</div>
      ${k.note ? `<div style="white-space:pre-wrap;margin-top:4px;font-size:14px">📝 ${esc(k.note)}</div>` : ''}</div>`;
    const eb = el('button','btn sm', k.note ? 'עריכה' : '+ סיכום');
    eb.onclick = () => editCallNote(k); r.appendChild(eb);
    hc.appendChild(r);
  });
  sec('היסטוריית שיחות', hc);
}
function saveTags(c){
  act('tags', {lookup:c.lookup, tags:c.tags || []});
  patch('ct_contacts', 'lookup=eq.' + encodeURIComponent(c.lookup), {tags:c.tags || []});
  render();
}
function editCallNote(k){
  const m = el('div','modal'); const card = el('div','card');
  card.innerHTML = `<h3 style="margin-top:0">סיכום שיחה · ${esc(nameOf(k))} · ${dayLabel(k.at)} ${hm(k.at)}</h3>`;
  const ta = el('textarea'); ta.value = k.note || ''; ta.style.background = 'var(--bg)'; ta.style.borderRadius = '14px'; ta.style.minHeight = '160px'; card.appendChild(ta);
  const row = el('div','acts'); const ok = el('button','btn pri','שמור'); const cancel = el('button','btn','ביטול');
  ok.onclick = () => { k.note = ta.value; act('callnote', {key:k.key, text:ta.value}); patch('ct_calls', 'key=eq.' + encodeURIComponent(k.key), {note:ta.value}); m.remove(); render(); };
  cancel.onclick = () => m.remove(); row.append(ok, cancel); card.appendChild(row);
  m.appendChild(card); m.onclick = e => { if(e.target === m) m.remove(); }; document.body.appendChild(m); ta.focus();
}

// ------------------------------------------------------------------ Google (Gmail + Calendar), shared client id with סדר יום web
let gTok = null, gExp = 0, gTC = null, calCache = null;
try{ const t = JSON.parse(SS.getItem('gtok_ct') || 'null'); if(t && t.exp > Date.now() + 60000){ gTok = t.t; gExp = t.exp; } }catch(e){}
const G_SCOPES = 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly';
function gOn(){ return gTok && gExp > Date.now(); }
function gLoadLib(){ return new Promise(res => { if(window.google && google.accounts) return res(); const x = document.createElement('script'); x.src = 'https://accounts.google.com/gsi/client'; x.onload = res; document.head.appendChild(x); }); }
async function gClient(){
  if(gTC) return gTC;
  const cid = LS.getItem('gcid'); if(!cid) return null;
  await gLoadLib();
  gTC = google.accounts.oauth2.initTokenClient({client_id:cid, scope:G_SCOPES, callback: r => {
    if(r.error){ if(!gTC._silent) toast('חיבור Google נכשל: ' + r.error); return; }
    gTok = r.access_token; gExp = Date.now() + (r.expires_in || 3600) * 1000 - 60000;
    SS.setItem('gtok_ct', JSON.stringify({t:gTok, exp:gExp})); LS.setItem('gconn_ct', '1'); calCache = null; render();
  }, error_callback: () => {}});
  return gTC;
}
async function gConnect(){ const tc = await gClient(); if(!tc){ openSettings(); toast('צריך Client ID של Google'); return; } tc._silent = false; tc.requestAccessToken(); }
async function gInitSilent(){ if(gOn() || !LS.getItem('gconn_ct')) return; const tc = await gClient(); if(tc){ tc._silent = true; tc.requestAccessToken({prompt:''}); } }
async function gGet(url){ const r = await fetch(url, {headers:{Authorization:'Bearer ' + gTok}}); if(r.status === 401){ gTok = null; SS.removeItem('gtok_ct'); throw new Error('google'); } if(!r.ok){ let msg = ''; try{ const j = await r.json(); msg = (j.error && (j.error.message || j.error.status)) || ''; }catch(e){} const er = new Error('g' + r.status); er.detail = msg; throw er; } return r.json(); }

/* explain why Gmail failed, with the one step that fixes it */
function gmailFix(box, err){
  const d = (err.detail || '').toLowerCase(); box.innerHTML = ''; const e = el('div','empty'); e.style.whiteSpace = 'normal';
  if(/has not been used|is disabled|service_disabled|accessnotconfigured/.test(d)){
    e.innerHTML = 'צריך להפעיל את Gmail API בפרויקט של Google (פעם אחת): לחץ על הכפתור, ובדף שנפתח לחץ <b>Enable</b>. אחר כך רענן כאן.<br><br>';
    const a = el('a','btn pri','הפעל Gmail API ←'); a.href = 'https://console.cloud.google.com/apis/library/gmail.googleapis.com'; a.target = '_blank'; e.appendChild(a);
  } else if(err.message === 'g403'){
    e.innerHTML = 'החיבור ל-Google לא כולל הרשאה לקרוא מיילים. לחץ "חבר מחדש" ובחלון של Google סמן את התיבה של Gmail.<br><br>';
    const b = el('button','btn pri','חבר מחדש'); b.onclick = async () => { const tc = await gClient(); if(tc){ tc._silent = false; tc.requestAccessToken({prompt:'consent'}); } }; e.appendChild(b);
  } else e.textContent = 'לא הצלחתי לקרוא את Gmail' + (err.detail ? ' (' + err.detail + ')' : '');
  box.appendChild(e);
}
function gNeeded(box, what){
  box.innerHTML = ''; const d = el('div','empty');
  d.innerHTML = `כדי לראות ${what} צריך לחבר את Google (Gmail + יומן) פעם אחת<br><br>`;
  const b = el('button','btn pri','חבר Google'); b.onclick = gConnect; d.appendChild(b); box.appendChild(d);
}
async function loadMeetings(c, box){
  if(!gOn()){ gNeeded(box, 'פגישות'); return; }
  try{
    if(!calCache || calCache.at < Date.now() - 600000){
      const list = await gGet('https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader');
      const now = new Date(Date.now() - 3600e3).toISOString(), end = new Date(Date.now() + 14*864e5).toISOString();
      const cals = (list.items || []).filter(x => x.selected !== false).slice(0, 15);
      const res = await Promise.all(cals.map(k => gGet(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(k.id)}/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${now}&timeMax=${end}`).catch(() => ({items:[]}))));
      calCache = {at:Date.now(), items:res.flatMap(r => r.items || [])};
    }
    const mine = calCache.items.filter(e => mentions(c, (e.summary||'') + '\n' + (e.description||''))).map(e => ({e, t: new Date(e.start.dateTime || e.start.date).getTime(), all: !e.start.dateTime}))
      .sort((a,b) => a.t - b.t).slice(0, 6);
    box.innerHTML = '';
    if(!mine.length){ box.appendChild(el('div','empty','אין פגישות קרובות')); return; }
    mine.forEach(({e, t, all}) => {
      const r = el('div','row', `<div class="grow"><div>${esc(e.summary || '')}</div><div class="mt" style="color:var(--amber)">${dayLabel(t)}${all ? '' : ' · ' + hm(t)}${e.location ? ' · ' + esc(e.location) : ''}</div></div>`);
      const ph = (c.phones||[])[0]?.n;
      if(ph){ const rb = el('button','btn wa sm','שלח תזכורת'); rb.onclick = ev => { ev.stopPropagation(); openWA(ph, meetingText(c, t, all)); }; r.appendChild(rb); }
      r.onclick = () => window.open(e.htmlLink, '_blank');
      box.appendChild(r);
    });
  }catch(err){ if(err.message === 'google') gNeeded(box, 'פגישות'); else box.innerHTML = '<div class="empty">לא הצלחתי לקרוא את היומן</div>'; }
}
function meetingText(c, t, all){
  const first = c.name.trim().split(/\s+/)[0]; const d = dayLabel(t);
  return `היי ${first}, מזכיר שנפגשים ${d === 'היום' || d === 'מחר' ? d : 'ב' + d}${all ? '' : ' ב-' + hm(t)}. נתראה!`;
}
async function loadMails(c, box){
  const addrs = (c.emails || []).map(e => e.a);
  if(!addrs.length){ box.innerHTML = '<div class="empty">אין כתובת מייל לאיש הקשר</div>'; return; }
  if(!gOn()){ gNeeded(box, 'מיילים'); return; }
  try{
    const q = addrs.map(a => `from:${a} OR to:${a}`).join(' OR ');
    const l = await gGet('https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=6&q=' + encodeURIComponent(q));
    const msgs = await Promise.all((l.messages || []).map(m => gGet(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`)));
    box.innerHTML = '';
    if(!msgs.length){ box.appendChild(el('div','empty','אין מיילים')); }
    msgs.forEach(m => {
      const h = n => (m.payload.headers.find(x => x.name === n) || {}).value || '';
      const fromMe = !addrs.some(a => h('From').toLowerCase().includes(a.toLowerCase()));
      const a = el('a','mail', `<div style="display:flex;gap:8px"><div class="nm grow">${fromMe ? 'אני: ' : ''}${esc(h('Subject') || '(ללא נושא)')}</div><div class="mt">${dayLabel(+m.internalDate)}</div></div>
        <div class="mt" style="white-space:normal">${esc(m.snippet || '')}</div>`);
      a.href = 'https://mail.google.com/mail/u/0/#all/' + m.threadId; a.target = '_blank'; box.appendChild(a);
    });
    const more = el('a','mail', '<span style="color:var(--accent)">כל המיילים ב-Gmail ←</span>'); more.href = 'https://mail.google.com/mail/u/0/#search/' + encodeURIComponent(q); more.target = '_blank'; box.appendChild(more);
  }catch(err){ if(err.message === 'google') gNeeded(box, 'מיילים'); else gmailFix(box, err); }
}

// ------------------------------------------------------------------ settings
function openSettings(){
  const m = el('div','modal'); const card = el('div','card');
  const tpl = [...(meta.templates || [])];
  card.innerHTML = `<h2 style="margin-top:0">הגדרות</h2>
    <h3>Google (Gmail + יומן)</h3>
    <div class="mt" style="white-space:normal">${gOn() ? '✅ מחובר' : 'לא מחובר'} · משתמש באותו Client ID של גרסת הווב של סדר יום.
      בפעם הראשונה: ב-Google Cloud ← Google Auth Platform ← Data access ← Add scope, להוסיף ‎.../auth/gmail.readonly‎ ו-‎.../auth/calendar.readonly‎.</div>
    <input class="f ltr" id="gcidIn" placeholder="OAuth Web Client ID" value="${esc(LS.getItem('gcid') || '')}">
    <div class="acts" style="justify-content:flex-start"><button class="btn pri" id="gcBtn">${gOn() ? 'חבר מחדש' : 'חבר Google'}</button><button class="btn" id="gdBtn">נתק</button></div>
    <h3>הודעות מוכנות</h3><div class="mt">מסתנכרנות עם הטלפון</div><div id="tplBox"></div>
    <div class="acts" style="justify-content:flex-start"><button class="btn" id="tplAdd">+ הודעה</button><button class="btn pri" id="tplSave">שמור הודעות</button></div>
    <h3>חיבור</h3><div class="mt">${esc(cfg.url || '')}</div>
    <div class="acts" style="justify-content:flex-start"><button class="btn" data-csp-onclick="0">שינוי פרטי החיבור</button><a class="btn" href="${SITE_REMINDERS}" target="_blank">סדר יום (ווב)</a></div>
    <div class="acts"><button class="btn" id="closeS">סגור</button></div>`;
  m.appendChild(card); document.body.appendChild(m);
  const box = card.querySelector('#tplBox');
  const draw = () => { box.innerHTML = ''; tpl.forEach((t, i) => { const r = el('div','', ''); r.style.display = 'flex'; r.style.gap = '6px';
    const inp = el('input','f'); inp.value = t; inp.oninput = () => tpl[i] = inp.value; const del = el('button','btn sm','✕'); del.onclick = () => { tpl.splice(i,1); draw(); }; r.append(inp, del); box.appendChild(r); }); };
  draw();
  card.querySelector('#tplAdd').onclick = () => { tpl.push(''); draw(); };
  card.querySelector('#tplSave').onclick = () => { const l = tpl.map(x => x.trim()).filter(Boolean); meta.templates = l; act('templates', {list:l}); patch('ct_meta','key=eq.templates',{value:l}); toast('נשמר — יגיע לטלפון בסנכרון הבא'); };
  card.querySelector('#gcBtn').onclick = () => { const v = card.querySelector('#gcidIn').value.trim(); if(v){ LS.setItem('gcid', v); gTC = null; } m.remove(); gConnect(); };
  card.querySelector('#gdBtn').onclick = () => { gTok = null; SS.removeItem('gtok_ct'); LS.removeItem('gconn_ct'); m.remove(); render(); };
  card.querySelector('#closeS').onclick = () => m.remove();
  m.onclick = e => { if(e.target === m) m.remove(); };
}

// ------------------------------------------------------------------ display settings window
function uiSet(o){ const u = uiGet(); Object.assign(u, o); LS.setItem('ui', JSON.stringify(u)); uiApply(); uiRender(); }
function uiOpen(){
  const m = el('div','modal'); m.id = 'uiModal'; const card = el('div','card');
  card.innerHTML = `<h2 style="margin-top:0">תצוגה</h2>
    <div class="mt" style="white-space:normal">אותן הגדרות כמו בגרסת הווב של סדר יום — שינוי כאן משנה גם שם.</div>
    <div class="uirow">גופן</div><div class="chips" id="uiFonts"></div>
    <div class="uirow">גודל טקסט</div>
    <div style="display:flex;align-items:center;gap:10px"><button class="btn" data-csp-onclick="1">−</button><span id="uiZ" style="min-width:48px;text-align:center"></span><button class="btn" data-csp-onclick="2">+</button><button class="btn" data-csp-onclick="3">איפוס</button></div>
    <div class="uirow">מצב תצוגה</div><div class="chips" id="uiModes"></div>
    <div class="uirow">צבע ראשי</div><div class="chips" id="uiAcc"></div>
    <div class="acts"><button class="btn pri" data-csp-onclick="4">סגור</button><button class="btn" data-csp-onclick="5">איפוס הכול</button></div>`;
  m.appendChild(card); m.onclick = e => { if(e.target === m) m.remove(); }; document.body.appendChild(m); uiRender();
}
function uiZoom(d){ const z = Math.round(((uiGet().zoom || 1) + d) * 10) / 10; uiSet({zoom: Math.min(1.6, Math.max(.7, z))}); }
function uiRender(){
  if(!$('uiFonts')) return;
  const u = uiGet();
  const h = (id, items, cur, fn) => { const d = $(id); d.innerHTML = ''; items.forEach(it => { const b = el('button','chip' + (it[0] === cur ? ' on' : ''), esc(it[1])); if(it[2]) b.style.fontFamily = it[2]; b.onclick = () => fn(it[0]); d.appendChild(b); }); };
  h('uiFonts', [["","ברירת מחדל"],["assistant","Assistant","Assistant"],["heebo","Heebo","Heebo"],["rubik","Rubik","Rubik"],["varela","Varela Round",'"Varela Round"'],["alef","Alef","Alef"],["frank","Frank Ruhl (סריף)",'"Frank Ruhl Libre"'],["arial","Arial","Arial"],["georgia","Georgia","Georgia"]], u.font || '', v => uiSet({font:v}));
  h('uiModes', [["","לפי המכשיר"],["light","בהיר"],["dark","כהה"]], u.mode || '', v => uiSet({mode:v}));
  const d = $('uiAcc'); d.innerHTML = '';
  [["","#4f46e5","ברירת מחדל"]].concat(Object.keys(UI_ACC).map(k => [k, UI_ACC[k][uiDark(u) ? 1 : 0], k])).forEach(it => {
    const b = el('button','sw' + ((u.accent || '') === it[0] ? ' on' : '')); b.style.background = it[1]; b.title = it[2]; b.onclick = () => uiSet({accent:it[0]}); d.appendChild(b); });
  $('uiZ').textContent = Math.round((u.zoom || 1) * 100) + '%';
}

start();
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
