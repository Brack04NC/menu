/* Interaction regression tests. Native layout and mobile gestures require real-device QA. */
const test=require('node:test'),assert=require('node:assert/strict'),{load}=require('./helpers/dom.cjs');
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
   assert.equal(new URL(input.value).searchParams.get('dish'),'conero');assert.equal(new URL(input.value).searchParams.get('category'),'vini');assert.ok($$('.lm-fallback-details .lm-copy-fallback').every(x=>x.hidden));
  }finally{dom.window.close();}
 }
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
