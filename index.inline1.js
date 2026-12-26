/* display settings — the same ones as "סדר יום" web (same browser storage), applied before first paint */
var UI_FONTS={"":"","assistant":"Assistant","heebo":"Heebo","rubik":"Rubik","varela":"Varela Round","alef":"Alef","frank":"Frank Ruhl Libre","arial":"Arial","georgia":"Georgia"};
var UI_ACC={indigo:["#4f46e5","#9ea0ff"],teal:["#00796b","#4dd0c0"],green:["#2e7d32","#7fd584"],rose:["#c2185b","#ff8ab4"],orange:["#e65100","#ffa866"],blue:["#1565c0","#7db5f5"],black:["#111827","#e5e7eb"],gray:["#6b7280","#9ca3af"]};
function uiGet(){try{return JSON.parse(localStorage.getItem('ui')||'{}')||{}}catch(e){return {}}}
function uiDark(u){u=u||uiGet();return u.mode==='dark'||(u.mode!=='light'&&window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches)}
function uiApply(){var u=uiGet(),r=document.documentElement;
  if(u.mode==='light'||u.mode==='dark')r.setAttribute('data-mode',u.mode);else r.removeAttribute('data-mode');
  var a=UI_ACC[u.accent];if(a)r.style.setProperty('--accent',a[uiDark(u)?1:0]);else r.style.removeProperty('--accent');
  var f=UI_FONTS[u.font||''];
  if(f&&!/^(Arial|Georgia)$/.test(f)&&!document.getElementById('uiFont'+u.font)){var l=document.createElement('link');l.id='uiFont'+u.font;l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family='+encodeURIComponent(f).replace(/%20/g,'+')+':wght@400;600;700&display=swap';document.head.appendChild(l)}
  r.style.setProperty('--font',f?'"'+f+'",system-ui,sans-serif':'system-ui,-apple-system,"Segoe UI",Arial,sans-serif');
  r.style.setProperty('--z',u.zoom||1);
  var m=document.querySelector('meta[name=theme-color]');if(m)m.content=a?a[0]:'#4f46e5';}
uiApply();
if(window.self!==window.top)document.documentElement.classList.add('embed');
window.addEventListener('storage',function(e){if(e.key==='ui'){uiApply();if(window.uiRender&&document.getElementById('uiModal'))try{uiRender()}catch(x){}}});
