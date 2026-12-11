const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),S=require('../config/site.json'),M=require('../config/menu.json');
const clone=x=>structuredClone(x),at=new Date('2026-10-04T11:00:00Z');
test('canonical data and bilingual content pass validation',()=>{assert.deepEqual(C.validate(S,M),[]);for(const lang of S.languages){const p=C.prepare(S,M,lang,at);assert.equal(p.items.length,27);assert.equal(p.allergens.length,14);assert.ok(p.items.every(i=>i.name&&i.description&&i.ingredients.length));}});

test('a restaurant palette needs readable text on each of its surfaces in both themes',()=>{
 const site=clone(S);
 site.isDemo=false;
 site.contentReviewed=true;
 site.branding.light.ink=site.branding.light.paper;
 site.branding.dark.accent=site.branding.dark.soft;
 const errors=C.validate(site,M);
 assert.ok(errors.some(error=>error.startsWith('site.branding.light.ink: contrasto 1.00:1 su paper')));
 assert.ok(errors.some(error=>error.startsWith('site.branding.dark.accent: contrasto 1.00:1 su soft')));
});
test('missing, unverified, text and unknown allergen data are rejected',()=>{for(const mutate of [i=>delete i.allergens,i=>i.allergens=['7'],i=>i.allergens=[99],i=>i.allergensStatus='unknown']){const m=clone(M);mutate(m.items.find(i=>i.id==='burrata'));assert.ok(C.validate(S,m).some(x=>/allergen/.test(x)));}});
test('strict prices, duplicate IDs, missing references and impossible choices are rejected',()=>{for(const value of ['12,50',NaN,-1,Infinity,12.345]){const m=clone(M);m.items[0].price=value;assert.ok(C.validate(S,m).some(x=>/prezzo/.test(x)));}const m=clone(M);m.items[1].id=m.items[0].id;m.fixedMenus[0].courses[0]={...m.fixedMenus[0].courses[0],mode:'choice',choose:4,itemIds:['not-a-dish']};assert.ok(C.validate(S,m).length>=3);});
test('malformed collections yield validation errors instead of crashing',()=>{for(const field of ['ingredients','variants','supplements']){const m=clone(M);m.items[0][field]={bad:true};assert.ok(C.validate(S,m).length);}for(const field of ['courses','inclusions']){const m=clone(M);m.fixedMenus[0][field]={bad:true};assert.ok(C.validate(S,m).length);}});
test('wine selection clears hidden dietary filter through the shared category transition',()=>{const state=C.defaults();state.diet='vegan';C.changeCategory(state,'vini',M.categories);assert.equal(state.diet,'all');assert.equal(C.select(C.prepare(S,M,'it',at),state,{date:at}).length,6);});
test('glass comparison includes six wines below EUR 8 while bottle comparison includes none',()=>{const p=C.prepare(S,M,'it',at),s={...C.defaults(),category:'vini',maxPrice:8};assert.equal(C.select(p,s,{date:at}).length,0);s.priceBasis='glass';assert.equal(C.select(p,s,{date:at}).length,6);p.items.find(i=>i.id==='conero').glassPrice=null;assert.equal(C.select(p,s,{date:at}).length,5);});
test('deep links preserve wine subtype, exclusions and price basis; URL round trip is stable',()=>{const url='https://menu.example/menu/?category=vini&wine=white&basis=glass&max=8&exclude=7,7,foo&diet=vegan';const s=C.stateFromUrl(url,M.categories);assert.equal(s.wineType,'white');assert.equal(s.diet,'all');assert.deepEqual(s.exclusions,[7]);assert.equal(C.stateFromUrl(C.urlForState(url,s,'verdicchio').href,M.categories).wineType,'white');assert.equal(C.urlForState(url,s,'verdicchio').searchParams.get('dish'),'verdicchio');});

test('search and allergen exclusions migrate from query parameters to the browser fragment',()=>{
 const original='https://menu.example/menu/?mode=table&q=pasta+al+rag%C3%B9&exclude=7%2C8#lm-content';
 const state=C.stateFromUrl(original,M.categories);
 const url=C.urlForState(original,state,'tagliatelle');
 assert.deepEqual([...url.searchParams],[['mode','table'],['dish','tagliatelle']]);
 assert.match(url.hash,/^#lume\?/);
 assert.equal(C.stateFromUrl(url,M.categories).query,'pasta al ragù');
 assert.deepEqual(C.stateFromUrl(url,M.categories).exclusions,[7,8]);
 assert.equal(C.urlForState(url,C.defaults()).hash,'#lm-content');
 assert.equal(C.urlForState(url,state,'tagliatelle').href,url.href);
});

test('indexing requires a boolean and wine glass volume accepts null or non-empty text',()=>{
 const site=clone(S),menu=clone(M);
 site.isDemo=false;
 site.contentReviewed=true;
 site.seo.indexable='false';
 assert.ok(C.validate(site,menu).some(error=>error.startsWith('site.seo.indexable:')));
 site.seo.indexable=false;
 const glass=menu.items.find(item=>item.glassPrice!=null);
 glass.glassVolume=null;
 assert.deepEqual(C.validate(site,menu),[]);
 for(const volume of [42,'  ',{}]){
  glass.glassVolume=volume;
  assert.ok(C.validate(site,menu).some(error=>error.includes('.glassVolume:')));
 }
});
test('ingredient and pairing matches are labeled, names rank higher, typo tolerance is limited',()=>{const p=C.prepare(S,M,'it',at),s={...C.defaults(),query:'tagliatelle'};const r=C.select(p,s,{date:at});assert.equal(r[0].id,'tagliatelle');assert.ok(r.find(i=>i.kind==='wine'));s.query='tagliatele';assert.ok(C.select(p,s,{date:at}).some(i=>i.id==='tagliatelle'&&i.searchResult.fuzzy));s.query='<img onerror=alert(1)>';assert.equal(C.select(p,s,{date:at}).length,0);});
test('bilingual aliases are searched in either language, with accent and typo tolerance',()=>{
 for(const lang of S.languages){
  const p=C.prepare(S,M,lang,at);
  assert.ok(p.items.every(i=>i.aliases.it.length&&i.aliases.en.length));
  for(const [query,id] of [['PASTA AL RAGU','tagliatelle'],['Pasta with meat sauce','tagliatelle'],['seven-course set menu','menu-casa'],['Jesi white wine','verdicchio']]){
   const [first]=C.select(p,{...C.defaults(),query},{date:at});assert.equal(first.id,id);assert.equal(first.searchResult.field,'aliases');
  }
  const [typo]=C.select(p,{...C.defaults(),query:'bruscetta'},{date:at});assert.equal(typo.id,'crostini');assert.ok(typo.searchResult.fuzzy);
 }
});
test('legacy alias lists remain searchable, canonical names rank first, and malformed lists fail validation',()=>{
 const m=clone(M);m.items.find(i=>i.id==='burrata').aliases=['Risotto ai funghi','Riso della domenica'];
 assert.deepEqual(C.validate(S,m),[]);
 const p=C.prepare(S,m,'it',at),byName=C.select(p,{...C.defaults(),query:'Risotto ai funghi'},{date:at});
 assert.deepEqual(byName.slice(0,2).map(i=>i.id),['risotto','burrata']);
 assert.equal(C.select(p,{...C.defaults(),query:'Riso della domenica'},{date:at})[0].id,'burrata');
 m.items[0].aliases={it:'testo singolo',en:['']};m.fixedMenus[0].aliases={fr:['Menu fixe']};
 assert.equal(C.validate(S,m).filter(error=>error.includes('.aliases')).length,3);
});
test('allergen exclusions include variants, supplements and every fixed-menu alternative',()=>{const m=clone(M);const dish=m.items.find(i=>i.id==='ravioli');dish.supplements[0].allergens=[8];const p=C.prepare(S,m,'it',at),s={...C.defaults(),exclusions:[8]};const r=C.select(p,s,{date:at});assert.ok(!r.some(i=>i.id==='ravioli'||i.id==='menu-casa'||i.id==='menu-pranzo'));const f=p.items.find(i=>i.id==='menu-casa');assert.ok(f.allergens.includes(12));});
test('time windows use restaurant timezone and overnight windows use the starting weekday',()=>{const s={days:[5],times:[{start:'22:00',end:'02:00'}]};assert.equal(C.inSchedule(s,new Date('2026-10-02T23:00:00Z'),'Europe/Rome'),true);assert.equal(C.inSchedule(s,new Date('2026-10-03T01:00:00Z'),'Europe/Rome'),false);const dst={days:[7],times:[{start:'01:00',end:'04:00'}]};assert.ok(C.inSchedule(dst,new Date('2026-10-25T01:30:00Z'),'Europe/Rome'));assert.ok(!C.validDate('2026-02-30'));});
test('set menus distinguish all courses from choices and become unavailable when required dishes sell out',()=>{const m=clone(M);m.fixedMenus[0].courses[0].mode='choice';m.fixedMenus[0].courses[0].choose=1;m.fixedMenus[0].courses[0].itemIds=['crostini','burrata'];m.items.find(i=>i.id==='crostini').status='sold-out';const p=C.prepare(S,m,'it',at),f=p.items.find(i=>i.id==='menu-casa');assert.equal(f.courseCount,7);assert.equal(f.availabilityState,'available');m.items.find(i=>i.id==='burrata').status='sold-out';assert.equal(C.prepare(S,m,'it',at).items.find(i=>i.id==='menu-casa').availabilityState,'unavailable');});
test('real restaurant publication requires explicit review and demo indexing is blocked',()=>{const s=clone(S);s.isDemo=false;assert.ok(C.validate(s,M).some(x=>/contentReviewed/.test(x)));s.contentReviewed=true;assert.deepEqual(C.validate(s,M),[]);s.isDemo=true;s.seo.indexable=true;assert.ok(C.validate(s,M).some(x=>/indicizzabile/.test(x)));});
test('large catalog search returns the expected subset',()=>{const m=clone(M);m.items=Array.from({length:300},(_,i)=>({...clone(M.items[i%M.items.length]),id:'item-'+i,pairingIds:[]}));m.fixedMenus=[];const s=clone(S);s.features.featured=false;assert.deepEqual(C.validate(s,m),[]);const p=C.prepare(s,m,'it',at),start=performance.now();const results=C.select(p,{...C.defaults(),query:'burrata'},{date:at});assert.ok(results.length>0&&results.length<300);console.log('300 voci: ricerca Node '+Math.round(performance.now()-start)+' ms (non è una misura browser).');});
test('malformed catalog fields identify their exact configuration paths',()=>{
 const scenarios=[
  ['site.features',s=>delete s.features],
  ['menu.fixedMenus',(_s,m)=>delete m.fixedMenus],
  ['menu.items[0].pairingIds',(_s,m)=>m.items[0].pairingIds='burrata'],
  ['menu.items[0].pairingIds[0]',(_s,m)=>m.items[0].pairingIds=['unknown']],
  ['menu.items[0].variants[0].ingredients',(_s,m)=>m.items[0].variants[0].ingredients={it:'Latte',en:'Milk'}],
  ['menu.items[0].variants[0].ingredients[0].en',(_s,m)=>m.items[0].variants[0].ingredients=[{it:'Latte'}]],
  ['site.restaurant.hours.en',s=>delete s.restaurant.hours.en],
  ['menu.fixedMenus[0].courses[0].label.en',(_s,m)=>delete m.fixedMenus[0].courses[0].label.en],
  ['menu.fixedMenus[0].courses[0].itemIds',(_s,m)=>Object.assign(m.fixedMenus[0].courses[0],{mode:'choice',choose:2,itemIds:['crostini','crostini']})]
 ];
 for(const [path,mutate] of scenarios){
  const s=clone(S),m=clone(M);
  mutate(s,m);
  assert.ok(C.validate(s,m).some(error=>error.startsWith(path+':')),path);
 }
 const m=clone(M);
 m.fixedMenus=[];
 assert.deepEqual(C.validate(S,m),[]);
});

test('the static catalog ignores the clock and keeps declared unavailable information',()=>{
 const s=clone(S),m=clone(M);
 s.features.showUnavailable=false;
 m.items.find(item=>item.id==='burrata').status='sold-out';
 m.items.find(item=>item.id==='tagliatelle').status='suspended';
 const open=new Date('2026-10-06T11:00:00Z'),closed=new Date('2026-10-06T07:00:00Z');
 const openMenu=C.prepare(s,m,'it',open),closedMenu=C.prepare(s,m,'it',closed);
 const catalog=C.staticCatalog(openMenu);
 assert.deepEqual(catalog,C.staticCatalog(closedMenu));
 assert.equal(catalog.find(item=>item.id==='burrata').availabilityState,'sold-out');
 assert.ok(!catalog.some(item=>item.id==='tagliatelle'));
 const fixed=catalog.find(item=>item.id==='menu-casa');
 assert.equal(fixed.availabilityState,'unavailable');
 assert.equal(fixed.courses.flatMap(course=>course.items).find(item=>item.id==='tagliatelle').availabilityState,'suspended');
 assert.equal(catalog.find(item=>item.id==='menu-pranzo').scheduleDisplay.times,'12:30–14:30');
 assert.ok(C.select(openMenu,C.defaults(),{date:open}).some(item=>item.id==='menu-pranzo'));
 assert.ok(!C.select(closedMenu,C.defaults(),{date:closed}).some(item=>item.id==='menu-pranzo'));
});
