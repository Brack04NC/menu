/* Interaction regression tests. Native layout and mobile gestures require real-device QA. */
const test=require('node:test'),assert=require('node:assert/strict'),{load}=require('./helpers/dom.cjs');
const site=require('../config/site.json');
const beforeLunch='2026-10-06T10:29:00Z';
test('dish deep links show both alias languages directly below the action buttons',async()=>{
 for(const [lang,query,id,other,alias] of [
  ['it','roasted eggplant','melanzana','en','Roasted eggplant'],
  ['en','pasta al ragu','tagliatelle','it','Pasta al ragù']
 ]){
  const {dom,$}=await load(lang,'?q='+encodeURIComponent(query)+'&dish='+id);try{
   assert.equal($('.lm-card').dataset.item,id);assert.equal($('#lm-dish-dialog').open,true);
   const aliases=$('#lm-dish-dialog .lm-dish-aliases'),rows=[...aliases.querySelectorAll('[lang]')];
   assert.ok(aliases.previousElementSibling.matches('.lm-detail-actions'));
   assert.deepEqual(rows.map(row=>row.lang),[lang,other]);assert.ok(rows[1].textContent.includes(alias));
   assert.equal($('.lm-card .lm-match').textContent,lang==='it'?'Trovato con un nome alternativo':'Found by an alternative name');
  }finally{dom.window.close();}
 }
});
test('search and sort remain global in the DOM, including a filter changed before the search debounce',async()=>{
 const {dom,w,$,$$,change,click}=await load();try{
  const input=$('[data-field="query"]');input.value='verdure';input.dispatchEvent(new w.Event('input',{bubbles:true}));change('[data-field="maxPrice"]','10');
  assert.equal(w.LumeMenuInstance.getState().query,'verdure');assert.equal($$('.lm-card')[0].dataset.item,'verdure');assert.ok($('.lm-card-category'));
  click('[data-action="reset"]');change('[data-field="sort"]','price-asc');assert.equal($$('.lm-card')[0].dataset.item,'caffe');
  change('[data-field="sort"]','price-desc');assert.equal($$('.lm-card')[0].dataset.item,'menu-casa');
  click('[data-action="reset"]');assert.equal($$('.lm-menu-section').length,8);
 }finally{dom.window.close();}
});
test('a pause after a space never joins words in the search field',async()=>{
 const {dom,w,$,$$,clock}=await load('it','?mode=table',{now:beforeLunch});
 try{
  const input=$('[data-field="query"]');
  const type=text=>{
   input.value+=text;
   input.dispatchEvent(new w.Event('input',{bubbles:true}));
   clock.advance(140);
  };
  input.focus();
  type('pasta ');
  assert.equal(input.value,'pasta ');
  assert.equal(w.LumeMenuInstance.getState().query,'pasta');
  type('al ragù');
  assert.equal(input.value,'pasta al ragù');
  assert.deepEqual($$('.lm-card').map(card=>card.dataset.item),['tagliatelle']);
  const url=new URL(w.location.href);
  assert.equal(url.searchParams.has('q'),false);
  assert.equal(new URLSearchParams(url.hash.slice('#lume?'.length)).get('q'),'pasta al ragù');
  $('.lm-skip').click();
  assert.equal(w.document.activeElement,$('#lm-content'));
  assert.equal(new URL(w.location.href).hash,url.hash);
  $('[data-action="clear-search"]').click();
  assert.equal(input.value,'');
 }finally{dom.window.close();}
});
test('Back and Forward restore a nested dish view and the exact opening link',async()=>{
 const {dom,w,$}=await load();
 try{
  const selector='[data-item="menu-casa"] .lm-detail-link',opener=$(selector);
  const travel=method=>new Promise(resolve=>{
   w.addEventListener('popstate',resolve,{once:true});
   w.history[method]();
  });
  opener.focus();
  opener.click();
  const scroll=$('.lm-dish-scroll'),course=()=>scroll.querySelector('[data-dish="tiramisu"]');
  scroll.scrollTop=920;
  course().focus();
  course().click();
  assert.match($('#lm-dish-title').textContent,/tiramisù/i);
  await travel('back');
  assert.equal($('#lm-dish-title').textContent,'Menù della casa');
  assert.equal(scroll.scrollTop,920);
  assert.equal(w.document.activeElement,course());
  await travel('forward');
  assert.match($('#lm-dish-title').textContent,/tiramisù/i);
  await travel('back');
  await travel('back');
  assert.equal($('#lm-dish-dialog').open,false);
  assert.equal(w.document.activeElement,$(selector));
  assert.notEqual($(selector),opener);
 }finally{dom.window.close();}
});
test('suspended featured dish has no actionable references and its deep link is cleared',async()=>{
 const {dom,w,$,$$}=await load('it','?dish=tagliatelle',{now:'2026-10-06T11:00:00Z',mutate:payload=>payload.menu.items.find(i=>i.id==='tagliatelle').status='suspended'});try{
  assert.equal($('.lm-feature'),null);assert.equal($$('[data-dish="tagliatelle"]').length,0);assert.equal($('.lm-card[data-item="tagliatelle"]'),null);assert.equal($('#lm-dish-dialog').open,false);assert.ok(!new URL(w.location.href).searchParams.has('dish'));
  assert.ok($('.lm-card[data-item="menu-casa"]').textContent.includes('Non disponibile'));
 }finally{dom.window.close();}
});
test('minute boundary refreshes set-menu cards and an open detail without losing focus or scroll',async()=>{
 const {dom,w,$,click,clock}=await load('it','',{now:beforeLunch});try{
  click('[data-dish="menu-pranzo"]');assert.ok($('#lm-dish-dialog .lm-status').textContent.includes('Fuori orario'));
  const scroll=$('.lm-dish-scroll');scroll.scrollTop=180;$('#lm-dish-dialog [data-action="share"]').focus();
  clock.advance(60050);assert.equal($('#lm-dish-dialog .lm-status'),null);assert.equal($('.lm-card[data-item="menu-pranzo"] .lm-status'),null);assert.equal(scroll.scrollTop,180);assert.equal(w.document.activeElement.dataset.action,'share');
  clock.advance(2*60*60*1000);assert.ok($('#lm-dish-dialog .lm-status').textContent.includes('Fuori orario'));assert.equal(scroll.scrollTop,180);assert.equal(w.document.activeElement.dataset.action,'share');
 }finally{dom.window.close();}
});

test('reset and availability refresh keep keyboard focus in the reading flow',async()=>{
 const {dom,w,$,clock}=await load('it','',{now:'2026-11-27T11:29:50Z'});
 try{
  $('[data-diet="vegan"]').click();
  const reset=$('.lm-active-filters [data-action="reset"]');
  reset.focus();reset.click();
  assert.equal(w.document.activeElement,$('[data-action="search-filters"]'));
  const selector='[data-item="burrata"] .lm-detail-link',detail=$(selector);
  detail.focus();
  assert.ok($('[data-item="menu-pranzo"] .lm-status'));
  clock.advance(12000);
  assert.equal($('[data-item="menu-pranzo"] .lm-status'),null);
  assert.notEqual($(selector),detail);
  assert.equal(w.document.activeElement,$(selector));
 }finally{dom.window.close();}
});

test('a card hidden at the end of its schedule returns keyboard focus to filters',async()=>{
 const {dom,w,$,clock}=await load('it','',{now:'2026-11-27T13:29:50Z',mutate:payload=>{payload.site.features.showUnavailable=false;}});
 try{
  $('[data-item="menu-pranzo"] .lm-detail-link').focus();
  clock.advance(12000);
  assert.equal($('[data-item="menu-pranzo"]'),null);
  assert.equal(w.document.activeElement,$('[data-action="search-filters"]'));
 }finally{dom.window.close();}
});

test('language navigation retains table mode and supported filter state',async()=>{
 const {dom,w,$}=await load('en','?mode=table&category=vini&wine=white&basis=glass&max=12.9&available=1&sort=price-asc&exclude=7&unrelated=1');
 try{
  assert.ok($('#lume-menu').classList.contains('lm-compact'));
  const other=new URL($('[data-language="it"]').href),active=new URL($('[data-language="en"]').href),brand=new URL($('.lm-brand').href);
  assert.equal(other.pathname,'/menu/');
  assert.equal(active.pathname,'/menu/en/');
  assert.equal(brand.pathname,'/menu/en/');
  assert.equal(brand.searchParams.get('mode'),'table');
  assert.deepEqual(Object.fromEntries(other.searchParams),{mode:'table',category:'vini',wine:'white',basis:'glass',max:'12.9',sort:'price-asc',available:'1'});
  assert.equal(other.hash,'#lume?exclude=7');
  assert.equal(active.search,other.search);
  assert.equal(active.hash,other.hash);
  assert.equal($('.lm-allergens-trigger').getAttribute('aria-label'),'Allergen guide');
  assert.equal($('[data-action="search-filters"]').getAttribute('aria-label'),'Filters');
  assert.equal($('[data-field="maxPrice"]').validity.valid,true);
 }finally{dom.window.close();}
});

test('clearing device data removes the favorites filter from the URL used on reload',async()=>{
 const {dom,w,$$,click}=await load('it','?favorites=1&mode=table');
 let search;
 try{
  assert.equal($$('.lm-card').length,0);
  click('[data-action="privacy"]');click('[data-action="clear-device"]');
  assert.equal($$('.lm-card').length,27);
  search=new URL(w.location.href).search;
  assert.equal(search,'?mode=table');
 }finally{dom.window.close();}
 const reloaded=await load('it',search);
 try{assert.equal(reloaded.$$('.lm-card').length,27);}finally{reloaded.dom.window.close();}
});

test('interactive printing includes scheduled entries hidden by runtime availability and restores the display',async()=>{
 const {dom,w,$}=await load('it','',{now:'2026-11-27T11:29:50Z',mutate:payload=>{payload.site.features.showUnavailable=false;}});
 try{
  const first=$('.lm-card');
  assert.equal($('[data-item="menu-pranzo"]'),null);
  w.dispatchEvent(new w.Event('beforeprint'));
  assert.ok($('[data-item="menu-pranzo"] .lm-fallback-details').open);
  w.dispatchEvent(new w.Event('beforeprint'));
  w.dispatchEvent(new w.Event('afterprint'));
  assert.equal($('[data-item="menu-pranzo"]'),null);
  assert.equal($('.lm-card'),first);
 }finally{dom.window.close();}
});
test('hidden schedules restore the hero when service starts, and returning to the page refreshes availability',async()=>{
 const {dom,w,$,clock}=await load('it','',{now:beforeLunch,mutate:payload=>{payload.site.features.showUnavailable=false;payload.menu.items.find(i=>i.id==='tagliatelle').schedule=payload.menu.fixedMenus.find(i=>i.id==='menu-pranzo').schedule;}});try{
  assert.equal($('.lm-feature'),null);assert.equal($('.lm-card[data-item="tagliatelle"]'),null);
  w.dispatchEvent(new w.Event('pagehide'));assert.equal(clock.pending(),0);clock.advance(61000);assert.equal($('.lm-feature'),null);
  w.dispatchEvent(new w.Event('pageshow'));assert.ok($('.lm-feature'));assert.ok($('.lm-card[data-item="tagliatelle"]'));assert.equal(clock.pending(),1);
  let hidden=true;Object.defineProperty(w.document,'hidden',{configurable:true,get:()=>hidden});w.document.dispatchEvent(new w.Event('visibilitychange'));assert.equal(clock.pending(),0);clock.advance(2*60*60*1000);
  hidden=false;w.document.dispatchEvent(new w.Event('visibilitychange'));assert.equal($('.lm-feature'),null);assert.equal($('.lm-card[data-item="tagliatelle"]'),null);assert.equal(clock.pending(),1);
 }finally{dom.window.close();}
});
test('copy fallback appears in the active dialog when clipboard is missing or denied',async()=>{
 for(const denied of [false,true]){
  const {dom,w,$,$$,click}=await load('it','?category=vini&dish=conero');try{
   if(denied)Object.defineProperty(w.navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw new Error('Permission denied');}}});
   click('#lm-dish-dialog [data-action="share"]');await new Promise(r=>setImmediate(r));
   const label=$('#lm-dish-dialog .lm-copy-fallback'),input=label.querySelector('input');assert.equal(label.hidden,false);assert.equal(w.document.activeElement,input);assert.equal(input.selectionStart,0);assert.equal(input.selectionEnd,input.value.length);
   assert.equal(input.value,new URL(site.menuPath+'?dish=conero',site.baseUrl).href);assert.ok($$('.lm-fallback-details .lm-copy-fallback').every(x=>x.hidden));
  }finally{dom.window.close();}
 }
});
test('language links keep private filters in fragments and sharing a dish copies only the canonical link',async()=>{
 const {dom,w,$,click}=await load('en','?mode=table&category=vini&q=verdicchio&exclude=1&dish=verdicchio');
 try{
  const original=new URL(w.location.href),link=new URL($('[data-language="it"]').href);
  for(const url of [original,link]){
   assert.equal(url.searchParams.has('q'),false);
   assert.equal(url.searchParams.has('exclude'),false);
   assert.equal(url.hash,'#lume?q=verdicchio&exclude=1');
  }
  let copied;
  Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async url=>{copied=url;}}});
  click('#lm-dish-dialog [data-action="share"]');
  assert.equal(copied,new URL(site.menuPath+'en/?dish=verdicchio',site.baseUrl).href);
 }finally{dom.window.close();}
});
test('successful clipboard copy confirms the active dish and a late failure never changes another dish',async()=>{
 const {dom,w,$,click}=await load('it','?dish=conero');try{
  let copied='';Object.defineProperty(w.navigator,'clipboard',{configurable:true,value:{writeText:async value=>{copied=value;}}});click('#lm-dish-dialog [data-action="share"]');await new Promise(r=>setImmediate(r));
  assert.equal(new URL(copied).searchParams.get('dish'),'conero');assert.ok($('#lm-dish-dialog [data-action="share"]').textContent.includes('Link copiato'));assert.equal($('#lm-dish-dialog .lm-copy-fallback').hidden,true);
  let fail;w.navigator.clipboard.writeText=()=>new Promise((resolve,reject)=>fail=reject);click('#lm-dish-dialog [data-action="share"]');click('#lm-dish-dialog [data-dish="tagliatelle"]');fail(new Error('Permission denied'));await new Promise(r=>setImmediate(r));
  assert.ok($('#lm-dish-title').textContent.includes('Tagliatelle'));assert.equal($('#lm-dish-dialog .lm-copy-fallback').hidden,true);
 }finally{dom.window.close();}
});
test('landing-page module keeps external controls, theme and body scroll styles intact',async()=>{
 const {dom,w,$,click}=await load('it','',{module:true});try{
  const body=w.document.body,background=body.style.backgroundColor;click('#host-button');assert.equal($('#lume-menu').dataset.theme,'light');
  w.LumeMenuInstance.setTheme('dark');assert.equal($('#lume-menu').dataset.theme,'dark');assert.equal(body.style.backgroundColor,background);assert.equal(w.document.documentElement.style.colorScheme,'');
  click('[data-dish="burrata"]');assert.equal(body.style.overflow,'hidden');click('#lm-dish-dialog [data-close]');await new Promise(r=>setTimeout(r,40));assert.equal(body.style.overflow,'auto');assert.ok($('#host-header'));assert.ok($('#host-footer'));
  assert.deepEqual(Array.from(w.LumeMenuInstance.getState().favorites),[]);
 }finally{dom.window.close();}
});

test('module navigation preserves the landing URL and its history entries',async()=>{
 const query='?q=orari&category=eventi&sort=recenti&ref=home&mode=table&dish=pane#contatti';
 const landingState={route:{id:42},dish:'host detail',lumeDetail:null};
 const {dom,w,$,$$,click}=await load('it',query,{module:true,historyState:landingState});
 const href=w.location.href;
 const traverse=method=>new Promise(resolve=>{
  w.addEventListener('popstate',resolve,{once:true});
  w.history[method]();
 });
 try{
  assert.equal(w.location.search+w.location.hash,query);
  assert.deepEqual(w.history.state,landingState);
  assert.equal($('#lume-menu').classList.contains('lm-compact'),false);
  assert.equal($$('#lm-dish-dialog[open]').length,0);
  assert.equal($$('.lm-card').length,27);

  click('.lm-category-list [data-category="antipasti"]');
  assert.equal($$('.lm-card').length,3);
  assert.equal(w.location.href,href);
  assert.equal(w.history.state.route.id,42);
  assert.equal(w.history.state.dish,'host detail');
  assert.equal(w.history.state.lumeDetail,null);
  const saved=w.history.state;
  const fresh=await load('it',query,{module:true,historyState:saved});
  try{
   assert.equal(fresh.$$('.lm-card').length,3);
   assert.equal(fresh.w.location.href,href);
  }finally{fresh.dom.window.close();}

  click('[data-dish="burrata"]');
  assert.equal($('#lm-dish-dialog').open,true);
  assert.equal(w.location.href,href);
  assert.equal(new URL($('[data-language="en"]').href).searchParams.get('dish'),'burrata');
  await traverse('back');
  assert.equal($('#lm-dish-dialog').open,false);
  assert.equal($$('.lm-card').length,3);
  await traverse('back');
  assert.deepEqual(w.history.state,landingState);
  assert.equal($$('.lm-card').length,27);
  await traverse('forward');
  assert.equal($$('.lm-card').length,3);
  assert.equal(w.location.href,href);

  const changed=new Promise(resolve=>w.addEventListener('hashchange',resolve,{once:true}));
  w.location.hash='orari';
  await changed;
  assert.equal(w.location.hash,'#orari');
  assert.equal($$('.lm-card').length,3);
  assert.equal(w.location.search,query.split('#')[0]);
 }finally{dom.window.close();}
});

test('module dialog close recovers body focus without overriding a host control',async()=>{
 const {dom,w,$,click}=await load('it','#orari',{module:true});
 const opener='#lm-item-burrata .lm-card-title a';
 async function closeAndRestore(changeFocus){
  $(opener).focus();
  click(opener);
  const settled=new Promise(resolve=>{
   w.addEventListener('popstate',()=>{
    changeFocus();
    w.requestAnimationFrame(resolve);
   },{once:true});
  });
  click('#lm-dish-dialog [data-close]');
  await settled;
 }
 try{
  await closeAndRestore(()=>w.document.activeElement.blur());
  assert.equal(w.document.activeElement,$(opener));
  await closeAndRestore(()=>$('#host-button').focus());
  assert.equal(w.document.activeElement,$('#host-button'));
  assert.equal(w.location.hash,'#orari');
 }finally{dom.window.close();}
});

test('module navigation returns to a primitive or null host history entry',async()=>{
 for(const historyState of [null,'host route']){
  const {dom,w,click}=await load('it','#contatti',{module:true,historyState});
  try{
   assert.equal(w.history.state,historyState);
   w.history.replaceState(historyState,'','#orari');
   click('.lm-category-list [data-category="antipasti"]');
   const [menuHistory]=Object.values(w.history.state);
   assert.equal(menuHistory.hostState,historyState);
   assert.equal(w.location.hash,'#orari');
   const restored=new Promise(resolve=>w.addEventListener('popstate',resolve,{once:true}));
   w.history.back();
   await restored;
   assert.equal(w.history.state,historyState);
   assert.equal(w.LumeMenuInstance.getState().category,'all');
  }finally{dom.window.close();}
 }
});
