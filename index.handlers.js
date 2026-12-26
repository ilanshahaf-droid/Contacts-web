// Event handlers that used to be written inside the HTML (on...="..."), moved here so the page can forbid inline code.
// Static ones are bound by data-csp-h; ones in HTML that scripts build later are bound by their exact code text (table T).
(function(){
var H = [
  function(event){ saveCfg() },
  function(event){ googleLogin() },
  function(event){ resetCfg();return false },
  function(event){ return goRw('diary') },
  function(event){ return goRw('rem') },
  function(event){ return goRw('notes') },
  function(event){ return goRw('docs') },
  function(event){ return goCt() },
  function(event){ render() },
  function(event){ load(true) },
  function(event){ uiOpen() },
  function(event){ openSettings() },
];
var T = [
  function(event){ resetCfg() },
  function(event){ uiZoom(-0.1) },
  function(event){ uiZoom(0.1) },
  function(event){ uiSet({zoom:1}) },
  function(event){ document.getElementById('uiModal').remove() },
  function(event){ localStorage.removeItem('ui');uiApply();uiRender() },
];
function wrap(el, f){ return function(e){ if(f.call(el, e) === false) e.preventDefault(); }; }
function bind(el){ (el.getAttribute("data-csp-h")||"").split(" ").forEach(function(p){ if(!p) return; var i=p.indexOf(":");
  el.addEventListener(p.slice(0,i), wrap(el, H[+p.slice(i+1)])); }); el.removeAttribute("data-csp-h"); }
function fix(el){ if(el.hasAttribute && el.hasAttribute("data-csp-h")) bind(el);
  for(var i = el.attributes ? el.attributes.length - 1 : -1; i >= 0; i--){ var a = el.attributes[i];
    if(a.name.slice(0,11) === "data-csp-on"){ var f = T[+a.value]; el.removeAttribute(a.name); if(f) el.addEventListener(a.name.slice(11), wrap(el, f)); } } }
function sweep(root){ fix(root); if(root.querySelectorAll) root.querySelectorAll("*").forEach(fix); }
new MutationObserver(function(ms){ ms.forEach(function(m){ m.addedNodes.forEach(function(n){ if(n.nodeType === 1) sweep(n); });
  if(m.type === "attributes" && m.target.nodeType === 1) fix(m.target); }); }).observe(document.documentElement, { childList: true, subtree: true });
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", function(){ sweep(document.documentElement); }); else sweep(document.documentElement);
})();
