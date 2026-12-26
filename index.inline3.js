/* the סדר יום tabs open here, inside this window (same site: same login and display settings) */
const RW = 'https://ilanshahaf-droid.github.io/Reminders-web/';
function navMark(t){ document.querySelectorAll('.appbar a').forEach(a => a.classList.toggle('on', a.dataset.t === t)); }
function rwFit(){ const f = document.getElementById('rwFrame'); if(f && !document.getElementById('rwView').classList.contains('hide')) f.style.height = Math.max(400, innerHeight - f.getBoundingClientRect().top - 4) + 'px'; }
function goRw(t){
  document.getElementById('app').classList.add('away'); navMark(t);
  const v = document.getElementById('rwView'); v.classList.remove('hide');
  let f = document.getElementById('rwFrame');
  if(!f){ f = document.createElement('iframe'); f.id = 'rwFrame'; f.title = 'סדר יום'; f.src = RW + '?tab=' + t; v.appendChild(f); addEventListener('resize', rwFit); }
  else { try{ f.contentWindow.setTab(t); }catch(e){ f.src = RW + '?tab=' + t; } }
  requestAnimationFrame(rwFit); return false;
}
function goCt(){ document.getElementById('app').classList.remove('away'); document.getElementById('rwView').classList.add('hide'); navMark('ct'); return false; }
