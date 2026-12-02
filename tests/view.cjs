const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),V=require('../src/view.js'),S=require('../config/site.json'),M=require('../config/menu.json'),T=require('../src/i18n.json');
const at=new Date('2026-10-06T11:00:00Z');
const ids=html=>[...html.matchAll(/data-item="([^"]+)"/g)].map(x=>x[1]);
test('rendered global price, name and search orders match the selected results across categories',()=>{
 for(const state of [{...C.defaults(),query:'verdure'},{...C.defaults(),sort:'price-asc'},{...C.defaults(),sort:'price-desc',priceBasis:'glass'},{...C.defaults(),sort:'name'}]){
  const p=C.prepare(S,M,'it',at),items=C.select(p,state,{date:at}),html=V.sections(items,p,T.it,{},state);
  assert.deepEqual(ids(html),items.map(i=>i.id));assert.ok(html.includes('lm-card-category'));assert.equal((html.match(/<section class="lm-menu-section/g)||[]).length,1);
  if(state.query)assert.equal(ids(html)[0],'verdure');
 }
});
test('default rendering keeps course sections and their existing catalog order',()=>{
 const p=C.prepare(S,M,'it',at),html=V.sections(C.select(p,C.defaults(),{date:at}),p,T.it);
 assert.equal((html.match(/<section class="lm-menu-section/g)||[]).length,M.categories.length);assert.ok(!html.includes('lm-ordered-results'));
 assert.equal(ids(html)[0],'burrata');
});
test('suspended dishes have no hero, card, set-menu action or wine pairing action',()=>{
 const m=structuredClone(M);m.items.find(i=>i.id===S.featured.id).status='suspended';
 const p=C.prepare(S,m,'it',at),html=V.root(p,T.it);assert.deepEqual(C.validate(S,m),[]);
 assert.ok(!html.includes('class="lm-feature '));assert.ok(!ids(html).includes(S.featured.id));
 assert.ok(!html.includes('data-dish="'+S.featured.id+'"'));assert.ok(!html.includes('href="#lm-summary-'+S.featured.id+'"'));
 const fixed=p.items.find(i=>i.id==='menu-casa');assert.equal(fixed.availabilityState,'unavailable');
 const detail=V.details(fixed,p,T.it);assert.ok(detail.includes(T.it.suspended));assert.ok(detail.includes('Tagliatelle'));assert.ok(fixed.allergens.includes(3));
});
test('hidden unavailable dishes cannot be linked from set menus or wine pairings',()=>{
 const s=structuredClone(S),m=structuredClone(M);s.features.showUnavailable=false;m.items.find(i=>i.id==='tagliatelle').status='sold-out';
 const p=C.prepare(s,m,'it',at),items=C.select(p,C.defaults(),{date:at});
 assert.ok(!V.sections(items,p,T.it).includes('data-dish="tagliatelle"'));
 assert.ok(ids(V.root(p,T.it)).includes('tagliatelle'));
 assert.ok(!C.isVisible(p.items.find(i=>i.id==='tagliatelle'),s));assert.ok(C.isVisible(p.items.find(i=>i.id==='burrata'),s));
});

test('static menu HTML keeps localized schedules and both option prices at any clock',()=>{
 const s=structuredClone(S),m=structuredClone(M);
 s.features.showUnavailable=false;
 m.items.find(item=>item.id==='burrata').variants[0].ingredients=[{it:'Crema fresca',en:'Fresh cream'}];
 m.items.find(item=>item.id==='ravioli').supplements[0].ingredients=[{it:'Tartufo nero',en:'Black truffle'}];
 m.items.find(item=>item.id==='caffe').status='sold-out';
 const closed=new Date('2026-10-06T07:00:00Z');
 for(const lang of S.languages){
  const p=C.prepare(s,m,lang,at),strings=T[lang],html=V.root(p,strings);
  assert.equal(html,V.root(C.prepare(s,m,lang,closed),strings));
  assert.ok(html.includes(lang==='it'?'martedì, mercoledì, giovedì, venerdì · 12:30–14:30':'Tuesday, Wednesday, Thursday, Friday · 12:30–14:30'));
  assert.ok(html.includes(strings['sold-out']));
  assert.ok(html.includes(lang==='it'?'Crema fresca':'Fresh cream'));
  assert.ok(html.includes(lang==='it'?'Tartufo nero':'Black truffle'));
  const burrata=p.items.find(item=>item.id==='burrata');
  const details=V.details(burrata,p,strings);
  assert.ok(details.includes('<li><span>'+strings.basePrice+'</span><strong>'+V.money(burrata.price,p)+'</strong></li>'));
  assert.ok(details.includes(V.money(burrata.variants[0].price,p)));
  assert.ok(html.includes('id="lm-summary-burrata"'));
 }
});
