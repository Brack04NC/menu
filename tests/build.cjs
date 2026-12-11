const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process'),C=require('../src/core.js'),V=require('../src/view.js');
const root=path.resolve(__dirname,'..'),S=require('../config/site.json'),M=require('../config/menu.json'),T=require('../src/i18n.json');
function tempProject(){const folder=fs.mkdtempSync(path.join(os.tmpdir(),'lume-build-'));for(const file of ['config','src','scripts','assets','dist','requirements.txt'])fs.cpSync(path.join(root,file),path.join(folder,file),{recursive:true});return folder;}
function run(folder,{skipAssets=true}={}){
 return spawnSync(process.execPath,['scripts/build.mjs',...(skipAssets?['--skip-assets']:[])],{cwd:folder,encoding:'utf8'});
}
function luminance(hex){const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;}
function ratio(a,b){const values=[luminance(a),luminance(b)].sort((a,b)=>b-a);return (values[0]+.05)/(values[1]+.05);}
test('all primary text roles have contrast >= 4.5 in both themes',()=>{for(const mode of ['light','dark']){const c=S.branding[mode];for(const [fg,bg] of [['ink','paper'],['ink','surface'],['ink','soft'],['muted','paper'],['muted','surface'],['muted','soft'],['accent','paper'],['accent','surface']]){const value=ratio(c[fg],c[bg]);assert.ok(value>=4.5,mode+' '+fg+'/'+bg+': '+value.toFixed(2));}}});
test('static IT/EN documents contain the entire menu, metadata and working local asset references',()=>{const manifest=JSON.parse(fs.readFileSync(path.join(root,'dist/asset-manifest.json')));assert.ok(fs.existsSync(path.join(root,'dist',manifest.css)));assert.ok(fs.existsSync(path.join(root,'dist',manifest.js)));for(const [lang,file] of [['it','menu/index.html'],['en','menu/en/index.html']]){const html=fs.readFileSync(path.join(root,'dist',file),'utf8');assert.equal((html.match(/data-item=/g)||[]).length,27);for(const item of C.prepare(S,M,lang).items)assert.ok(html.includes(C.escape(item.name)));assert.ok(html.includes('application/ld+json'));assert.ok(html.includes('rel="canonical"'));assert.ok(html.includes('hreflang="en"'));assert.ok(html.includes('og:image'));assert.ok(html.includes('noindex,nofollow'));for(const [,url] of html.matchAll(/(?:src|href)="([^"?#]+)"/g)){if(/^(https?:|tel:|mailto:|#)/.test(url)||!(/\.(css|js|svg|webp|pdf)$/.test(url)))continue;assert.ok(fs.existsSync(path.resolve(root,'dist',path.dirname(file),url)),'Missing '+file+': '+url);}}});
test('invalid data leaves the last valid dist unchanged',()=>{const folder=tempProject();try{const before=fs.readFileSync(path.join(folder,'dist/index.html')),m=structuredClone(M);delete m.items[0].allergens;fs.writeFileSync(path.join(folder,'config/menu.json'),JSON.stringify(m));const r=run(folder);assert.equal(r.status,1);assert.ok(r.stderr.includes('allergeni'));assert.deepEqual(fs.readFileSync(path.join(folder,'dist/index.html')),before);}finally{fs.rmSync(folder,{recursive:true,force:true});}});
test('second restaurant, long name, no hero photo and public SEO need configuration changes only',()=>{const folder=tempProject();try{const name='La Terrazza delle Colline - Ristorante & Pizzeria',s=JSON.parse(JSON.stringify(S).replaceAll('Lume',name));s.restaurant.name=name;s.isDemo=false;s.contentReviewed=true;s.seo.indexable=true;s.featured.id='risotto';fs.writeFileSync(path.join(folder,'config/site.json'),JSON.stringify(s));const r=run(folder,{skipAssets:false});assert.equal(r.status,0,r.stderr);const html=fs.readFileSync(path.join(folder,'dist/menu/index.html'),'utf8');assert.ok(html.includes(C.escape(name)));assert.ok(html.includes('lm-feature-no-photo'));const hero=html.match(/<section class="lm-feature[\s\S]*?<\/section>/)[0];assert.ok(!hero.includes('<img'));assert.ok(!hero.includes('Pasta fresca'));assert.ok(html.includes('index,follow'));assert.ok(html.includes(S.baseUrl+S.menuPath));assert.ok(fs.readFileSync(path.join(folder,'dist/sitemap.xml'),'utf8').includes('/menu/en/'));assert.ok(fs.readFileSync(path.join(folder,'dist/robots.txt'),'utf8').includes('Allow: /'));}finally{fs.rmSync(folder,{recursive:true,force:true});}});
test('all DOM IDs are unique in initial markup; critical close control is outside the scroller',()=>{const html=V.root(C.prepare(S,M),T.it,{assetPrefix:'',languagePaths:{it:'menu/',en:'menu/en/'}});const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);assert.equal(ids.length,new Set(ids).size);assert.match(html,/<dialog id="lm-dish-dialog"[^>]*><button class="lm-close"[\s\S]*?<\/button><div class="lm-dish-scroll"/);});
test('CSV export/import preserves rich existing data and malformed imports are blocked',()=>{const file=path.join(os.tmpdir(),'lume-csv-'+process.pid+'.csv');try{let r=spawnSync(process.execPath,['scripts/data.mjs','export-csv',file],{cwd:root,encoding:'utf8'});assert.equal(r.status,0);r=spawnSync(process.execPath,['scripts/data.mjs','import-csv',file],{cwd:root,encoding:'utf8'});assert.equal(r.status,0,r.stderr);assert.ok(r.stdout.includes('Anteprima valida'));fs.writeFileSync(file,'id;price;allergens;allergensStatus\nburrata;12,50;7;unknown\n');r=spawnSync(process.execPath,['scripts/data.mjs','import-csv',file],{cwd:root,encoding:'utf8'});assert.equal(r.status,1);assert.ok(r.stderr.includes('verificare'));}finally{fs.rmSync(file,{force:true});}});
test('QR contains configured stable URL and print pages are complete with open ingredient details',()=>{const svg=fs.readFileSync(path.join(root,'dist/assets/menu-qr.svg'),'utf8');assert.ok(svg.includes(S.baseUrl+S.menuPath+'?mode=table'));for(const file of ['menu/print/index.html','menu/en/print/index.html']){const html=fs.readFileSync(path.join(root,'dist',file),'utf8');assert.equal((html.match(/data-item=/g)||[]).length,27);assert.ok(html.includes('<details open '));assert.ok(!html.includes('data-lume-payload'));}for(const file of ['menu-it.pdf','menu-en.pdf','supporto-qr.pdf'])assert.ok(fs.statSync(path.join(root,'dist/assets',file)).size>1000);});

test('only the two hashed bundles are immutable and stable menu files are revalidated',t=>{
 const folder=tempProject();
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const result=run(folder);
 assert.equal(result.status,0,result.stderr);
 const dist=path.join(folder,'dist');
 const manifest=JSON.parse(fs.readFileSync(path.join(dist,'asset-manifest.json')));
 const headers=fs.readFileSync(path.join(dist,'_headers'),'utf8');
 const rules=new Map(Array.from(headers.matchAll(/^([^\s][^\n]*)\n  Cache-Control: (.*)$/gm),match=>[match[1],match[2]]));
 assert.deepEqual([...rules].filter(([,policy])=>policy.includes('immutable')).map(([file])=>file).sort(),['/'+manifest.css,'/'+manifest.js].sort());
 for(const file of ['menu-it.pdf','menu-en.pdf','menu-qr.png','menu-qr.svg','supporto-qr.pdf','social-preview.png']){
  assert.equal(rules.get('/assets/'+file),'no-cache',file);
 }
 assert.equal(rules.get('/menu/'),'no-cache');
 assert.equal(rules.get('/assets/menu-*'),undefined);
 assert.doesNotMatch(headers,/\/\*\n(?:  [^\n]*\n)*  Cache-Control:/);
 assert.match(headers,/^  Referrer-Policy: strict-origin$/m);
 for(const route of ['/assets/menu-it.pdf','/assets/menu-en.pdf','/assets/supporto-qr.pdf','/menu/module.html','/menu/en/module.html']){
  assert.ok(headers.includes(route+'\n  Cache-Control: no-cache\n  X-Robots-Tag: noindex\n'),route);
 }
 assert.match(fs.readFileSync(path.join(dist,'robots.txt'),'utf8'),/^Allow: \/$/m);
 assert.doesNotMatch(fs.readFileSync(path.join(dist,'sitemap.xml'),'utf8'),/<loc>/);
});

test('generated routes, SEO and offer prices use the normalized origin and canonical menu',t=>{
 const folder=tempProject();
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const site={...S,baseUrl:S.baseUrl+'/',isDemo:false,contentReviewed:true,seo:{...S.seo,indexable:true}};
 fs.writeFileSync(path.join(folder,'config/site.json'),JSON.stringify(site));
 const result=run(folder,{skipAssets:false});
 assert.equal(result.status,0,result.stderr);
 const read=file=>fs.readFileSync(path.join(folder,'dist',file),'utf8');
 const it=read('menu/index.html'),en=read('menu/en/index.html');
 const canonical=S.baseUrl+S.menuPath;
 for(const [lang,html] of [['it',it],['en',en]]){
  assert.match(html,/<a class="lm-brand" href="\.\/"/);
  assert.match(html,new RegExp('<a class="lm-lang" href="\\./" lang="'+lang+'" hreflang="'+lang+'" aria-current="page"'));
  assert.ok(html.includes('hreflang="x-default" href="'+canonical+'"'));
 }
 assert.ok(en.includes('rel="canonical" href="'+canonical+'en/"'));
 assert.ok(read('menu/en/module.html').includes('href="'+canonical+'en/print/"'));
 assert.ok(read('embed.html').includes('content="noindex,follow"'));
 assert.ok(read('menu/print/index.html').includes('content="noindex,follow"'));
 assert.ok(it.includes('<meta name="referrer" content="strict-origin">'));
 assert.ok(read('_headers').includes('/menu/module.html\n  Cache-Control: no-cache\n  X-Robots-Tag: noindex\n'));
 assert.ok(!read('_headers').includes('/assets/menu-it.pdf\n  Cache-Control: no-cache\n  X-Robots-Tag: noindex\n'));
 assert.deepEqual(Array.from(read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g),match=>match[1]),[canonical,canonical+'en/']);
 assert.doesNotMatch(read('robots.txt'),/Disallow:/);
 const manifest=JSON.parse(read('asset-manifest.json'));
 assert.deepEqual(manifest.canonical,{it:canonical,en:canonical+'en/'});
 assert.equal(manifest.qrUrl,canonical+'?mode=table');
 const structured=JSON.parse(it.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
 const items=structured['@graph'][1].hasMenuSection.flatMap(section=>section.hasMenuItem);
 for(const id of ['burrata','conero']){
  const item=items.find(item=>item.url===canonical+'?dish='+id);
  const source=M.items.find(item=>item.id===id);
  const variants=source.variants?.map(option=>option.price)||[source.glassPrice];
  assert.deepEqual(item.offers.map(offer=>offer.price),[source.price,...variants]);
  assert.ok(item.offers.every(offer=>offer['@type']==='Offer'&&offer.priceCurrency==='EUR'&&offer.name));
 }
});

test('content build refuses a different QR destination while retaining the previous output',t=>{
 const folder=tempProject();
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const manifest=path.join(folder,'dist/asset-manifest.json');
 const before=fs.readFileSync(manifest);
 const qrFile=path.join(folder,'dist/assets/menu-qr.svg');
 const previousQr=fs.readFileSync(qrFile);
 const site={...S,baseUrl:'https://ristorante.example/',menuPath:'/speciale/carta/'};
 fs.writeFileSync(path.join(folder,'config/site.json'),JSON.stringify(site));
 const result=run(folder);
 assert.equal(result.status,1);
 assert.match(result.stderr,/destinazione del QR è cambiata.*build completa/);
 assert.deepEqual(fs.readFileSync(manifest),before);
 assert.deepEqual(fs.readFileSync(qrFile),previousQr);
 assert.equal(fs.existsSync(path.join(folder,'dist/speciale/carta/index.html')),false);
});

test('content build refuses changed prices and stays consistent after a full rebuild',t=>{
 const folder=tempProject();
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const read=name=>fs.readFileSync(path.join(folder,'dist',name));
 const originals=new Map(['menu/index.html','assets/menu-it.pdf','asset-manifest.json'].map(name=>[name,read(name)]));
 const menu=structuredClone(M);
 menu.items.find(item=>item.id==='tagliatelle').price=18.75;
 fs.writeFileSync(path.join(folder,'config/menu.json'),JSON.stringify(menu));
 const rejected=run(folder);
 assert.equal(rejected.status,1,rejected.stderr);
 assert.match(rejected.stderr,/input di PDF, QR o immagini sono cambiati.*build completa/);
 for(const [name,bytes] of originals)assert.deepEqual(read(name),bytes,name);

 const rebuilt=run(folder,{skipAssets:false});
 assert.equal(rebuilt.status,0,rebuilt.stderr);
 assert.match(read('menu/index.html').toString(),/18,75/);
 assert.notDeepEqual(read('assets/menu-it.pdf'),originals.get('assets/menu-it.pdf'));
 const updatedManifest=read('asset-manifest.json');
 assert.match(JSON.parse(updatedManifest).assetInputsHash,/^[a-f0-9]{64}$/);
 assert.notDeepEqual(updatedManifest,originals.get('asset-manifest.json'));
 const reused=run(folder);
 assert.equal(reused.status,0,reused.stderr);
 assert.deepEqual(read('asset-manifest.json'),updatedManifest);
});

test('content build checks source files used to produce PDFs and images',t=>{
 const folder=tempProject();
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const manifestPath=path.join(folder,'dist/asset-manifest.json');
 const before=fs.readFileSync(manifestPath);
 for(const name of ['assets/originals/burrata.webp','assets/fonts/DejaVuSans.ttf','scripts/assets.py','requirements.txt']){
  const file=path.join(folder,name);
  const original=fs.readFileSync(file);
  fs.appendFileSync(file,'\n');
  const result=run(folder);
  assert.equal(result.status,1,name);
  assert.match(result.stderr,/input di PDF, QR o immagini sono cambiati.*build completa/,name);
  assert.deepEqual(fs.readFileSync(manifestPath),before,name);
  fs.writeFileSync(file,original);
 }
});

test('content build requests one full build to migrate a legacy manifest',t=>{
 const folder=tempProject();
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const manifestPath=path.join(folder,'dist/asset-manifest.json');
 const manifest=JSON.parse(fs.readFileSync(manifestPath));
 delete manifest.assetInputsHash;
 const legacy=JSON.stringify(manifest);
 fs.writeFileSync(manifestPath,legacy);
 const content=run(folder);
 assert.equal(content.status,1,content.stderr);
 assert.match(content.stderr,/manifest precedente.*build completa/);
 assert.equal(fs.readFileSync(manifestPath,'utf8'),legacy);
});

test('content build keeps generated assets for interface edits without invoking Python',t=>{
 const folder=tempProject();
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const read=name=>fs.readFileSync(path.join(folder,'dist',name));
 const pdf=read('assets/menu-it.pdf');
 const before=JSON.parse(read('asset-manifest.json')).assetInputsHash;
 const site=structuredClone(S);
 site.editorial.subtitle.it='Anteprima dei piatti';
 fs.writeFileSync(path.join(folder,'config/site.json'),JSON.stringify(site));
 const build=spawnSync(process.execPath,['scripts/build.mjs','--skip-assets'],{
  cwd:folder,
  encoding:'utf8',
  env:{...process.env,CODEX_PRIMARY_RUNTIME_PYTHON:path.join(folder,'missing-python')}
 });
 assert.equal(build.status,0,build.stderr);
 assert.match(read('menu/index.html').toString(),/Anteprima dei piatti/);
 assert.equal(JSON.parse(read('asset-manifest.json')).assetInputsHash,before);
 assert.deepEqual(read('assets/menu-it.pdf'),pdf);
});

test('content build keeps current nested custom assets and missing references preserve the last valid output',t=>{
 const folder=tempProject();
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const write=(file,value)=>{
  const target=path.join(folder,file);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.writeFileSync(target,value);
 };
 const read=file=>fs.readFileSync(path.join(folder,'dist',file),'utf8');
 const logo='assets/loghi/logo.svg',socialImage='assets/loghi/condivisione.png';
 const site={...S,restaurant:{...S.restaurant,logo},seo:{...S.seo,image:socialImage}};
 write('assets/custom/loghi/logo.svg','<svg><title>Lume nuovo</title></svg>');
 write('assets/custom/loghi/condivisione.png',fs.readFileSync(path.join(root,'dist/assets/social-preview.png')));
 write('dist/assets/loghi/logo.svg','<svg><title>Lume precedente</title></svg>');
 write('config/site.json',JSON.stringify(site));
 const valid=run(folder);
 assert.equal(valid.status,0,valid.stderr);
 const before=read('menu/index.html');
 assert.ok(before.includes('../'+logo));
 assert.ok(before.includes(S.baseUrl+'/'+socialImage));
 assert.equal(read(logo),'<svg><title>Lume nuovo</title></svg>');

 write('assets/custom/loghi/logo.svg','<svg><title>Lume aggiornato</title></svg>');
 const updated=run(folder);
 assert.equal(updated.status,0,updated.stderr);
 assert.equal(read(logo),'<svg><title>Lume aggiornato</title></svg>');

 fs.rmSync(path.join(folder,'assets/custom/loghi/condivisione.png'));
 const missingSocial=run(folder);
 assert.equal(missingSocial.status,1);
 assert.ok(missingSocial.stderr.includes(socialImage));
 assert.equal(read('menu/index.html'),before);
 assert.ok(fs.existsSync(path.join(folder,'dist',socialImage)));

 write('assets/custom/loghi/condivisione.png',fs.readFileSync(path.join(root,'dist/assets/social-preview.png')));
 const missingPhoto='assets/burrata-480.webp';
 fs.rmSync(path.join(folder,'dist',missingPhoto));
 const missingVariant=run(folder);
 assert.equal(missingVariant.status,1);
 assert.ok(missingVariant.stderr.includes(missingPhoto));
 assert.equal(read('menu/index.html'),before);
});

test('a configured custom logo cannot be silently replaced by the generated favicon',t=>{
 const folder=tempProject();
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const logo='assets/favicon.svg';
 const current=fs.readFileSync(path.join(folder,'dist',logo));
 const custom=path.join(folder,'assets/custom');
 fs.mkdirSync(custom);
 fs.writeFileSync(path.join(custom,'favicon.svg'),'<svg><title>Logo cliente</title></svg>');
 fs.writeFileSync(path.join(folder,'config/site.json'),JSON.stringify({
  ...S,restaurant:{...S.restaurant,logo}
 }));
 const result=run(folder);
 assert.equal(result.status,1);
 assert.match(result.stderr,/Nome riservato a un asset generato: assets\/favicon\.svg/);
 assert.deepEqual(fs.readFileSync(path.join(folder,'dist',logo)),current);
});

test('published payload stays schema-compatible without private fields or unreferenced assets',t=>{
 const folder=tempProject();
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const marker='Nota interna di revisione';
 const site=structuredClone(S),menu=structuredClone(M);
 site.isDemo=false;
 site.contentReviewed=true;
 site.seo.indexable=true;
 site.restaurant.address={streetAddress:'Via di Prova 1',internal:marker};
 site.branding.light.internal=marker;
 site.internal=marker;
 const burrata=menu.items.find(item=>item.id==='burrata');
 burrata.aliases=['Burrata di prova'];
 burrata.internal=marker;
 burrata.ingredients[0].internal=marker;
 burrata.variants[0].internal=marker;
 menu.fixedMenus[0].courses[0].internal=marker;
 menu.items.find(item=>item.id==='tartare').status='suspended';
 fs.writeFileSync(path.join(folder,'config/site.json'),JSON.stringify(site));
 fs.writeFileSync(path.join(folder,'config/menu.json'),JSON.stringify(menu));
 const custom=path.join(folder,'assets/custom');
 fs.mkdirSync(custom);
 fs.writeFileSync(path.join(custom,'internal.txt'),marker);
 const result=run(folder,{skipAssets:false});
 assert.equal(result.status,0,result.stderr);
 const dist=path.join(folder,'dist');
 for(const name of ['assets/internal.txt','assets/tartare.webp','assets/tartare-480.webp']){
  assert.equal(fs.existsSync(path.join(dist,name)),false,name);
 }
 const manifest=JSON.parse(fs.readFileSync(path.join(dist,'asset-manifest.json'),'utf8'));
 assert.ok(!fs.readFileSync(path.join(dist,manifest.css),'utf8').includes(marker));
 for(const file of ['index.html','embed.html','menu/index.html','menu/en/index.html','menu/module.html','menu/en/module.html']){
  const html=fs.readFileSync(path.join(dist,file),'utf8');
  assert.ok(!html.includes(marker),file);
  const payload=JSON.parse(html.match(/<script type="application\/json" data-lume-payload>(.*?)<\/script>/)[1]);
  assert.deepEqual(C.validate(payload.site,payload.menu),[],file);
  assert.deepEqual(Object.keys(payload.strings),[payload.lang]);
  const item=payload.menu.items.find(item=>item.id==='burrata');
  assert.deepEqual(item.aliases,['Burrata di prova']);
  assert.equal(Object.hasOwn(item,'translationsReviewed'),false);
  assert.equal(payload.menu.items.find(item=>item.id==='tartare').image,undefined);
  assert.equal(payload.site.restaurant.address.streetAddress,'Via di Prova 1');
 }
});

test('build refuses a live writer and automatically recovers an interrupted publication',t=>{
 const folder=tempProject();
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const file=name=>path.join(folder,name);
 const original=fs.readFileSync(file('dist/assets/menu-qr.svg'));
 fs.mkdirSync(file('.dist-lock'));
 const liveClaim=file('.dist-lock/'+process.pid+'-.dist-build-live');
 fs.writeFileSync(liveClaim,'');
 const blocked=run(folder);
 assert.equal(blocked.status,1);
 assert.match(blocked.stderr,/Build già in corso/);
 assert.deepEqual(fs.readFileSync(file('dist/assets/menu-qr.svg')),original);
 fs.rmSync(liveClaim);

 fs.writeFileSync(file('interrupt.cjs'),`
  const fs=require('node:fs'),path=require('node:path');
  const rename=fs.renameSync;
  fs.renameSync=(source,target)=>{
   rename(source,target);
   if(path.basename(target)==='.dist-previous')process.exit(73);
  };
 `);
 const crash=spawnSync(process.execPath,['--require','./interrupt.cjs','scripts/build.mjs','--skip-assets'],{cwd:folder,encoding:'utf8'});
 assert.equal(crash.status,73,crash.stderr);
 assert.equal(fs.existsSync(file('dist')),false);
 assert.deepEqual(fs.readFileSync(file('.dist-previous/assets/menu-qr.svg')),original);
 const resumed=run(folder);
 assert.equal(resumed.status,0,resumed.stderr);
 assert.match(resumed.stdout,/Ripristinata la distribuzione precedente/);
 assert.deepEqual(fs.readFileSync(file('dist/assets/menu-qr.svg')),original);
 assert.equal(fs.existsSync(file('.dist-previous')),false);
 assert.deepEqual(fs.readdirSync(file('.dist-lock')),[]);
 assert.equal(fs.readdirSync(folder).some(name=>name.startsWith('.dist-build-')),false);
});

test('static catalog and print are independent of build time when unavailable items are hidden',async t=>{
 const {build}=await import('../scripts/build.mjs'),folder=tempProject();
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const site={...S,features:{...S.features,showUnavailable:false}};
 fs.writeFileSync(path.join(folder,'config/site.json'),JSON.stringify(site));
 const documents=['menu/index.html','menu/en/index.html','menu/print/index.html','menu/en/print/index.html'];
 const read=()=>documents.map(file=>fs.readFileSync(path.join(folder,'dist',file),'utf8'));
 build({root:folder,skipAssets:true,now:new Date('2026-10-06T11:00:00Z')});
 const duringLunch=read();
 build({root:folder,skipAssets:true,now:new Date('2026-10-06T15:00:00Z')});
 assert.deepEqual(read(),duringLunch);
 for(const html of duringLunch){
  assert.match(html,/data-item="menu-pranzo"/);
  assert.doesNotMatch(html,/class="lm-badge lm-status"[^>]*>.*(?:Fuori orario|Outside service hours)/);
 }
});
