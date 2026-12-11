/* DOM regression tests; they do not measure browser layout or touch behavior. */
const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./helpers/dom.cjs');
test('menu starts with all 27 entries; SSR fallback contains ingredient details and all categories',async()=>{const {dom,$,$$}=await load();assert.equal($$('.lm-card').length,27);assert.ok($('.lm-fallback-details').textContent.includes('Ingredienti'));assert.equal($$('.lm-nojs-nav a').length,8);assert.ok($('.lm-info-trigger'));dom.window.close();});
test('category and wine subtype controls preserve keyboard focus and reset the hidden diet',async()=>{const {dom,w,$,click,change}=await load();click('[data-diet="vegan"]');change('[data-field="category"]','vini');assert.equal(w.LumeMenuInstance.getState().diet,'all');assert.equal($('.lm-diet').hidden,true);assert.equal([...w.document.querySelectorAll('.lm-card')].length,6);const btn=$('.lm-category-list [data-category="primi"]');btn.focus();btn.click();assert.equal(w.document.activeElement,btn);click('.lm-category-list [data-category="vini"]');const wine=$('[data-wine="white"]');wine.focus();wine.click();assert.equal(w.document.activeElement,wine);assert.equal([...w.document.querySelectorAll('.lm-card')].length,2);dom.window.close();});
test('price basis, removable exclusions and empty-state reset work together',async()=>{const {dom,w,$,$$,click,change}=await load();change('[data-field="category"]','vini');change('[data-field="maxPrice"]','8');assert.equal($$('.lm-card').length,0);assert.equal($('.lm-empty').hidden,false);change('[data-field="priceBasis"]','glass');assert.equal($$('.lm-card').length,6);change('[data-exclusion="12"]',true);assert.equal($$('.lm-card').length,0);click('[data-remove="exclusion"]');assert.equal($$('.lm-card').length,6);click('[data-action="reset"]');assert.equal($$('.lm-card').length,27);assert.equal($('.lm-active-filters').hidden,true);dom.window.close();});
test('empty category searches can widen the scope without changing the query or other filters',async()=>{
 for(const [lang,scopedLabel,wholeMenuLabel,widenLabel,hintCopy] of [
  ['it','Cerca in «Primi»','Cerca in tutto il menù','Cerca in tutte le categorie','possibili tracce'],
  ['en','Search in “First courses”','Search the entire menu','Search all categories','possible traces']
 ]){
  const {dom,w,$,$$,click,change}=await load(lang,'?mode=table');
  try{
   const label=$('label[for="lm-search"]'),input=$('#lm-search');
   const widen=$('[data-action="widen-search"]'),hint=$('.lm-exclusion-results-hint');
   assert.equal(hint.hidden,true);
   assert.equal(label.textContent,wholeMenuLabel);
   click('.lm-card [data-favorite="burrata"]');
   change('[data-field="onlyAvailable"]',true);
   change('[data-field="favoritesOnly"]',true);
   change('[data-exclusion="8"]',true);
   assert.equal(hint.hidden,false);
   assert.ok(hint.textContent.includes(hintCopy));
   change('[data-field="category"]','primi');
   input.value='burrata';
   $('.lm-search').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
   assert.equal(label.textContent,scopedLabel);
   assert.equal(label.classList.contains('lm-sr'),false);
   assert.equal($$('.lm-card').length,0);
   assert.equal(widen.hidden,false);
   assert.equal(widen.textContent,widenLabel);
   change('[data-exclusion="7"]',true);
   assert.equal(widen.hidden,true);
   change('[data-exclusion="7"]',false);
   widen.focus();
   widen.click();
   assert.equal(label.textContent,wholeMenuLabel);
   const state=w.LumeMenuInstance.getState();
   assert.equal(state.category,'all');
   assert.equal(state.query,'burrata');
   assert.deepEqual(Array.from(state.exclusions),[8]);
   assert.equal(state.onlyAvailable,true);
   assert.equal(state.favoritesOnly,true);
   assert.deepEqual(Array.from(state.favorites),['burrata']);
   assert.equal(input.value,'burrata');
   assert.deepEqual($$('.lm-card').map(card=>card.dataset.item),['burrata']);
   assert.equal(w.document.activeElement.id,'lm-results-title');
   assert.equal(hint.hidden,false);
   click('[data-remove="exclusion"]');
   assert.equal(hint.hidden,true);
  }finally{dom.window.close();}
 }
});
test('dish modal has an independent fixed close control; deep links and closing restore context',async()=>{const {dom,w,$,click}=await load();const opener=$('[data-dish="burrata"]');opener.focus();opener.click();assert.ok($('#lm-dish-dialog').open);assert.equal($('#lm-dish-dialog>.lm-close').parentElement.id,'lm-dish-dialog');assert.ok(!$('.lm-dish-scroll').contains($('#lm-dish-dialog>.lm-close')));assert.equal(new URL(w.location.href).searchParams.get('dish'),'burrata');$('.lm-dish-scroll').scrollTop=200;click('#lm-dish-dialog [data-close]');await new Promise(r=>setTimeout(r,40));assert.equal($('#lm-dish-dialog').open,false);assert.equal(new URL(w.location.href).searchParams.has('dish'),false);assert.equal(w.document.activeElement.dataset.dish,'burrata');dom.window.close();const deep=await load('it','?dish=verdicchio');assert.ok(deep.$('#lm-dish-dialog').open);assert.equal(deep.$('#lm-dish-title').textContent,'Verdicchio dei Castelli di Jesi DOC');deep.dom.window.close();});
test('mobile strip scrolls without category activation and keeps focus on its keyboard destination',async()=>{
 const {dom,w,$,click}=await load();
 try{
  const nav=$('.lm-mobile-categories');
  Object.defineProperty(nav,'clientWidth',{value:200});
  Object.defineProperty(nav,'scrollWidth',{value:1400});
  w.dispatchEvent(new w.Event('resize'));
  click('[data-action="next"]');
  assert.ok(nav.scrollLeft>0);
  const buttons=Array.from(nav.querySelectorAll('button'));
  buttons[0].focus();
  for(const [key,destination] of [['End',buttons.at(-1)],['ArrowLeft',buttons.at(-2)],['Home',buttons[0]],['ArrowRight',buttons[1]]]){
   w.document.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true}));
   assert.equal(w.document.activeElement,destination);
   assert.equal(w.LumeMenuInstance.getState().category,'all');
  }
  click('[data-action="categories"]');
  assert.ok($('#lm-categories-dialog').open);
  click('#lm-categories-dialog [data-category="dolci"]');
  assert.equal($('#lm-categories-dialog').open,false);
  assert.equal(w.LumeMenuInstance.getState().category,'dolci');
 }finally{dom.window.close();}
});
test('favorites update in place, favorite-only removal and device clearing are functional',async()=>{const {dom,w,$,$$,click,change}=await load();click('[data-favorite="burrata"]');assert.deepEqual(Array.from(w.LumeMenuInstance.getState().favorites),['burrata']);change('[data-field="favoritesOnly"]',true);assert.equal($$('.lm-card').length,1);click('.lm-card [data-favorite="burrata"]');assert.equal($$('.lm-card').length,0);click('[data-action="privacy"]');click('[data-action="clear-device"]');assert.equal($$('.lm-card').length,27);assert.equal($('[data-theme-mode]').value,'auto');assert.ok($('[data-device-result]').textContent);dom.window.close();});
test('light, dark and automatic modes; English UI, search escaping and print fallback',async()=>{const {dom,w,$,$$,click,change}=await load('en');assert.equal($('#lume-menu').lang,'en');assert.equal($('[data-action="categories"]').textContent.trim(),'All categories');click('[data-action="theme"]');assert.equal($('#lume-menu').dataset.theme,'dark');change('[data-theme-mode]','auto');assert.equal($('#lume-menu').dataset.theme,'light');const input=$('[data-field="query"]');input.value='<img src=x onerror=alert(1)>';input.dispatchEvent(new w.Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,180));assert.equal($$('.lm-card').length,0);assert.equal($$('.lm-active-filters img').length,0);w.dispatchEvent(new w.Event('beforeprint'));assert.equal($$('.lm-card').length,27);assert.ok($('.lm-fallback-details').open);w.dispatchEvent(new w.Event('afterprint'));assert.equal($$('.lm-card').length,0);dom.window.close();});
